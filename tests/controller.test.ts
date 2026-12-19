import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluatePosition } from '../src/engine/ai';
import { formatTranscript } from '../src/engine/notation';
import { createInitialState } from '../src/engine/rules';
import type { Cell, GameState, Player } from '../src/engine/types';
import { GameController } from '../src/ui/controller';
import type { ViewState } from '../src/ui/renderer';
import type { SoundEffect, SoundPlayer } from '../src/ui/sound';

interface RecordedSound {
  readonly effect: SoundEffect;
  readonly delaySec: number;
}

function createSpySoundPlayer(initialMuted = false): {
  player: SoundPlayer;
  played: RecordedSound[];
  setMutedCalls: boolean[];
  unlockCalls: number;
  disposeCalls: number;
} {
  let muted = initialMuted;
  const played: RecordedSound[] = [];
  const setMutedCalls: boolean[] = [];
  const spy = {
    played,
    setMutedCalls,
    unlockCalls: 0,
    disposeCalls: 0,
    player: {
      play(effect: SoundEffect, delaySec = 0): void {
        played.push({ effect, delaySec });
      },
      isMuted(): boolean {
        return muted;
      },
      setMuted(nextMuted: boolean): void {
        muted = nextMuted;
        setMutedCalls.push(nextMuted);
      },
      unlock(): void {
        spy.unlockCalls += 1;
      },
      dispose(): void {
        spy.disposeCalls += 1;
      },
    } satisfies SoundPlayer,
  };
  return spy;
}

function makeBoard(pieces: Readonly<Record<number, Player>>): readonly Cell[] {
  const board: Cell[] = Array.from({ length: 24 }, () => null);
  for (const [key, player] of Object.entries(pieces)) {
    board[Number(key)] = player;
  }
  return board;
}

