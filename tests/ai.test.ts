import { describe, expect, it, vi } from 'vitest';
import {
  chooseAiMove,
  computeHint,
  evaluatePosition,
  evaluateState,
  scoreToHumanPercent,
} from '../src/engine/ai';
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

describe('Position evaluation and Hint engine', () => {
  it('maps scores to human percentages with sigmoid clamping and terminal bounds', () => {
    expect(scoreToHumanPercent(0)).toBe(50);
    expect(scoreToHumanPercent(100_000)).toBe(100);
    expect(scoreToHumanPercent(99_900)).toBe(100);
    expect(scoreToHumanPercent(-100_000)).toBe(0);
    expect(scoreToHumanPercent(-99_900)).toBe(0);

    const smallPos = scoreToHumanPercent(100);
    const largePos = scoreToHumanPercent(300);
    const hugeNonTerminal = scoreToHumanPercent(5000);
    expect(smallPos).toBeGreaterThan(50);
    expect(largePos).toBeGreaterThan(smallPos);
    expect(hugeNonTerminal).toBe(96);
    expect(scoreToHumanPercent(99_899)).toBe(96);

    const smallNeg = scoreToHumanPercent(-100);
    const hugeNegNonTerminal = scoreToHumanPercent(-5000);
    expect(smallNeg).toBeLessThan(50);
    expect(smallPos + smallNeg).toBe(100);
    expect(hugeNegNonTerminal).toBe(4);
    expect(scoreToHumanPercent(-99_899)).toBe(4);
  });

  it('evaluates initial, advantage, and terminal states from the human perspective', () => {
    const initial = evaluatePosition(createInitialState());
    expect(initial.score).toBe(0);
    expect(initial.humanPercent).toBe(50);
    expect(initial.source).toBe('heuristic');

    const humanAhead: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        9: 'human',
        12: 'human',
        16: 'machine',
        20: 'machine',
        22: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };
    const aheadEval = evaluatePosition(humanAhead);
    expect(aheadEval.score).toBeGreaterThan(0);
    expect(aheadEval.humanPercent).toBeGreaterThan(50);
    expect(aheadEval.source).toBe('heuristic');

    const humanWin: GameState = {
      ...humanAhead,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    expect(evaluatePosition(humanWin)).toMatchObject({ humanPercent: 100, source: 'terminal' });

    const machineWin: GameState = {
      ...humanAhead,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'machine', reason: 'no-legal-moves' },
    };
    expect(evaluatePosition(machineWin)).toMatchObject({ humanPercent: 0, source: 'terminal' });

    const draw: GameState = {
      ...humanAhead,
      phase: 'gameOver',
      result: { kind: 'draw', reason: 'threefold-repetition' },
    };
    expect(evaluatePosition(draw)).toEqual({ score: 0, humanPercent: 50, source: 'terminal' });
  });

  it('returns null from computeHint when the game is over', () => {
    const over: GameState = {
      ...createInitialState(),
      phase: 'gameOver',
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    expect(computeHint(over)).toBeNull();
  });

  it('suggests legal moves and search evaluations across all active phases within budget', () => {
    const states: readonly GameState[] = [
      createInitialState(),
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
        currentPlayer: 'human',
        unplaced: { human: 0, machine: 0 },
      },
      // Flying
      {
        ...createInitialState(),
        board: makeBoard({
          0: 'human',
          10: 'human',
          20: 'human',
          2: 'machine',
          12: 'machine',
          22: 'machine',
        }),
        phase: 'moving',
        currentPlayer: 'human',
        unplaced: { human: 0, machine: 0 },
      },
      // Pending capture
      {
        ...createInitialState(),
        board: makeBoard({
          0: 'human',
          1: 'human',
          2: 'human',
          8: 'machine',
          10: 'machine',
          12: 'machine',
          14: 'machine',
        }),
        phase: 'moving',
        currentPlayer: 'human',
        pendingCapture: true,
        unplaced: { human: 0, machine: 0 },
      },
    ];

    for (const state of states) {
      const legal = getAllLegalMoves(state);
      const start = performance.now();
      const hint = computeHint(state, () => 0);
      const elapsed = performance.now() - start;

      expect(hint).not.toBeNull();
      expect(legal).toContainEqual(hint!.move);
      expect(hint!.evaluation.humanPercent).toBeGreaterThanOrEqual(0);
      expect(hint!.evaluation.humanPercent).toBeLessThanOrEqual(100);
      expect(['search', 'terminal']).toContain(hint!.evaluation.source);
      expect(elapsed).toBeLessThan(700);
    }
  });

  it('suggests an immediate mill completion for human and handles single-move shortcuts', () => {
    const millPlacement: GameState = {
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
    const hint = computeHint(millPlacement, () => 0);
    expect(hint?.move).toEqual({ type: 'place', to: 2 });
    expect(hint?.evaluation.source).toBe('search');

    const singleCapture: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        8: 'machine',
        9: 'machine',
        10: 'machine',
        16: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      pendingCapture: true,
      unplaced: { human: 0, machine: 0 },
    };
    const forced = computeHint(singleCapture, () => 0);
    expect(forced?.move).toEqual({ type: 'capture', target: 16 });
    expect(forced?.evaluation).toEqual(
      evaluatePosition(applyMove(singleCapture, { type: 'capture', target: 16 })),
    );
  });

  it('normalizes computeHint evaluation to the human perspective when called on a machine turn', () => {
    const machineWinning: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        1: 'machine',
        3: 'machine', // 3 -> 2 forms mill and captures human down to 2
        12: 'machine',
        8: 'human',
        14: 'human',
        20: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 0 },
    };
    const hint = computeHint(machineWinning, () => 0);
    expect(hint?.move).toEqual({ type: 'move', from: 3, to: 2 });
    expect(hint?.evaluation.score).toBeLessThan(0);
    expect(hint?.evaluation.humanPercent).toBe(0);
  });

  it('falls back cleanly when search hits the deadline immediately, handles zero legal moves, and never mutates frozen input', () => {
    const baseState = applyMove(createInitialState(), { type: 'place', to: 9 });
    const frozenBoard = Object.freeze([...baseState.board]);
    const frozenState: GameState = Object.freeze({
      ...baseState,
      board: frozenBoard,
    });

    // Immutability check under normal evaluation
    expect(evaluatePosition(frozenState).source).toBe('heuristic');

    // Simulate immediate deadline expiry on performance.now()
    let tick = 1000;
    const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => {
      const current = tick;
      tick += 500;
      return current;
    });
    try {
      const machineHint = computeHint(frozenState, () => 0);
      expect(machineHint).not.toBeNull();
      expect(getAllLegalMoves(frozenState)).toContainEqual(machineHint!.move);
      expect(Number.isFinite(machineHint!.evaluation.score)).toBe(true);
      expect(machineHint!.evaluation.source).toBe('search');

      const humanState = createInitialState();
      const humanHint = computeHint(humanState, () => 0);
      expect(humanHint).not.toBeNull();
      expect(getAllLegalMoves(humanState)).toContainEqual(humanHint!.move);
      expect(Number.isFinite(humanHint!.evaluation.score)).toBe(true);
    } finally {
      nowSpy.mockRestore();
    }

    // Non-gameOver state with 0 legal moves (all human pieces blocked, >3 pieces)
    const blockedState: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'machine',
        7: 'machine',
        2: 'human',
        3: 'machine',
        4: 'human',
        5: 'machine',
        6: 'human',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };
    expect(getAllLegalMoves(blockedState)).toEqual([]);
    expect(computeHint(blockedState)).toBeNull();
  });
});
