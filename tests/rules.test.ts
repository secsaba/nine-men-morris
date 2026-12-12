import { describe, expect, it } from 'vitest';
import {
  applyMove,
  countPiecesOnBoard,
  createInitialState,
  getCapturableNodes,
  isInMill,
} from '../src/engine/rules';
import type { Cell, GameState, Player } from '../src/engine/types';

function makeBoard(pieces: Readonly<Record<number, Player>>): readonly Cell[] {
  const board: Cell[] = Array.from({ length: 24 }, () => null);
  for (const [key, player] of Object.entries(pieces)) {
    board[Number(key)] = player;
  }
  return board;
}

describe('Placement phase, mills, and captures', () => {
  it('creates an empty initial state with 9 unplaced pieces per player', () => {
    const state = createInitialState();
    expect(state.board).toHaveLength(24);
    expect(state.board.every((cell) => cell === null)).toBe(true);
    expect(state.currentPlayer).toBe('human');
    expect(state.phase).toBe('placing');
    expect(state.pendingCapture).toBe(false);
    expect(state.unplaced).toEqual({ human: 9, machine: 9 });
    expect(state.captured).toEqual({ human: 0, machine: 0 });
    expect(state.result).toBeNull();
  });

  it('alternates turns on non-mill placements and updates unplaced counts', () => {
    const s0 = createInitialState();
    const s1 = applyMove(s0, { type: 'place', to: 0 });

    expect(s1.board[0]).toBe('human');
    expect(s1.unplaced.human).toBe(8);
    expect(s1.unplaced.machine).toBe(9);
    expect(s1.currentPlayer).toBe('machine');
    expect(s1.pendingCapture).toBe(false);
    expect(s1.lastMove).toEqual({
      player: 'human',
      action: 'place',
      from: null,
      to: 0,
      captured: null,
    });
    // Original state remains immutable
    expect(s0.board[0]).toBeNull();

    const s2 = applyMove(s1, { type: 'place', to: 8 });
    expect(s2.board[8]).toBe('machine');
    expect(s2.unplaced.machine).toBe(8);
    expect(s2.currentPlayer).toBe('human');
  });

  it('rejects placing on an occupied intersection or out-of-range node', () => {
    const s1 = applyMove(createInitialState(), { type: 'place', to: 0 });
    expect(() => applyMove(s1, { type: 'place', to: 0 })).toThrow();
    expect(() => applyMove(s1, { type: 'place', to: 24 })).toThrow();
    expect(() => applyMove(s1, { type: 'place', to: -1 })).toThrow();
  });

  it('detects a mill on placement and enters pendingCapture without switching player', () => {
    let state = createInitialState();
    state = applyMove(state, { type: 'place', to: 0 }); // human
    state = applyMove(state, { type: 'place', to: 8 }); // machine
    state = applyMove(state, { type: 'place', to: 1 }); // human
    state = applyMove(state, { type: 'place', to: 9 }); // machine
    state = applyMove(state, { type: 'place', to: 2 }); // human forms mill [0,1,2]

    expect(isInMill(state.board, 2, 'human')).toBe(true);
    expect(state.pendingCapture).toBe(true);
    expect(state.currentPlayer).toBe('human');
    expect(getCapturableNodes(state)).toEqual([8, 9]);
  });

  it('protects opponent pieces in a mill when non-mill opponent pieces exist', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        8: 'machine',
        9: 'machine',
        10: 'machine', // machine mill [8,9,10]
        16: 'machine', // unprotected machine piece
      }),
      currentPlayer: 'human',
      pendingCapture: true,
      unplaced: { human: 6, machine: 5 },
    };

    expect(getCapturableNodes(state)).toEqual([16]);
    expect(() => applyMove(state, { type: 'capture', target: 8 })).toThrow();

    const afterCapture = applyMove(state, { type: 'capture', target: 16 });
    expect(afterCapture.board[16]).toBeNull();
    expect(afterCapture.captured.human).toBe(1);
    expect(afterCapture.pendingCapture).toBe(false);
    expect(afterCapture.currentPlayer).toBe('machine');
  });

  it('allows capturing opponent pieces in a mill when all opponent pieces are in mills', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        8: 'machine',
        9: 'machine',
        10: 'machine',
      }),
      currentPlayer: 'human',
      pendingCapture: true,
      unplaced: { human: 6, machine: 6 },
      lastMove: { player: 'human', action: 'place', from: null, to: 2, captured: null },
    };

    expect(getCapturableNodes(state)).toEqual([8, 9, 10]);

    const afterCapture = applyMove(state, { type: 'capture', target: 9 });
    expect(afterCapture.board[9]).toBeNull();
    expect(countPiecesOnBoard(afterCapture.board, 'machine')).toBe(2);
    expect(afterCapture.lastMove).toEqual({
      player: 'human',
      action: 'place',
      from: null,
      to: 2,
      captured: 9,
    });
  });

  it('transitions from placing to moving after all 18 pieces are placed and any capture resolves', () => {
    const base: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        3: 'human',
        4: 'human',
        5: 'human',
        7: 'human',
        8: 'human',
        10: 'human',
        12: 'human',
        9: 'machine',
        11: 'machine',
        13: 'machine',
        14: 'machine',
        15: 'machine',
        16: 'machine',
        17: 'machine',
        19: 'machine',
      }),
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 1 },
    };

    // Machine places its 9th piece on 18, forming mill [16,17,18]
    const withMill = applyMove(base, { type: 'place', to: 18 });
    expect(withMill.pendingCapture).toBe(true);
    expect(withMill.phase).toBe('placing');

    // After machine captures an unprotected human piece (e.g. 0), phase transitions to moving
    const afterCapture = applyMove(withMill, { type: 'capture', target: 0 });
    expect(afterCapture.pendingCapture).toBe(false);
    expect(afterCapture.phase).toBe('moving');
    expect(afterCapture.currentPlayer).toBe('human');
  });
});