describe('GameController interactions', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('places a human piece and triggers a machine response asynchronously', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    controller.selectNode(0);
    const afterHuman = views.at(-1)!;
    expect(afterHuman.game.board[0]).toBe('human');
    expect(afterHuman.isMachineThinking).toBe(true);

    // Concurrent clicks while machine is thinking are ignored
    const countBeforeIgnored = views.length;
    controller.selectNode(1);
    expect(views.length).toBe(countBeforeIgnored);

    vi.advanceTimersByTime(150);
    const afterMachine = views.at(-1)!;
    expect(afterMachine.isMachineThinking).toBe(false);
    expect(afterMachine.game.currentPlayer).toBe('human');
    expect(afterMachine.game.lastMove?.player).toBe('machine');
    expect(afterMachine.game.unplaced.machine).toBe(8);
  });

  it('highlights all legal destinations when selecting a human piece in moving phase and executes move', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const initial: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human', // blocks 0 -> 1
        4: 'human',
        6: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
        14: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: initial,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Select node 0 -> only node 7 is legal
    controller.selectNode(0);
    expect(views.at(-1)!.selectedNode).toBe(0);
    expect(views.at(-1)!.legalDestinations).toEqual([7]);

    // Click node 0 again -> deselects
    controller.selectNode(0);
    expect(views.at(-1)!.selectedNode).toBeNull();
    expect(views.at(-1)!.legalDestinations).toEqual([]);

    // Select node 0, then click legal destination 7 -> executes move
    controller.selectNode(0);
    controller.selectNode(7);
    const afterMove = views.at(-1)!;
    expect(afterMove.selectedNode).toBeNull();
    expect(afterMove.game.board[0]).toBeNull();
    expect(afterMove.game.board[7]).toBe('human');
  });

  it('highlights all empty intersections when human has 3 pieces (Flying phase)', () => {
    const views: ViewState[] = [];
    const flyingState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        4: 'human',
        6: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
        14: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: flyingState,
      onRender: (view) => views.push(view),
    });

    controller.selectNode(0);
    expect(views.at(-1)!.legalDestinations).toHaveLength(17);
    expect(views.at(-1)!.legalDestinations).toContain(16);
  });

  it('handles human mill formation, capture validation, and machine two-step mill+capture chain', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    // Human forms [0,1,2] by placing on 2; Machine can then form [16,17,18] by placing on 18
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        7: 'human',
        12: 'human',
        16: 'machine',
        17: 'machine',
        19: 'machine',
        21: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 5, machine: 5 },
    };

    const controller = new GameController({
      initialState: state,
      initialDifficulty: 'medium',
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
      aiCaptureDelayMs: 120,
    });

    // Human places on 2 -> mill formed, pendingCapture
    controller.selectNode(2);
    expect(views.at(-1)!.game.pendingCapture).toBe(true);
    expect(views.at(-1)!.capturableNodes).toContain(21);

    // Invalid capture target (empty node 3) is ignored
    const beforeInvalid = views.length;
    controller.selectNode(3);
    expect(views.length).toBe(beforeInvalid);

    // Valid capture on 21 -> schedules machine turn
    controller.selectNode(21);
    expect(views.at(-1)!.isMachineThinking).toBe(true);
    expect(views.at(-1)!.game.captured.human).toBe(1);

    // Advance past aiDelayMs (machine places 18, forming mill [16,17,18])
    vi.advanceTimersByTime(100);
    const midMachine = views.at(-1)!;
    expect(midMachine.game.pendingCapture).toBe(true);
    expect(midMachine.isMachineThinking).toBe(true);

    // Advance past aiCaptureDelayMs (machine completes capture)
    vi.advanceTimersByTime(120);
    const afterMachine = views.at(-1)!;
    expect(afterMachine.isMachineThinking).toBe(false);
    expect(afterMachine.game.currentPlayer).toBe('human');
    expect(afterMachine.game.captured.machine).toBe(1);
    expect(afterMachine.game.lastMove?.captured).not.toBeNull();
    // Both Human's mill+capture and Machine's 2-step mill+capture collapse into 1 entry each
    expect(afterMachine.history).toHaveLength(2);
    expect(afterMachine.history[0]?.notation).toContain('×');
    expect(afterMachine.history[1]?.notation).toContain('×');

    // Undoing mid-capture-chain cancels Machine's follow-up capture timer cleanly
    controller.undo();
    controller.selectNode(2);
    controller.selectNode(21);
    vi.advanceTimersByTime(100); // Machine forms mill, capture timer pending
    expect(views.at(-1)!.game.pendingCapture).toBe(true);
    controller.undo();
    vi.advanceTimersByTime(300); // Follow-up capture timer must not fire
    expect(views.at(-1)!.isMachineThinking).toBe(false);
    expect(views.at(-1)!.game).toEqual(state);
    expect(views.at(-1)!.history).toEqual([]);
  });

  it('updates difficulty, cancels pending timers on New Game and destroy', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 200,
    });

    controller.setDifficulty('hard');
    expect(views.at(-1)!.difficulty).toBe('hard');

    controller.selectNode(0);
    expect(views.at(-1)!.isMachineThinking).toBe(true);

    controller.newGame();
    vi.advanceTimersByTime(500);

    const afterReset = views.at(-1)!;
    expect(afterReset.isMachineThinking).toBe(false);
    expect(afterReset.game.board.every((cell) => cell === null)).toBe(true);
    expect(afterReset.game.unplaced).toEqual({ human: 9, machine: 9 });

    // destroy() cancels any pending timer
    controller.selectNode(0);
    const countBeforeDestroy = views.length;
    controller.destroy();
    vi.advanceTimersByTime(500);
    expect(views.length).toBe(countBeforeDestroy);
  });

  it('updates firstPlayer preference without resetting an in-progress game and applies it on newGame', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    expect(views.at(-1)!.firstPlayer).toBe('human');
    expect(views.at(-1)!.game.startingPlayer).toBe('human');

    // Human plays a move, then toggles First -> machine mid-game
    controller.selectNode(0);
    expect(views.at(-1)!.isMachineThinking).toBe(true);

    controller.setFirstPlayer('machine');
    const afterToggle = views.at(-1)!;
    expect(afterToggle.firstPlayer).toBe('machine');
    expect(afterToggle.game.board[0]).toBe('human');
    expect(afterToggle.game.startingPlayer).toBe('human');
    expect(afterToggle.isMachineThinking).toBe(true);

    // Machine still completes its in-progress reply
    vi.advanceTimersByTime(120);
    expect(views.at(-1)!.isMachineThinking).toBe(false);
    expect(views.at(-1)!.game.unplaced.machine).toBe(8);

    // Starting New Game applies firstPlayer === 'machine' and schedules opening move
    controller.newGame();
    const afterNewGame = views.at(-1)!;
    expect(afterNewGame.firstPlayer).toBe('machine');
    expect(afterNewGame.game.startingPlayer).toBe('machine');
    expect(afterNewGame.isMachineThinking).toBe(true);

    vi.advanceTimersByTime(120);
    const afterOpening = views.at(-1)!;
    expect(afterOpening.isMachineThinking).toBe(false);
    expect(afterOpening.game.currentPlayer).toBe('human');
    expect(afterOpening.game.unplaced.machine).toBe(8);
    expect(afterOpening.game.unplaced.human).toBe(9);
    expect(afterOpening.game.lastMove?.player).toBe('machine');

    // Subsequent newGame preserves firstPlayer === 'machine'
    controller.newGame();
    expect(views.at(-1)!.firstPlayer).toBe('machine');
    expect(views.at(-1)!.game.startingPlayer).toBe('machine');
    expect(views.at(-1)!.isMachineThinking).toBe(true);
    controller.destroy();
  });

  it('schedules Machine opening move when constructed with initialFirstPlayer: machine', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      initialFirstPlayer: 'machine',
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    expect(views.at(-1)!.firstPlayer).toBe('machine');
    expect(views.at(-1)!.game.startingPlayer).toBe('machine');
    expect(views.at(-1)!.isMachineThinking).toBe(true);

    vi.advanceTimersByTime(120);
    expect(views.at(-1)!.isMachineThinking).toBe(false);
    expect(views.at(-1)!.game.currentPlayer).toBe('human');
    expect(views.at(-1)!.game.unplaced.machine).toBe(8);
    controller.destroy();
  });

  it('tracks move history and undoes a full Human+Machine round-trip cleanly', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    const initial = views.at(-1)!;
    expect(initial.canUndo).toBe(false);
    expect(initial.history).toEqual([]);

    controller.selectNode(1); // d7
    vi.advanceTimersByTime(120);

    const afterRound = views.at(-1)!;
    expect(afterRound.canUndo).toBe(true);
    expect(afterRound.history).toHaveLength(2);
    expect(afterRound.history[0]?.player).toBe('human');
    expect(afterRound.history[0]?.notation).toBe('d7');
    expect(afterRound.history[1]?.player).toBe('machine');

    controller.undo();
    const afterUndo = views.at(-1)!;
    expect(afterUndo.canUndo).toBe(false);
    expect(afterUndo.history).toEqual([]);
    expect(afterUndo.game).toEqual(initial.game);
    controller.destroy();
  });

  it('keeps canUndo false after Machine opening move when Machine starts first', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      initialFirstPlayer: 'machine',
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    vi.advanceTimersByTime(120);
    const afterOpening = views.at(-1)!;
    expect(afterOpening.canUndo).toBe(false);
    expect(afterOpening.history).toHaveLength(1);
    expect(afterOpening.history[0]?.player).toBe('machine');

    // Undo is a no-op before Human has moved
    const countBefore = views.length;
    controller.undo();
    expect(views.length).toBe(countBefore);
    controller.destroy();
  });

  it('combines mill + capture into one history entry and supports undo during pendingCapture and Machine thinking', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        8: 'machine',
        9: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 7, machine: 7 },
    };

    const controller = new GameController({
      initialState: state,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Human forms mill [0,1,2] by placing at 2 (g7)
    controller.selectNode(2);
    expect(views.at(-1)!.game.pendingCapture).toBe(true);
    expect(views.at(-1)!.history).toHaveLength(1);
    expect(views.at(-1)!.history[0]?.notation).toBe('g7');

    // Undo during pendingCapture reverts the mill-forming placement
    controller.undo();
    expect(views.at(-1)!.game).toEqual(state);
    expect(views.at(-1)!.history).toEqual([]);
    expect(views.at(-1)!.canUndo).toBe(false);

    // Re-play mill + capture (8 = b6), then undo while Machine is thinking
    controller.selectNode(2);
    controller.selectNode(8);
    const whileThinking = views.at(-1)!;
    expect(whileThinking.isMachineThinking).toBe(true);
    expect(whileThinking.history).toHaveLength(1);
    expect(whileThinking.history[0]?.notation).toBe('g7 ×b6');

    controller.undo();
    vi.advanceTimersByTime(300);
    const afterCancelUndo = views.at(-1)!;
    expect(afterCancelUndo.isMachineThinking).toBe(false);
    expect(afterCancelUndo.game).toEqual(state);
    expect(afterCancelUndo.history).toEqual([]);
    controller.destroy();
  });

  it('allows undo from gameOver and clears history on newGame', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    // Human forms mill [0,1,2] by sliding 7 -> 0, then captures one of Machine's 3 pieces -> Human wins
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        7: 'human',
        1: 'human',
        2: 'human',
        4: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: state,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    controller.selectNode(7);
    controller.selectNode(0);
    controller.selectNode(8);
    expect(views.at(-1)!.game.phase).toBe('gameOver');
    expect(views.at(-1)!.canUndo).toBe(true);
    expect(views.at(-1)!.history).toHaveLength(1);
    expect(views.at(-1)!.history[0]?.notation).toBe('a4–a7 ×b6');

    controller.undo();
    expect(views.at(-1)!.game).toEqual(state);
    expect(views.at(-1)!.game.phase).toBe('moving');
    expect(views.at(-1)!.history).toEqual([]);

    // Play again and verify newGame clears history and undo stack
    controller.selectNode(7);
    controller.selectNode(0);
    controller.newGame();
    expect(views.at(-1)!.canUndo).toBe(false);
    expect(views.at(-1)!.history).toEqual([]);
    controller.destroy();
  });

  it('supports consecutive multi-step undos back to the initial state', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 50,
    });

    const initialGame = views.at(-1)!.game;

    // Round 1
    controller.selectNode(0);
    vi.advanceTimersByTime(60);
    const afterRound1 = views.at(-1)!;
    expect(afterRound1.history).toHaveLength(2);

    // Pick first empty node for Round 2
    const secondNode = afterRound1.game.board.findIndex((cell) => cell === null);
    controller.selectNode(secondNode);
    vi.advanceTimersByTime(60);
    expect(views.at(-1)!.history).toHaveLength(4);

    // Undo Round 2 -> back to exact Round 1 state
    controller.undo();
    expect(views.at(-1)!.game).toEqual(afterRound1.game);
    expect(views.at(-1)!.history).toEqual(afterRound1.history);
    expect(views.at(-1)!.canUndo).toBe(true);

    // Undo Round 1 -> back to exact initial state
    controller.undo();
    expect(views.at(-1)!.game).toEqual(initialGame);
    expect(views.at(-1)!.history).toEqual([]);
    expect(views.at(-1)!.canUndo).toBe(false);
    controller.destroy();
  });

  it('undoes back to Machine opening move (ply 1) when Machine started first', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      initialFirstPlayer: 'machine',
      onRender: (view) => views.push(view),
      aiDelayMs: 50,
    });

    vi.advanceTimersByTime(60);
    const afterOpening = views.at(-1)!;
    expect(afterOpening.history).toHaveLength(1);
    expect(afterOpening.canUndo).toBe(false);

    // Human plays ply 2, Machine replies ply 3
    const emptyNode = afterOpening.game.board.findIndex((cell) => cell === null);
    controller.selectNode(emptyNode);
    vi.advanceTimersByTime(60);
    expect(views.at(-1)!.history).toHaveLength(3);
    expect(views.at(-1)!.canUndo).toBe(true);

    // Undo restores exact post-opening state (ply 1 preserved, no stray Machine move)
    controller.undo();
    vi.advanceTimersByTime(200);
    const afterUndo = views.at(-1)!;
    expect(afterUndo.game).toEqual(afterOpening.game);
    expect(afterUndo.history).toEqual(afterOpening.history);
    expect(afterUndo.canUndo).toBe(false);
    expect(afterUndo.isMachineThinking).toBe(false);
    controller.destroy();
  });

  it('undoes from Machine-delivered gameOver and restores non-zero draw counters and cleared selection', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    // Moving phase: Human has 3 pieces (flying), Machine has 4 pieces ready to form mill [16,17,18] by sliding 23->16
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        4: 'human',
        6: 'human',
        17: 'machine',
        18: 'machine',
        23: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
      halfMovesSinceCapture: 14,
      positionCounts: { 'prev-pos': 2 },
    };

    const controller = new GameController({
      initialState: state,
      initialDifficulty: 'medium',
      onRender: (view) => views.push(view),
      aiDelayMs: 50,
      aiCaptureDelayMs: 50,
    });

    // Human selects 0 and flies to 2 (non-mill); Machine slides 23->16 forming mill and captures -> Machine wins
    controller.selectNode(0);
    expect(views.at(-1)!.selectedNode).toBe(0);
    controller.selectNode(2);
    vi.advanceTimersByTime(150);

    const afterMachineWin = views.at(-1)!;
    expect(afterMachineWin.game.phase).toBe('gameOver');
    expect(afterMachineWin.game.result?.kind).toBe('win');
    expect(afterMachineWin.canUndo).toBe(true);

    controller.undo();
    const restored = views.at(-1)!;
    expect(restored.game).toEqual(state);
    expect(restored.game.halfMovesSinceCapture).toBe(14);
    expect(restored.game.positionCounts).toEqual({ 'prev-pos': 2 });
    expect(restored.selectedNode).toBeNull();
    expect(restored.history).toEqual([]);
    controller.destroy();
  });

  it('switches themes mid-game without resetting game state, selection, undo stack, or Machine timer', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      initialTheme: 'slate',
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    expect(views.at(-1)!.theme).toBe('slate');

    // No-op when setting the same theme
    const countBeforeNoOp = views.length;
    controller.setTheme('slate');
    expect(views).toHaveLength(countBeforeNoOp);

    // Human places at node 0 -> Machine timer is pending
    controller.selectNode(0);
    const duringThinking = views.at(-1)!;
    expect(duringThinking.isMachineThinking).toBe(true);
    expect(duringThinking.canUndo).toBe(true);

    // Switch theme while Machine is thinking
    controller.setTheme('dark');
    const afterThemeSwitch = views.at(-1)!;
    expect(afterThemeSwitch.theme).toBe('dark');
    expect(afterThemeSwitch.isMachineThinking).toBe(true);
    expect(afterThemeSwitch.game).toBe(duringThinking.game);
    expect(afterThemeSwitch.canUndo).toBe(true);

    // Machine timer still completes normally with theme preserved
    vi.advanceTimersByTime(100);
    const afterMachineMove = views.at(-1)!;
    expect(afterMachineMove.theme).toBe('dark');
    expect(afterMachineMove.isMachineThinking).toBe(false);
    expect(afterMachineMove.game.currentPlayer).toBe('human');
    expect(afterMachineMove.history).toHaveLength(2);

    // New game preserves selected theme
    controller.newGame();
    expect(views.at(-1)!.theme).toBe('dark');
    controller.destroy();
  });

  it('preserves selectedNode and legalDestinations when switching themes during moving phase', () => {
    const views: ViewState[] = [];
    const movingState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        4: 'human',
        8: 'human',
        12: 'human',
        16: 'machine',
        17: 'machine',
        20: 'machine',
        21: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: movingState,
      initialTheme: 'warm-stone',
      onRender: (view) => views.push(view),
    });

    controller.selectNode(0);
    const beforeSwitch = views.at(-1)!;
    expect(beforeSwitch.selectedNode).toBe(0);
    expect(beforeSwitch.legalDestinations.length).toBeGreaterThan(0);

    controller.setTheme('classic-wood');
    const afterSwitch = views.at(-1)!;
    expect(afterSwitch.theme).toBe('classic-wood');
    expect(afterSwitch.game).toBe(movingState);
    expect(afterSwitch.selectedNode).toBe(0);
    expect(afterSwitch.legalDestinations).toEqual(beforeSwitch.legalDestinations);
    controller.destroy();
  });

  it('defaults initialTheme to warm-stone and preserves theme across pendingCapture, gameOver, and undo', () => {
    const views: ViewState[] = [];
    // Placement state where Human has nodes 0 and 1, Machine has 8 and 9; placing at 2 forms mill [0,1,2] -> pendingCapture
    const pendingSetupState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        8: 'machine',
        9: 'machine',
      }),
      unplaced: { human: 7, machine: 7 },
    };

    const controller = new GameController({
      initialState: pendingSetupState,
      onRender: (view) => views.push(view),
    });

    // Omitting initialTheme defaults to warm-stone
    expect(controller.getViewState().theme).toBe('warm-stone');

    // Form mill -> pendingCapture
    controller.selectNode(2);
    const duringCapture = views.at(-1)!;
    expect(duringCapture.game.pendingCapture).toBe(true);
    expect(duringCapture.capturableNodes).toEqual([8, 9]);

    // Switch theme during pendingCapture -> preserves capturableNodes and allows completing capture
    controller.setTheme('dark');
    const afterCaptureThemeSwitch = views.at(-1)!;
    expect(afterCaptureThemeSwitch.theme).toBe('dark');
    expect(afterCaptureThemeSwitch.game.pendingCapture).toBe(true);
    expect(afterCaptureThemeSwitch.capturableNodes).toEqual([8, 9]);

    // Undo reverts game/history while preserving the newly selected theme
    controller.undo();
    const afterUndo = views.at(-1)!;
    expect(afterUndo.game).toEqual(pendingSetupState);
    expect(afterUndo.history).toEqual([]);
    expect(afterUndo.theme).toBe('dark');
    controller.destroy();

    // Switch theme during gameOver -> preserves result, canUndo, and history
    const gameOverViews: ViewState[] = [];
    const gameOverState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        8: 'machine',
        9: 'machine',
      }),
      phase: 'gameOver',
      unplaced: { human: 0, machine: 0 },
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    const overController = new GameController({
      initialState: gameOverState,
      onRender: (view) => gameOverViews.push(view),
    });
    overController.setTheme('slate');
    const afterOverSwitch = gameOverViews.at(-1)!;
    expect(afterOverSwitch.theme).toBe('slate');
    expect(afterOverSwitch.game).toBe(gameOverState);
    expect(afterOverSwitch.game.result).toEqual(gameOverState.result);
    expect(afterOverSwitch.canUndo).toBe(false);
    overController.destroy();
  });

  it('plays place sounds for Human and Machine turns and toggles mute state cleanly', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const sound = createSpySoundPlayer(false);

    const controller = new GameController({
      soundPlayer: sound.player,
      aiDelayMs: 100,
      onRender: (view) => views.push(view),
    });

    expect(controller.getViewState().isMuted).toBe(false);
    expect(sound.played).toEqual([]);

    controller.selectNode(0);
    expect(sound.played).toEqual([{ effect: 'place', delaySec: 0 }]);

    vi.advanceTimersByTime(100);
    expect(sound.played).toEqual([
      { effect: 'place', delaySec: 0 },
      { effect: 'place', delaySec: 0 },
    ]);

    controller.toggleMute();
    expect(views.at(-1)!.isMuted).toBe(true);
    expect(sound.setMutedCalls).toEqual([true]);
    expect(sound.unlockCalls).toBe(0);

    controller.toggleMute();
    expect(views.at(-1)!.isMuted).toBe(false);
    expect(sound.setMutedCalls).toEqual([true, false]);
    expect(sound.unlockCalls).toBe(1);

    // Toggling mute does not play any board sound
    expect(sound.played).toHaveLength(2);
    controller.destroy();
  });

  it('plays slide, fly, mill, capture, and win/loss/draw cues with expected offsets', () => {
    vi.useFakeTimers();

    // 1) Slide + mill + capture -> win (Machine reduced to 2 pieces)
    const winSetup: GameState = {
      ...createInitialState(),
      phase: 'moving',
      board: makeBoard({
        0: 'human',
        1: 'human',
        3: 'human', // adjacent to 2 -> sliding 3->2 forms mill [0,1,2]
        9: 'human',
        8: 'machine',
        12: 'machine',
        16: 'machine', // 3 machine pieces -> capture reduces to 2 -> Human wins
      }),
      unplaced: { human: 0, machine: 0 },
    };
    const winSound = createSpySoundPlayer();
    const winController = new GameController({
      initialState: winSetup,
      soundPlayer: winSound.player,
      onRender: () => {},
    });

    // Selecting a piece plays no sound
    winController.selectNode(3);
    expect(winSound.played).toEqual([]);

    // Slide 3 -> 2 forms mill [0,1,2]
    winController.selectNode(2);
    expect(winSound.played).toEqual([
      { effect: 'slide', delaySec: 0 },
      { effect: 'mill', delaySec: 0.06 },
    ]);

    // Capture Machine stone at 8 -> Human wins
    winController.selectNode(8);
    expect(winSound.played).toEqual([
      { effect: 'slide', delaySec: 0 },
      { effect: 'mill', delaySec: 0.06 },
      { effect: 'capture', delaySec: 0 },
      { effect: 'win', delaySec: 0.12 },
    ]);
    winController.destroy();

    // 2) Fly sound (Human has exactly 3 pieces)
    const flySetup: GameState = {
      ...createInitialState(),
      phase: 'moving',
      board: makeBoard({
        0: 'human',
        5: 'human',
        18: 'human',
        8: 'machine',
        9: 'machine',
        12: 'machine',
        16: 'machine',
      }),
      unplaced: { human: 0, machine: 0 },
    };
    const flySound = createSpySoundPlayer();
    const flyController = new GameController({
      initialState: flySetup,
      soundPlayer: flySound.player,
      aiDelayMs: 1000,
      onRender: () => {},
    });
    flyController.selectNode(0);
    flyController.selectNode(23); // non-adjacent fly
    expect(flySound.played).toEqual([{ effect: 'fly', delaySec: 0 }]);
    flyController.destroy();

    // 3) Draw sound (50-move no-capture draw triggered on next move)
    const drawSetup: GameState = {
      ...createInitialState(),
      phase: 'moving',
      board: makeBoard({
        0: 'human',
        5: 'human',
        18: 'human',
        20: 'human',
        8: 'machine',
        9: 'machine',
        12: 'machine',
        16: 'machine',
      }),
      unplaced: { human: 0, machine: 0 },
      halfMovesSinceCapture: 49,
    };
    const drawSound = createSpySoundPlayer();
    const drawController = new GameController({
      initialState: drawSetup,
      soundPlayer: drawSound.player,
      onRender: () => {},
    });
    drawController.selectNode(0);
    drawController.selectNode(1);
    expect(drawSound.played).toEqual([
      { effect: 'slide', delaySec: 0 },
      { effect: 'draw', delaySec: 0.12 },
    ]);
    drawController.destroy();

    // 4) Loss sound (Machine wins by trapping Human or reducing Human to 2)
    const lossSetup: GameState = {
      ...createInitialState(),
      phase: 'moving',
      currentPlayer: 'machine',
      pendingCapture: true,
      board: makeBoard({
        0: 'machine',
        1: 'machine',
        2: 'machine',
        16: 'machine',
        8: 'human',
        12: 'human',
        19: 'human',
      }),
      unplaced: { human: 0, machine: 0 },
      lastMove: {
        player: 'machine',
        action: 'move',
        from: 3,
        to: 2,
        captured: null,
      },
    };
    const lossSound = createSpySoundPlayer();
    const lossController = new GameController({
      initialState: lossSetup,
      soundPlayer: lossSound.player,
      aiDelayMs: 50,
      onRender: () => {},
    });
    vi.advanceTimersByTime(50);
    expect(lossSound.played).toEqual([
      { effect: 'capture', delaySec: 0 },
      { effect: 'loss', delaySec: 0.12 },
    ]);
    lossController.destroy();
  });

  it('plays no board sounds on select/deselect, invalid clicks, undo, newGame, or settings changes', () => {
    vi.useFakeTimers();
    const sound = createSpySoundPlayer();
    const movingState: GameState = {
      ...createInitialState(),
      phase: 'moving',
      board: makeBoard({
        0: 'human',
        5: 'human',
        18: 'human',
        20: 'human',
        8: 'machine',
        9: 'machine',
        12: 'machine',
        16: 'machine',
      }),
      unplaced: { human: 0, machine: 0 },
    };
    const controller = new GameController({
      initialState: movingState,
      soundPlayer: sound.player,
      aiDelayMs: 1000,
      onRender: () => {},
    });

    // Select & deselect
    controller.selectNode(0);
    controller.selectNode(0);
    // Invalid click on opponent node
    controller.selectNode(8);
    // Settings changes
    controller.setDifficulty('hard');
    controller.setFirstPlayer('machine');
    controller.setTheme('dark');
    expect(sound.played).toEqual([]);

    // Make one valid move so Undo is available
    controller.selectNode(0);
    controller.selectNode(1);
    expect(sound.played).toEqual([{ effect: 'slide', delaySec: 0 }]);

    // Undo and New Game must not emit any additional sounds
    controller.undo();
    controller.setFirstPlayer('human');
    controller.newGame();
    expect(sound.unlockCalls).toBe(0);
    expect(sound.played).toEqual([{ effect: 'slide', delaySec: 0 }]);

    // Starting a Machine-first New Game unlocks Web Audio inside the click gesture
    controller.setFirstPlayer('machine');
    controller.newGame();
    expect(sound.unlockCalls).toBe(1);

    controller.destroy();
    expect(sound.disposeCalls).toBe(1);
  });

  it('tracks live position evaluation across moves, undo, and new game', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 50,
    });

    const initial = views.at(-1)!;
    expect(initial.evaluation).toEqual({ score: 0, humanPercent: 50, source: 'heuristic' });
    expect(initial.activeHint).toBeNull();
    expect(initial.canRequestHint).toBe(true);

    // Place human piece on degree-4 node 9 -> positive positional advantage
    controller.selectNode(9);
    const afterHuman = views.at(-1)!;
    expect(afterHuman.evaluation.score).toBeGreaterThan(0);
    expect(afterHuman.evaluation.humanPercent).toBeGreaterThan(50);
    expect(afterHuman.canRequestHint).toBe(false);

    // Machine replies -> evaluation refreshes
    vi.advanceTimersByTime(60);
    const afterMachine = views.at(-1)!;
    expect(afterMachine.canRequestHint).toBe(true);
    expect(afterMachine.evaluation.source).toBe('heuristic');

    // Undo restores exact initial 50% evaluation
    controller.undo();
    expect(views.at(-1)!.evaluation).toEqual({ score: 0, humanPercent: 50, source: 'heuristic' });

    // New game resets evaluation to 50%
    controller.selectNode(9);
    controller.newGame();
    expect(views.at(-1)!.evaluation).toEqual({ score: 0, humanPercent: 50, source: 'heuristic' });
    controller.destroy();
  });

  it('computes hints on human turns, refines evaluation, clears selection, and emits no sounds', () => {
    vi.useFakeTimers();
    const sound = createSpySoundPlayer();
    const views: ViewState[] = [];
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        7: 'machine',
        9: 'machine',
        12: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 7, machine: 6 },
    };

    const controller = new GameController({
      initialState: state,
      initialDifficulty: 'easy',
      soundPlayer: sound.player,
      aiDelayMs: 50,
      onRender: (view) => views.push(view),
    });

    const hint = controller.requestHint();
    expect(hint).not.toBeNull();
    expect(hint!.move).toEqual({ type: 'place', to: 2 });
    const withHint = views.at(-1)!;
    expect(withHint.activeHint).toEqual(hint);
    expect(withHint.evaluation).toEqual(hint!.evaluation);
    expect(withHint.evaluation.source).toBe('search');
    expect(sound.played).toEqual([]);

    // Requesting hint again is idempotent and does not trigger extra renders
    const renderCount = views.length;
    const repeat = controller.requestHint();
    expect(repeat).toBe(hint);
    expect(views.length).toBe(renderCount);

    // Settings changes preserve activeHint
    controller.setDifficulty('hard');
    controller.setFirstPlayer('machine');
    controller.setTheme('dark');
    controller.toggleMute();
    expect(views.at(-1)!.activeHint).toEqual(hint);

    // Committing a human move clears activeHint
    controller.selectNode(2);
    expect(views.at(-1)!.activeHint).toBeNull();
    controller.destroy();
  });

  it('clears selectedNode on requestHint, clears activeHint on undo/newGame, and guards machine/gameOver turns', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const movingState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        4: 'human',
        6: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
        14: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: movingState,
      aiDelayMs: 50,
      onRender: (view) => views.push(view),
    });

    controller.selectNode(0);
    expect(views.at(-1)!.selectedNode).toBe(0);

    const hint = controller.requestHint();
    expect(hint).not.toBeNull();
    expect(views.at(-1)!.selectedNode).toBeNull();
    expect(views.at(-1)!.activeHint).toEqual(hint);

    // New Game clears activeHint
    controller.newGame();
    expect(views.at(-1)!.activeHint).toBeNull();

    // Machine turn: requestHint returns null
    controller.selectNode(0);
    expect(views.at(-1)!.canRequestHint).toBe(false);
    expect(controller.requestHint()).toBeNull();

    // Undo after machine move clears any activeHint
    vi.advanceTimersByTime(60);
    expect(controller.requestHint()).not.toBeNull();
    controller.undo();
    expect(views.at(-1)!.activeHint).toBeNull();
    controller.destroy();

    // GameOver: requestHint returns null
    const overState: GameState = {
      ...movingState,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    const overViews: ViewState[] = [];
    const overController = new GameController({
      initialState: overState,
      onRender: (view) => overViews.push(view),
    });
    expect(overViews.at(-1)!.canRequestHint).toBe(false);
    expect(overViews.at(-1)!.evaluation).toMatchObject({ humanPercent: 100, source: 'terminal' });
    expect(overController.requestHint()).toBeNull();
    overController.destroy();
  });

  it('keeps canRequestHint false across multi-step Machine mill+capture and handles mid-thinking undo and Machine-first newGame', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    // Placing phase: Machine ready to place on 18 for mill [16,17,18] and capture a Human stone
    const setup: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        7: 'human',
        12: 'human',
        16: 'machine',
        17: 'machine',
        19: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'machine',
      unplaced: { human: 5, machine: 6 },
    };

    const controller = new GameController({
      initialState: setup,
      initialDifficulty: 'medium',
      aiDelayMs: 50,
      aiCaptureDelayMs: 60,
      onRender: (view) => views.push(view),
    });

    // Step 1: Machine thinking before mill placement
    expect(views.at(-1)!.canRequestHint).toBe(false);
    expect(controller.requestHint()).toBeNull();

    // Step 2: Machine places 18 -> pendingCapture (still Machine thinking)
    vi.advanceTimersByTime(50);
    const afterMillPlace = views.at(-1)!;
    expect(afterMillPlace.game.pendingCapture).toBe(true);
    expect(afterMillPlace.canRequestHint).toBe(false);
    expect(controller.requestHint()).toBeNull();

    // Step 3: Machine executes follow-up capture -> Human turn resumes
    vi.advanceTimersByTime(60);
    const afterCapture = views.at(-1)!;
    expect(afterCapture.game.currentPlayer).toBe('human');
    expect(afterCapture.canRequestHint).toBe(true);
    expect(afterCapture.evaluation.score).toBeLessThan(0);

    // Mid-thinking undo: Human places on an empty node, Machine starts thinking, Undo cancels timer & restores evaluation
    const evalBeforeMove = afterCapture.evaluation;
    const emptyNode = afterCapture.game.board.findIndex((cell) => cell === null);
    controller.selectNode(emptyNode);
    expect(views.at(-1)!.isMachineThinking).toBe(true);
    expect(views.at(-1)!.canRequestHint).toBe(false);

    controller.undo();
    vi.advanceTimersByTime(200);
    expect(views.at(-1)!.isMachineThinking).toBe(false);
    expect(views.at(-1)!.canRequestHint).toBe(true);
    expect(views.at(-1)!.evaluation).toEqual(evalBeforeMove);

    // Machine-first newGame starts with canRequestHint: false
    controller.setFirstPlayer('machine');
    controller.newGame();
    expect(views.at(-1)!.canRequestHint).toBe(false);
    expect(controller.requestHint()).toBeNull();
    controller.destroy();
  });

  it('preserves activeHint and evaluation on invalid clicks and settings changes, and clears after pending capture', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const pendingCaptureState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        12: 'human',
        8: 'machine',
        10: 'machine',
        14: 'machine',
        16: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      pendingCapture: true,
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: pendingCaptureState,
      aiDelayMs: 50,
      onRender: (view) => views.push(view),
    });

    const hint = controller.requestHint();
    expect(hint?.move.type).toBe('capture');
    const refinedEval = views.at(-1)!.evaluation;

    // Invalid click on own node or empty node must preserve activeHint and refined evaluation
    controller.selectNode(0);
    controller.selectNode(23);
    expect(views.at(-1)!.activeHint).toEqual(hint);
    expect(views.at(-1)!.evaluation).toEqual(refinedEval);

    // Settings changes preserve both activeHint and refined evaluation
    controller.setDifficulty('hard');
    controller.setTheme('slate');
    expect(views.at(-1)!.activeHint).toEqual(hint);
    expect(views.at(-1)!.evaluation).toEqual(refinedEval);

    // Valid capture clears activeHint and updates evaluation
    if (hint?.move.type === 'capture') {
      controller.selectNode(hint.move.target);
    }
    expect(views.at(-1)!.activeHint).toBeNull();
    expect(views.at(-1)!.evaluation.source).toBe('heuristic');
    controller.destroy();
  });

  it('defaults showCoordinates to true and toggles without sounds or state side effects', () => {
    const views: ViewState[] = [];
    const spy = createSpySoundPlayer(false);
    const movingState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        12: 'human',
        14: 'human',
        8: 'machine',
        10: 'machine',
        16: 'machine',
        18: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: movingState,
      soundPlayer: spy.player,
      onRender: (view) => views.push(view),
    });

    expect(views.at(-1)!.showCoordinates).toBe(true);

    // Select a piece, then toggle coordinates — selection, game, history, and sounds must be untouched
    controller.selectNode(0);
    expect(views.at(-1)!.selectedNode).toBe(0);

    const hidden = controller.toggleCoordinates();
    expect(hidden).toBe(false);
    expect(views.at(-1)!.showCoordinates).toBe(false);
    expect(views.at(-1)!.selectedNode).toBe(0);
    expect(views.at(-1)!.game).toBe(movingState);
    expect(spy.played).toEqual([]);

    // Request a hint, then toggle coordinates back on — activeHint must be preserved
    const hint = controller.requestHint();
    expect(hint).not.toBeNull();
    const shown = controller.toggleCoordinates();
    expect(shown).toBe(true);
    expect(views.at(-1)!.showCoordinates).toBe(true);
    expect(views.at(-1)!.activeHint).toEqual(hint);
    expect(spy.played).toEqual([]);

    controller.destroy();
  });

  it('respects initialShowCoordinates option in GameController', () => {
    const views: ViewState[] = [];
    const controller = new GameController({
      initialShowCoordinates: false,
      onRender: (view) => views.push(view),
    });

    expect(views.at(-1)!.showCoordinates).toBe(false);
    controller.destroy();
  });

  it('preserves showCoordinates across undo, setFirstPlayer, newGame, and toggles safely during Machine thinking without cancelling AI timer', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      initialShowCoordinates: true,
      aiDelayMs: 100,
      onRender: (view) => views.push(view),
    });

    // Place a piece so Machine starts thinking
    controller.selectNode(0);
    expect(views.at(-1)!.isMachineThinking).toBe(true);

    // Toggle coordinates off while Machine is thinking — AI timer must still fire
    expect(controller.toggleCoordinates()).toBe(false);
    expect(views.at(-1)!.showCoordinates).toBe(false);
    expect(views.at(-1)!.isMachineThinking).toBe(true);

    vi.advanceTimersByTime(100);
    expect(views.at(-1)!.isMachineThinking).toBe(false);
    expect(views.at(-1)!.history).toHaveLength(2);
    expect(views.at(-1)!.showCoordinates).toBe(false);

    // Preference persists across undo, setFirstPlayer, and newGame
    controller.undo();
    expect(views.at(-1)!.showCoordinates).toBe(false);

    controller.setFirstPlayer('machine');
    expect(views.at(-1)!.showCoordinates).toBe(false);

    controller.newGame();
    expect(views.at(-1)!.showCoordinates).toBe(false);

    controller.destroy();
  });
});

