import { describe, expect, it } from 'vitest';
import {
  applyMove,
  canPlayerFly,
  countPiecesOnBoard,
  createInitialState,
  getAllLegalMoves,
  getCapturableNodes,
  getLegalDestinations,
  getMillsAtNode,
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

describe('Movement phase, flying, win and draw detection', () => {
  it('returns only adjacent empty destinations during normal movement', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human', // blocks 0 -> 1
        4: 'human',
        6: 'human',
        8: 'machine',
        9: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    expect(canPlayerFly(state, 'human')).toBe(false);
    expect(getLegalDestinations(state, 0)).toEqual([7]);
    expect(getLegalDestinations(state, 8)).toEqual([]); // opponent piece

    const moved = applyMove(state, { type: 'move', from: 0, to: 7 });
    expect(moved.board[0]).toBeNull();
    expect(moved.board[7]).toBe('human');
    expect(moved.currentPlayer).toBe('machine');
    expect(moved.lastMove).toEqual({
      player: 'human',
      action: 'move',
      from: 0,
      to: 7,
      captured: null,
    });

    // Rejects non-adjacent move when player has > 3 pieces
    expect(() => applyMove(state, { type: 'move', from: 0, to: 16 })).toThrow();
  });

  it('allows flying to any empty intersection when a player has exactly 3 pieces', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        4: 'human',
        6: 'human',
        8: 'machine',
        9: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    expect(canPlayerFly(state, 'human')).toBe(true);
    const destinations = getLegalDestinations(state, 0);
    expect(destinations).toHaveLength(17); // 24 - 7 occupied
    expect(destinations).toContain(16);

    const flown = applyMove(state, { type: 'move', from: 0, to: 16 });
    expect(flown.board[0]).toBeNull();
    expect(flown.board[16]).toBe('human');
    expect(flown.lastMove?.action).toBe('fly');
  });

  it('triggers capture when sliding into a mill and declares win when opponent drops to 2 pieces', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        3: 'human', // can slide 3 -> 2 to form mill [0,1,2]
        5: 'human',
        8: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const withMill = applyMove(state, { type: 'move', from: 3, to: 2 });
    expect(withMill.pendingCapture).toBe(true);
    expect(withMill.currentPlayer).toBe('human');

    const won = applyMove(withMill, { type: 'capture', target: 8 });
    expect(won.phase).toBe('gameOver');
    expect(won.result).toEqual({
      kind: 'win',
      winner: 'human',
      reason: 'insufficient-pieces',
    });
    expect(getAllLegalMoves(won)).toEqual([]);
  });

  it('declares win when the next player has zero legal moves', () => {
    // Machine has 4 pieces completely boxed in on corners/midpoints:
    // 0 (neighbors 1,7 occupied), 2 (neighbors 1,3 occupied), 4 (neighbors 3,5 occupied), 6 (neighbors 5,7 occupied)
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        2: 'machine',
        4: 'machine',
        6: 'machine',
        1: 'human',
        3: 'human',
        5: 'human',
        15: 'human', // slides 15 -> 7 to seal machine's last escape
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const sealed = applyMove(state, { type: 'move', from: 15, to: 7 });
    expect(sealed.phase).toBe('gameOver');
    expect(sealed.result).toEqual({
      kind: 'win',
      winner: 'human',
      reason: 'no-legal-moves',
    });
  });

  it('declares a draw on threefold position repetition', () => {
    let state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        4: 'human',
        16: 'human',
        20: 'human',
        2: 'machine',
        6: 'machine',
        18: 'machine',
        22: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    // Repeat back-and-forth cycle: (0->1, 2->3, 1->0, 3->2)
    for (let cycle = 0; cycle < 3; cycle++) {
      state = applyMove(state, { type: 'move', from: 0, to: 1 });
      if (state.phase === 'gameOver') break;
      state = applyMove(state, { type: 'move', from: 2, to: 3 });
      if (state.phase === 'gameOver') break;
      state = applyMove(state, { type: 'move', from: 1, to: 0 });
      if (state.phase === 'gameOver') break;
      state = applyMove(state, { type: 'move', from: 3, to: 2 });
      if (state.phase === 'gameOver') break;
    }

    expect(state.phase).toBe('gameOver');
    expect(state.result).toEqual({
      kind: 'draw',
      reason: 'threefold-repetition',
    });
  });

  it('declares a draw after 50 consecutive half-moves without a capture in moving phase', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        4: 'human',
        16: 'human',
        20: 'human',
        2: 'machine',
        6: 'machine',
        18: 'machine',
        22: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
      halfMovesSinceCapture: 49,
    };

    const drawn = applyMove(state, { type: 'move', from: 0, to: 1 });
    expect(drawn.phase).toBe('gameOver');
    expect(drawn.result).toEqual({
      kind: 'draw',
      reason: 'fifty-move-rule',
    });
  });

  it('enumerates all legal moves accurately across placing, moving, and pendingCapture states', () => {
    const initial = createInitialState();
    expect(getAllLegalMoves(initial)).toHaveLength(24);

    const movingState: GameState = {
      ...initial,
      board: makeBoard({
        0: 'human',
        4: 'human',
        16: 'human',
        20: 'human',
        2: 'machine',
        6: 'machine',
        18: 'machine',
        22: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };
    // Each of the 4 human corner pieces has 2 empty neighbors => 8 legal moves
    expect(getAllLegalMoves(movingState)).toHaveLength(8);
  });

  it('triggers a new capture when sliding out of an existing mill and back in on a later turn', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human', // existing mill [0,1,2]
        6: 'human',
        10: 'machine',
        12: 'machine',
        14: 'machine',
        20: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    // Human opens the mill: 2 -> 3
    const opened = applyMove(state, { type: 'move', from: 2, to: 3 });
    expect(opened.pendingCapture).toBe(false);
    expect(opened.currentPlayer).toBe('machine');

    // Machine makes a non-interfering move: 20 -> 21
    const afterMachine = applyMove(opened, { type: 'move', from: 20, to: 21 });
    expect(afterMachine.currentPlayer).toBe('human');

    // Human closes the mill again: 3 -> 2 -> triggers a fresh capture
    const reclosed = applyMove(afterMachine, { type: 'move', from: 3, to: 2 });
    expect(reclosed.pendingCapture).toBe(true);
    expect(reclosed.currentPlayer).toBe('human');
  });

  it('grants a single capture on double-mill formation during placement', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        1: 'human',
        2: 'human',
        6: 'human',
        7: 'human', // placing on 0 completes both [0,1,2] and [6,7,0]
        8: 'machine',
        10: 'machine',
        12: 'machine',
      }),
      phase: 'placing',
      currentPlayer: 'human',
      unplaced: { human: 5, machine: 6 },
    };

    const withDoubleMill = applyMove(state, { type: 'place', to: 0 });
    expect(withDoubleMill.pendingCapture).toBe(true);
    expect(getAllLegalMoves(withDoubleMill)).toHaveLength(3);

    const afterSingleCapture = applyMove(withDoubleMill, { type: 'capture', target: 8 });
    expect(afterSingleCapture.pendingCapture).toBe(false);
    expect(afterSingleCapture.currentPlayer).toBe('machine');
  });

  it('allows a surrounded 3-piece player to fly instead of losing by no-legal-moves', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'machine',
        2: 'machine',
        4: 'machine', // 3 pieces -> can fly even when all adjacent nodes are blocked
        1: 'human',
        3: 'human',
        5: 'human',
        15: 'human', // moves 15 -> 7 to block 0's last neighbor
      }),
      phase: 'moving',
      currentPlayer: 'human',
      unplaced: { human: 0, machine: 0 },
    };

    const afterMove = applyMove(state, { type: 'move', from: 15, to: 7 });
    expect(afterMove.phase).toBe('moving');
    expect(afterMove.result).toBeNull();
    expect(canPlayerFly(afterMove, 'machine')).toBe(true);
  });

  it('resets 50-move counter and repetition history after a capture', () => {
    const state: GameState = {
      ...createInitialState(),
      board: makeBoard({
        0: 'human',
        1: 'human',
        2: 'human',
        6: 'human',
        10: 'machine',
        12: 'machine',
        14: 'machine',
        20: 'machine',
      }),
      phase: 'moving',
      currentPlayer: 'human',
      pendingCapture: true,
      unplaced: { human: 0, machine: 0 },
      halfMovesSinceCapture: 48,
      positionCounts: { 'dummy|human': 2 },
    };

    const afterCapture = applyMove(state, { type: 'capture', target: 20 });
    expect(afterCapture.halfMovesSinceCapture).toBe(0);
    expect(Object.keys(afterCapture.positionCounts)).toHaveLength(1);
  });

  it('enforces applyMove error guards across invalid phases and states', () => {
    const placing = createInitialState();
    expect(() => applyMove(placing, { type: 'capture', target: 0 })).toThrow();
    expect(() => applyMove(placing, { type: 'move', from: 0, to: 1 })).toThrow();
    expect(getCapturableNodes(placing)).toEqual([]);
    expect(getLegalDestinations(placing, 0)).toEqual([]);

    const pendingState: GameState = {
      ...placing,
      board: makeBoard({ 0: 'human', 1: 'human', 2: 'human', 8: 'machine' }),
      pendingCapture: true,
      unplaced: { human: 6, machine: 8 },
    };
    expect(() => applyMove(pendingState, { type: 'place', to: 3 })).toThrow();

    const movingState: GameState = {
      ...placing,
      phase: 'moving',
      unplaced: { human: 0, machine: 0 },
    };
    expect(() => applyMove(movingState, { type: 'place', to: 0 })).toThrow();

    const exhaustedPlacing: GameState = {
      ...placing,
      unplaced: { human: 0, machine: 1 },
    };
    expect(() => applyMove(exhaustedPlacing, { type: 'place', to: 0 })).toThrow();

    const overState: GameState = {
      ...movingState,
      phase: 'gameOver',
      result: { kind: 'draw', reason: 'fifty-move-rule' },
    };
    expect(() => applyMove(overState, { type: 'move', from: 0, to: 1 })).toThrow();
  });

  it('supports choosing startingPlayer in createInitialState and preserves it through moving', () => {
    const humanFirst = createInitialState();
    expect(humanFirst.currentPlayer).toBe('human');
    expect(humanFirst.startingPlayer).toBe('human');

    let state = createInitialState('machine');
    expect(state.currentPlayer).toBe('machine');
    expect(state.startingPlayer).toBe('machine');
    expect(state.phase).toBe('placing');
    expect(state.unplaced).toEqual({ human: 9, machine: 9 });

    // Place 18 pieces without forming any mills (alternating machine, human)
    const machineNodes = [0, 2, 4, 6, 9, 11, 13, 15, 16];
    const humanNodes = [1, 3, 5, 7, 8, 10, 12, 14, 18];
    for (let i = 0; i < 9; i += 1) {
      const mNode = machineNodes[i];
      const hNode = humanNodes[i];
      if (mNode === undefined || hNode === undefined) {
        throw new Error('Unexpected missing test node');
      }
      expect(state.currentPlayer).toBe('machine');
      state = applyMove(state, { type: 'place', to: mNode });
      expect(state.pendingCapture).toBe(false);
      expect(state.startingPlayer).toBe('machine');

      expect(state.currentPlayer).toBe('human');
      state = applyMove(state, { type: 'place', to: hNode });
      expect(state.pendingCapture).toBe(false);
      expect(state.startingPlayer).toBe('machine');
    }

    expect(state.phase).toBe('moving');
    expect(state.currentPlayer).toBe('machine');
    expect(state.startingPlayer).toBe('machine');
    expect(state.unplaced).toEqual({ human: 0, machine: 0 });
  });

  it('returns completed mill tuples from getMillsAtNode for single, double, and non-mill nodes', () => {
    const singleMillBoard = makeBoard({
      0: 'human',
      1: 'human',
      2: 'human',
      8: 'machine',
    });

    expect(getMillsAtNode(singleMillBoard, 2, 'human')).toEqual([[0, 1, 2]]);
    expect(getMillsAtNode(singleMillBoard, 1, 'human')).toEqual([[0, 1, 2]]);
    // Wrong player, empty node, non-mill node, and invalid node indices
    expect(getMillsAtNode(singleMillBoard, 2, 'machine')).toEqual([]);
    expect(getMillsAtNode(singleMillBoard, 3, 'human')).toEqual([]);
    expect(getMillsAtNode(singleMillBoard, 8, 'machine')).toEqual([]);
    expect(getMillsAtNode(singleMillBoard, -1, 'human')).toEqual([]);
    expect(getMillsAtNode(singleMillBoard, 24, 'human')).toEqual([]);

    // Double mill at corner node 2: [0, 1, 2] and [2, 3, 4]
    const doubleMillBoard = makeBoard({
      0: 'human',
      1: 'human',
      2: 'human',
      3: 'human',
      4: 'human',
    });
    expect(getMillsAtNode(doubleMillBoard, 2, 'human')).toEqual([
      [0, 1, 2],
      [2, 3, 4],
    ]);
    // Board remains unmodified
    expect(doubleMillBoard[2]).toBe('human');
  });
});
