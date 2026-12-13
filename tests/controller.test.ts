import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../src/engine/rules';
import type { Cell, GameState, Player } from '../src/engine/types';
import { GameController } from '../src/ui/controller';
import type { ViewState } from '../src/ui/renderer';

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
});