describe('GameController interactive move history replay', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('tracks timeline across placement, mill capture, undo, and new game', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const initial: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        8: 'machine',
        10: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 7, machine: 7 },
    };

    const controller = new GameController({
      initialState: initial,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Empty history: replay controls are no-ops
    const initialCount = views.length;
    controller.selectReplayPly(0);
    controller.stepReplay(-1);
    controller.exitReplay();
    expect(views.length).toBe(initialCount);
    expect(views.at(-1)!.isReplaying).toBe(false);
    expect(views.at(-1)!.replayPly).toBeNull();

    // Human places at node 2, forming mill [0, 1, 2]
    controller.selectNode(2);
    expect(views.at(-1)!.game.pendingCapture).toBe(true);
    expect(views.at(-1)!.history).toHaveLength(1);

    // Human captures machine piece at node 8 — updates ply 1 timeline snapshot
    controller.selectNode(8);
    expect(views.at(-1)!.history).toHaveLength(1);
    expect(views.at(-1)!.history[0]?.captured).toBe(8);
    expect(views.at(-1)!.game.board[8]).toBeNull();

    // Machine replies (ply 2)
    vi.advanceTimersByTime(150);
    const liveView = views.at(-1)!;
    expect(liveView.history).toHaveLength(2);
    expect(liveView.isReplaying).toBe(false);

    // Scrubbing to ply 1 shows the resolved post-capture state (node 8 empty, no machine reply)
    controller.selectReplayPly(1);
    const ply1View = views.at(-1)!;
    expect(ply1View.isReplaying).toBe(true);
    expect(ply1View.replayPly).toBe(1);
    expect(ply1View.game.board[2]).toBe('human');
    expect(ply1View.game.board[8]).toBeNull();
    expect(ply1View.game.pendingCapture).toBe(false);
    expect(ply1View.game.captured.human).toBe(1);
    expect(ply1View.game.lastMove?.captured).toBe(8);
    expect(ply1View.evaluation).toEqual(evaluatePosition(ply1View.game));

    // Scrubbing to ply 0 shows initial state before ply 1
    controller.selectReplayPly(0);
    expect(views.at(-1)!.game).toBe(initial);
    expect(views.at(-1)!.evaluation).toEqual(evaluatePosition(initial));

    // Undo exits replay and restores pre-mill snapshot + clean timeline
    controller.undo();
    const afterUndo = views.at(-1)!;
    expect(afterUndo.isReplaying).toBe(false);
    expect(afterUndo.replayPly).toBeNull();
    expect(afterUndo.history).toHaveLength(0);
    expect(afterUndo.game).toBe(initial);

    // New game resets replay and timeline
    controller.selectNode(2);
    controller.selectNode(8);
    controller.selectReplayPly(0);
    controller.newGame();
    expect(views.at(-1)!.isReplaying).toBe(false);
    expect(views.at(-1)!.replayPly).toBeNull();
    expect(views.at(-1)!.history).toHaveLength(0);

    controller.destroy();
  });

  it('tracks timeline across sliding and flying moves', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const initial: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        4: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
        14: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: initial,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Human flies from 0 to 23
    controller.selectNode(0);
    controller.selectNode(23);
    vi.advanceTimersByTime(150);
    expect(views.at(-1)!.history).toHaveLength(2);

    controller.selectReplayPly(1);
    expect(views.at(-1)!.game.board[0]).toBeNull();
    expect(views.at(-1)!.game.board[23]).toBe('human');
    expect(views.at(-1)!.game.lastMove?.action).toBe('fly');

    controller.selectReplayPly(0);
    expect(views.at(-1)!.game.board[0]).toBe('human');
    expect(views.at(-1)!.game.board[23]).toBeNull();

    controller.destroy();
  });

  it('clamps bounds, steps cleanly, clears selection/hint, and emits zero sound effects', () => {
    vi.useFakeTimers();
    const spy = createSpySoundPlayer();
    const views: ViewState[] = [];
    const initial: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        4: 'human',
        6: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
        14: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: initial,
      soundPlayer: spy.player,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    controller.selectNode(0);
    controller.selectNode(7);
    vi.advanceTimersByTime(150);
    expect(views.at(-1)!.history).toHaveLength(2);

    // Select piece and request hint before entering replay
    controller.selectNode(7);
    controller.requestHint();
    expect(views.at(-1)!.activeHint).not.toBeNull();
    spy.played.length = 0;

    // Step back from live enters ply 1, clearing selection & hint silently
    controller.stepReplay(-1);
    expect(views.at(-1)!.isReplaying).toBe(true);
    expect(views.at(-1)!.replayPly).toBe(1);
    expect(views.at(-1)!.selectedNode).toBeNull();
    expect(views.at(-1)!.activeHint).toBeNull();
    expect(views.at(-1)!.canRequestHint).toBe(false);
    expect(spy.played).toEqual([]);

    // Clamp below 0 -> 0
    controller.selectReplayPly(-5);
    expect(views.at(-1)!.replayPly).toBe(0);

    // Stepping backward at 0 stays at 0
    controller.stepReplay(-1);
    expect(views.at(-1)!.replayPly).toBe(0);

    // Step forward to 1
    controller.stepReplay(1);
    expect(views.at(-1)!.replayPly).toBe(1);

    // Step forward or select >= history.length exits replay back to live
    controller.stepReplay(1);
    expect(views.at(-1)!.isReplaying).toBe(false);
    expect(views.at(-1)!.replayPly).toBeNull();

    controller.selectReplayPly(0);
    controller.selectReplayPly(99);
    expect(views.at(-1)!.isReplaying).toBe(false);
    expect(views.at(-1)!.replayPly).toBeNull();

    // exitReplay when already live is a no-op
    const countBeforeExit = views.length;
    controller.exitReplay();
    expect(views.length).toBe(countBeforeExit);
    expect(spy.played).toEqual([]);

    controller.destroy();
  });

  it('ignores board clicks/hints during replay, preserves replay across settings, and exports full live transcript', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    controller.selectNode(0);
    vi.advanceTimersByTime(150);
    const liveView = views.at(-1)!;
    expect(liveView.history).toHaveLength(2);

    controller.selectReplayPly(1);
    expect(views.at(-1)!.isReplaying).toBe(true);

    const countDuringReplay = views.length;
    controller.selectNode(3);
    expect(controller.requestHint()).toBeNull();
    expect(views.length).toBe(countDuringReplay);

    // Settings changes preserve replayPly
    controller.setDifficulty('hard');
    controller.setFirstPlayer('machine');
    controller.setTheme('dark');
    controller.toggleMute();
    controller.toggleCoordinates();
    expect(views.at(-1)!.replayPly).toBe(1);
    expect(views.at(-1)!.isReplaying).toBe(true);

    // getTranscript always reflects full live game, even while replaying ply 1
    expect(controller.getTranscript()).toBe(
      formatTranscript(liveView.history, {
        startingPlayer: liveView.game.startingPlayer,
        result: liveView.game.result,
      }),
    );
    expect(views.at(-1)!.liveResult).toBe(liveView.game.result);

    controller.destroy();
  });

  it('lets scheduled Machine turns finish cleanly in the background without exiting replay', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Human plays ply 1, Machine starts thinking
    controller.selectNode(0);
    expect(views.at(-1)!.isMachineThinking).toBe(true);
    expect(views.at(-1)!.history).toHaveLength(1);

    // Enter replay at ply 0 while Machine is thinking
    controller.selectReplayPly(0);
    expect(views.at(-1)!.replayPly).toBe(0);
    expect(views.at(-1)!.game.board[0]).toBeNull();

    // Machine finishes ply 2 in the background
    vi.advanceTimersByTime(150);
    const stillReplaying = views.at(-1)!;
    expect(stillReplaying.isMachineThinking).toBe(false);
    expect(stillReplaying.isReplaying).toBe(true);
    expect(stillReplaying.replayPly).toBe(0);
    expect(stillReplaying.history).toHaveLength(2);
    expect(stillReplaying.game.board[0]).toBeNull();

    // Exiting replay reveals the updated live state with Machine's move
    controller.exitReplay();
    const afterExit = views.at(-1)!;
    expect(afterExit.isReplaying).toBe(false);
    expect(afterExit.replayPly).toBeNull();
    expect(afterExit.game.board[0]).toBe('human');
    expect(afterExit.game.lastMove?.player).toBe('machine');
    expect(afterExit.game.unplaced.machine).toBe(8);

    controller.destroy();
  });

  it('ignores non-finite ply/delta inputs and invokes optional onDestroy callback', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const onDestroy = vi.fn();
    const controller = new GameController({
      onRender: (view) => views.push(view),
      onDestroy,
      aiDelayMs: 100,
    });

    controller.selectNode(0);
    vi.advanceTimersByTime(150);
    expect(views.at(-1)!.history).toHaveLength(2);

    const beforeInvalid = views.length;
    controller.selectReplayPly(Number.NaN);
    controller.selectReplayPly(Number.POSITIVE_INFINITY);
    controller.selectReplayPly(Number.NEGATIVE_INFINITY);
    controller.stepReplay(Number.NaN);
    controller.stepReplay(Number.POSITIVE_INFINITY);
    expect(views.length).toBe(beforeInvalid);
    expect(views.at(-1)!.isReplaying).toBe(false);
    expect(views.at(-1)!.replayPly).toBeNull();

    controller.destroy();
    expect(onDestroy).toHaveBeenCalledTimes(1);
  });

  it('clears selectedNode and legalDestinations on replay without requestHint, and suspends/resumes pendingCapture', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const initial: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        4: 'human',
        6: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
        14: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const controller = new GameController({
      initialState: initial,
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Make a move so history is non-empty, then select a piece WITHOUT requestHint
    controller.selectNode(0);
    controller.selectNode(7);
    vi.advanceTimersByTime(150);
    controller.selectNode(7);
    expect(views.at(-1)!.selectedNode).toBe(7);
    expect(views.at(-1)!.legalDestinations.length).toBeGreaterThan(0);

    controller.stepReplay(-1);
    expect(views.at(-1)!.selectedNode).toBeNull();
    expect(views.at(-1)!.legalDestinations).toEqual([]);
    controller.exitReplay();

    // Now test pendingCapture suspended during replay and resumed on exit
    const millState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        8: 'machine',
        10: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 7, machine: 7 },
    };
    const millViews: ViewState[] = [];
    const millController = new GameController({
      initialState: millState,
      onRender: (view) => millViews.push(view),
      aiDelayMs: 100,
    });

    millController.selectNode(2); // forms mill [0,1,2] -> pendingCapture
    expect(millViews.at(-1)!.capturableNodes.length).toBeGreaterThan(0);
    const target = millViews.at(-1)!.capturableNodes[0]!;

    millController.selectReplayPly(0);
    expect(millViews.at(-1)!.capturableNodes).toEqual([]);
    millController.selectNode(target); // ignored during replay
    expect(millViews.at(-1)!.isReplaying).toBe(true);

    millController.exitReplay();
    expect(millViews.at(-1)!.capturableNodes).toContain(target);
    millController.selectNode(target); // completes capture
    expect(millViews.at(-1)!.game.board[target]).toBeNull();

    controller.destroy();
    millController.destroy();
  });

  it('supports multi-turn undo timeline scrub, gameOver liveResult replay, and background Machine mill+capture', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 100,
    });

    // Play 2 rounds (4 plies)
    controller.selectNode(0);
    vi.advanceTimersByTime(150);
    controller.selectNode(2);
    vi.advanceTimersByTime(150);
    expect(views.at(-1)!.history).toHaveLength(4);
    const ply1Board = views.at(-1)!.game.board;
    expect(ply1Board[0]).toBe('human');

    // Enter replay at ply 1, then undo -> rewinds to ply 2 live, timeline remains scrubbable
    controller.selectReplayPly(1);
    controller.undo();
    const afterUndo = views.at(-1)!;
    expect(afterUndo.isReplaying).toBe(false);
    expect(afterUndo.history).toHaveLength(2);
    controller.selectReplayPly(1);
    expect(views.at(-1)!.game.board[0]).toBe('human');
    expect(views.at(-1)!.game.board[2]).toBeNull();
    controller.selectReplayPly(0);
    expect(views.at(-1)!.game.board[0]).toBeNull();
    controller.destroy();

    // gameOver replay preserves liveResult and full transcript
    const winReady: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        4: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      pendingCapture: true,
      unplaced: { human: 0, machine: 0 },
    };
    const winViews: ViewState[] = [];
    const winController = new GameController({
      initialState: winReady,
      onRender: (view) => winViews.push(view),
    });
    // Record a placement first so history has a ply to scrub
    const nearWin: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        4: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };
    winController.destroy();

    const nwViews: ViewState[] = [];
    const nwController = new GameController({
      initialState: nearWin,
      onRender: (view) => nwViews.push(view),
    });
    nwController.selectNode(4);
    nwController.selectNode(2); // completes mill [0,1,2]
    nwController.selectNode(8); // wins (opponent reduced to 2 pieces)
    expect(nwViews.at(-1)!.game.phase).toBe('gameOver');
    const finalResult = nwViews.at(-1)!.game.result;
    expect(finalResult?.kind).toBe('win');

    nwController.selectReplayPly(0);
    expect(nwViews.at(-1)!.game.result).toBeNull();
    expect(nwViews.at(-1)!.liveResult).toEqual(finalResult);
    expect(nwController.getTranscript()).toContain(
      'Result: You win (opponent reduced to 2 pieces)',
    );
    nwController.exitReplay();
    expect(nwViews.at(-1)!.canRequestHint).toBe(false);
    nwController.destroy();

    // Machine mill+capture completes in background during replay
    const aiMillState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        1: 'machine',
        8: 'human',
        10: 'human',
        14: 'human',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 5, machine: 5 },
    };
    const aiViews: ViewState[] = [];
    const aiController = new GameController({
      initialState: aiMillState,
      initialDifficulty: 'medium',
      aiDelayMs: 100,
      aiCaptureDelayMs: 120,
      onRender: (view) => aiViews.push(view),
    });
    // Human plays node 20 (leaving node 2 open for Machine mill [0,1,2])
    aiController.selectNode(20);
    aiController.selectReplayPly(0);
    vi.advanceTimersByTime(100); // Machine forms mill
    vi.advanceTimersByTime(120); // Machine executes follow-up capture
    expect(aiViews.at(-1)!.isReplaying).toBe(true);
    expect(aiViews.at(-1)!.replayPly).toBe(0);
    expect(aiViews.at(-1)!.isMachineThinking).toBe(false);
    aiController.exitReplay();
    const afterAiExit = aiViews.at(-1)!;
    expect(afterAiExit.history[1]?.captured).not.toBeNull();
    expect(afterAiExit.game.captured.machine).toBe(1);
    aiController.destroy();
  });
});
