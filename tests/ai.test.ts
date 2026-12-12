import { describe, expect, it } from 'vitest';
import { chooseAiMove, evaluateState } from '../src/engine/ai';
import { applyMove, createInitialState, getAllLegalMoves } from '../src/engine/rules';
import type { Cell, Difficulty, GameState, Player } from '../src/engine/types';

function makeBoard(pieces: Readonly<Record<number, Player>>): readonly Cell[] {
  const board: Cell[] = Array.from({ length: 24 }, () => null);
  for (const [key, player] of Object.entries(pieces)) {
    board[Number(key)] = player;
  }
  return board;
}

describe('Machine AI engine', () => {
  const difficulties: readonly Difficulty[] = ['easy', 'medium', 'hard'];

  it('returns null when the game is over', () => {
    const over: GameState = {
      ...createInitialState(),
      phase: 'gameOver',
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    for (const difficulty of difficulties) {
      expect(chooseAiMove(over, difficulty)).toBeNull();
    }
  });

  it('returns a legal move across placement, moving, flying, and capture states for all difficulties', () => {
    const states: readonly GameState[] = [
      // Placement
      applyMove(createInitialState(), { type: 'place', to: 9 }),
      // Moving
      {
        ...createInitialState(),
        board: makeBoard({
          0: 'human',
          2: 'human',
          4: 'human',
          6: 'human',
          8: 'machine',
          10: 'machine',
          12: 'machine',
          14: 'machine',
        }),
        phase: 'moving',
        currentPlayer: 'machine',
        unplaced: { human: 0, machine: 0 },
      },
      // Flying
      {
        ...createInitialState(),
        board: makeBoard({
          0: 'human',
          2: 'human',
          4: 'human',
          6: 'human',
          8: 'machine',
          12: 'machine',
          16: 'machine',
        }),
        phase: 'moving',
        currentPlayer: 'machine',
        unplaced: { human: 0, machine: 0 },
      },
      // Pending capture
      {
        ...createInitialState(),
        board: makeBoard({
          0: 'machine',
          1: 'machine',
          2: 'machine',
          8: 'human',
          10: 'human',
          12: 'human',
          14: 'human',
        }),
        phase: 'moving',
        currentPlayer: 'machine',
        pendingCapture: true,
        unplaced: { human: 0, machine: 0 },
      },
    ];

    for (const state of states) {
      const legal = getAllLegalMoves(state);
      for (const difficulty of difficulties) {
        const move = chooseAiMove(state, difficulty);
        expect(move).not.toBeNull();
        expect(legal).toContainEqual(move);
      }
    }
  });

  it('completes an immediate mill during placement on medium and hard', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        1: 'machine', // placing on 2 completes mill [0,1,2]
        7: 'human',
        9: 'human',
        12: 'human',
      }),
      phase: 'placing',
      currentPlayer: 'machine',
      unplaced: { human: 6, machine: 7 },
    };

    for (const difficulty of ['medium', 'hard'] as const) {
      const move = chooseAiMove(state, difficulty);
      expect(move).toEqual({ type: 'place', to: 2 });
    }
  });

  it('completes a winning mill move during moving phase on medium and hard', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        1: 'machine',
        3: 'machine', // 3 -> 2 forms mill [0,1,2] and lets machine capture human down to 2
        12: 'machine',
        8: 'human',
        14: 'human',
        20: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 0 },
    };

    for (const difficulty of ['medium', 'hard'] as const) {
      const move = chooseAiMove(state, difficulty);
      expect(move).toEqual({ type: 'move', from: 3, to: 2 });
    }
  });

  it('evaluates material and mill advantage positively for the maximizing player', () => {
    const advantage: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        1: 'machine',
        2: 'machine',
        9: 'machine',
        12: 'machine',
        16: 'human',
        20: 'human',
        22: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 0 },
    };

    expect(evaluateState(advantage, 'machine')).toBeGreaterThan(0);
    expect(evaluateState(advantage, 'human')).toBeLessThan(0);
  });

  it('completes Hard difficulty search within 1500ms in mid-game and flying positions', () => {
    const midGameState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        3: 'machine',
        8: 'machine',
        11: 'machine',
        14: 'machine',
        17: 'machine',
        21: 'machine',
        1: 'human',
        4: 'human',
        7: 'human',
        10: 'human',
        13: 'human',
        16: 'human',
        20: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 0 },
    };

    const midStart = performance.now();
    const midMove = chooseAiMove(midGameState, 'hard', () => 0);
    expect(midMove).not.toBeNull();
    expect(performance.now() - midStart).toBeLessThan(1500);

    const flyingState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        10: 'machine',
        20: 'machine',
        2: 'human',
        12: 'human',
        22: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 0 },
    };

    const start = performance.now();
    const move = chooseAiMove(flyingState, 'hard', () => 0);
    const elapsed = performance.now() - start;

    expect(move).not.toBeNull();
    expect(elapsed).toBeLessThan(1500);
  });

  it('handles deterministic easy branches, single-move shortcut, and terminal evaluations', () => {
    const state = applyMove(createInitialState(), { type: 'place', to: 9 });
    // rng < 0.65 picks from top candidates; rng >= 0.65 picks across all legal moves
    expect(chooseAiMove(state, 'easy', () => 0.1)).not.toBeNull();
    expect(chooseAiMove(state, 'easy', () => 0.9)).not.toBeNull();

    // Terminal draw & win evaluations
    const drawState: GameState = {
      ...state,
      phase: 'gameOver',
      result: { kind: 'draw', reason: 'fifty-move-rule' },
    };
    expect(evaluateState(drawState, 'machine')).toBe(0);

    const winState: GameState = {
      ...state,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'machine', reason: 'insufficient-pieces' },
    };
    expect(evaluateState(winState, 'machine')).toBeGreaterThan(0);
    expect(evaluateState(winState, 'human')).toBeLessThan(0);

    // Single legal capture shortcut
    const singleCapture: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        1: 'machine',
        2: 'machine',
        8: 'human',
        9: 'human',
        10: 'human',
        16: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'machine',
      pendingCapture: true,
      unplaced: { human: 0, machine: 0 },
    };
    expect(chooseAiMove(singleCapture, 'hard', () => 0)).toEqual({ type: 'capture', target: 16 });
  });
});
