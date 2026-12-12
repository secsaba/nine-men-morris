import { describe, expect, it, vi } from 'vitest';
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

    vi.advanceTimersByTime(150);
    const afterMachine = views.at(-1)!;
    expect(afterMachine.isMachineThinking).toBe(false);
    expect(afterMachine.game.currentPlayer).toBe('human');
    expect(afterMachine.game.lastMove?.player).toBe('machine');
    expect(afterMachine.game.unplaced.machine).toBe(8);

    vi.useRealTimers();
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

    vi.useRealTimers();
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

  it('cancels pending machine timer on New Game and resets state cleanly', () => {
    vi.useFakeTimers();
    const views: ViewState[] = [];
    const controller = new GameController({
      onRender: (view) => views.push(view),
      aiDelayMs: 200,
    });

    controller.selectNode(0);
    expect(views.at(-1)!.isMachineThinking).toBe(true);

    controller.newGame();
    vi.advanceTimersByTime(500);

    const finalView = views.at(-1)!;
    expect(finalView.isMachineThinking).toBe(false);
    expect(finalView.game.board.every((cell) => cell === null)).toBe(true);
    expect(finalView.game.unplaced).toEqual({ human: 9, machine: 9 });

    vi.useRealTimers();
  });
});
