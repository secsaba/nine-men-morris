import {
  ADJACENCY,
  ALL_NODES,
  BOARD_SIZE,
  DRAW_HALF_MOVE_LIMIT,
  FLYING_THRESHOLD,
  MILLS_BY_NODE,
  MIN_PIECES_TO_CONTINUE,
  PIECES_PER_PLAYER,
  type Mill,
} from './board';
import type { Cell, GameState, LastMove, Move, NodeId, Phase, Player } from './types';

export function getOpponent(player: Player): Player {
  return player === 'human' ? 'machine' : 'human';
}

export function isValidNode(node: NodeId): boolean {
  return Number.isInteger(node) && node >= 0 && node < BOARD_SIZE;
}

export function countPiecesOnBoard(board: readonly Cell[], player: Player): number {
  let count = 0;
  for (const cell of board) {
    if (cell === player) {
      count += 1;
    }
  }
  return count;
}

export function createInitialState(startingPlayer: Player = 'human'): GameState {
  return {
    board: Array.from({ length: BOARD_SIZE }, () => null),
    currentPlayer: startingPlayer,
    startingPlayer,
    phase: 'placing',
    pendingCapture: false,
    unplaced: { human: PIECES_PER_PLAYER, machine: PIECES_PER_PLAYER },
    captured: { human: 0, machine: 0 },
    halfMovesSinceCapture: 0,
    positionCounts: {},
    lastMove: null,
    result: null,
  };
}

export function getMillsAtNode(
  board: readonly Cell[],
  node: NodeId,
  player: Player,
): readonly Mill[] {
  if (!isValidNode(node) || board[node] !== player) {
    return [];
  }
  const mills = MILLS_BY_NODE[node] ?? [];
  return mills.filter(
    ([a, b, c]) => board[a] === player && board[b] === player && board[c] === player,
  );
}

export function isInMill(board: readonly Cell[], node: NodeId, player: Player): boolean {
  return getMillsAtNode(board, node, player).length > 0;
}

export function canPlayerFly(state: GameState, player: Player): boolean {
  return (
    state.phase === 'moving' &&
    state.unplaced[player] === 0 &&
    countPiecesOnBoard(state.board, player) === FLYING_THRESHOLD
  );
}

export function getCapturableNodes(state: GameState): readonly NodeId[] {
  if (!state.pendingCapture || state.phase === 'gameOver') {
    return [];
  }
  const opponent = getOpponent(state.currentPlayer);
  const opponentNodes = ALL_NODES.filter((node) => state.board[node] === opponent);
  const nonMillNodes = opponentNodes.filter((node) => !isInMill(state.board, node, opponent));
  return nonMillNodes.length > 0 ? nonMillNodes : opponentNodes;
}

export function getLegalDestinations(state: GameState, from: NodeId): readonly NodeId[] {
  if (state.phase !== 'moving' || state.pendingCapture) {
    return [];
  }
  if (!isValidNode(from) || state.board[from] !== state.currentPlayer) {
    return [];
  }
  const candidates = canPlayerFly(state, state.currentPlayer) ? ALL_NODES : (ADJACENCY[from] ?? []);
  return candidates.filter((node) => state.board[node] === null);
}

export function getAllLegalMoves(state: GameState): readonly Move[] {
  if (state.phase === 'gameOver') {
    return [];
  }
  if (state.pendingCapture) {
    return getCapturableNodes(state).map((target) => ({ type: 'capture', target }));
  }
  if (state.phase === 'placing') {
    return ALL_NODES.filter((node) => state.board[node] === null).map((to) => ({
      type: 'place',
      to,
    }));
  }

  const moves: Move[] = [];
  for (const from of ALL_NODES) {
    if (state.board[from] === state.currentPlayer) {
      for (const to of getLegalDestinations(state, from)) {
        moves.push({ type: 'move', from, to });
      }
    }
  }
  return moves;
}

function positionKey(board: readonly Cell[], currentPlayer: Player): string {
  const encoded = board.map((cell) => (cell === 'human' ? 'H' : cell === 'machine' ? 'M' : '.'));
  return `${encoded.join('')}|${currentPlayer}`;
}

function hasAnyMoveInMovingPhase(board: readonly Cell[], player: Player): boolean {
  const pieceCount = countPiecesOnBoard(board, player);
  if (pieceCount < MIN_PIECES_TO_CONTINUE) {
    return false;
  }
  if (pieceCount === FLYING_THRESHOLD) {
    return board.some((cell) => cell === null);
  }
  for (const node of ALL_NODES) {
    if (board[node] === player) {
      const neighbors = ADJACENCY[node] ?? [];
      if (neighbors.some((n) => board[n] === null)) {
        return true;
      }
    }
  }
  return false;
}

function nextPhaseAfterTurn(unplaced: Readonly<Record<Player, number>>): Phase {
  return unplaced.human === 0 && unplaced.machine === 0 ? 'moving' : 'placing';
}

function finalizeTurn(
  base: GameState,
  nextPlayer: Player,
  nextPhase: Phase,
  wasCapture: boolean,
): GameState {
  if (nextPhase !== 'moving') {
    return {
      ...base,
      currentPlayer: nextPlayer,
      phase: nextPhase,
      pendingCapture: false,
    };
  }

  const mover = getOpponent(nextPlayer);
  const opponentPieceCount = countPiecesOnBoard(base.board, nextPlayer);
  if (opponentPieceCount < MIN_PIECES_TO_CONTINUE) {
    return {
      ...base,
      currentPlayer: nextPlayer,
      phase: 'gameOver',
      pendingCapture: false,
      result: { kind: 'win', winner: mover, reason: 'insufficient-pieces' },
    };
  }

  if (!hasAnyMoveInMovingPhase(base.board, nextPlayer)) {
    return {
      ...base,
      currentPlayer: nextPlayer,
      phase: 'gameOver',
      pendingCapture: false,
      result: { kind: 'win', winner: mover, reason: 'no-legal-moves' },
    };
  }

  const key = positionKey(base.board, nextPlayer);
  const prevCounts = wasCapture ? {} : base.positionCounts;
  const nextCount = (prevCounts[key] ?? 0) + 1;
  const nextPositionCounts: Record<string, number> = { ...prevCounts, [key]: nextCount };

  if (nextCount >= 3) {
    return {
      ...base,
      currentPlayer: nextPlayer,
      phase: 'gameOver',
      pendingCapture: false,
      positionCounts: nextPositionCounts,
      result: { kind: 'draw', reason: 'threefold-repetition' },
    };
  }

  if (base.halfMovesSinceCapture >= DRAW_HALF_MOVE_LIMIT) {
    return {
      ...base,
      currentPlayer: nextPlayer,
      phase: 'gameOver',
      pendingCapture: false,
      positionCounts: nextPositionCounts,
      result: { kind: 'draw', reason: 'fifty-move-rule' },
    };
  }

  return {
    ...base,
    currentPlayer: nextPlayer,
    phase: 'moving',
    pendingCapture: false,
    positionCounts: nextPositionCounts,
  };
}

function applyCaptureMove(state: GameState, target: NodeId): GameState {
  if (!state.pendingCapture) {
    throw new Error('No capture is currently pending');
  }
  const capturable = getCapturableNodes(state);
  if (!capturable.includes(target)) {
    throw new Error(`Node ${target} cannot be captured`);
  }

  const nextBoard = [...state.board];
  nextBoard[target] = null;

  const nextCaptured: Record<Player, number> = {
    ...state.captured,
    [state.currentPlayer]: state.captured[state.currentPlayer] + 1,
  };
  const nextPlayer = getOpponent(state.currentPlayer);
  const nextPhase = nextPhaseAfterTurn(state.unplaced);
  const nextLastMove: LastMove | null = state.lastMove
    ? { ...state.lastMove, captured: target }
    : null;

  return finalizeTurn(
    {
      ...state,
      board: nextBoard,
      captured: nextCaptured,
      halfMovesSinceCapture: 0,
      lastMove: nextLastMove,
    },
    nextPlayer,
    nextPhase,
    true,
  );
}

function applyPlaceMove(state: GameState, to: NodeId): GameState {
  if (state.phase !== 'placing') {
    throw new Error('Cannot place a piece outside the placing phase');
  }
  if (!isValidNode(to)) {
    throw new Error(`Invalid node index: ${to}`);
  }
  if (state.board[to] !== null) {
    throw new Error(`Node ${to} is already occupied`);
  }
  if (state.unplaced[state.currentPlayer] <= 0) {
    throw new Error(`Player ${state.currentPlayer} has no unplaced pieces remaining`);
  }

  const nextBoard = [...state.board];
  nextBoard[to] = state.currentPlayer;

  const nextUnplaced: Record<Player, number> = {
    ...state.unplaced,
    [state.currentPlayer]: state.unplaced[state.currentPlayer] - 1,
  };

  const formedMill = isInMill(nextBoard, to, state.currentPlayer);
  const opponentHasPieces = countPiecesOnBoard(nextBoard, getOpponent(state.currentPlayer)) > 0;
  const lastMove: LastMove = {
    player: state.currentPlayer,
    action: 'place',
    from: null,
    to,
    captured: null,
  };

  if (formedMill && opponentHasPieces) {
    return {
      ...state,
      board: nextBoard,
      pendingCapture: true,
      unplaced: nextUnplaced,
      lastMove,
    };
  }

  return finalizeTurn(
    {
      ...state,
      board: nextBoard,
      unplaced: nextUnplaced,
      lastMove,
    },
    getOpponent(state.currentPlayer),
    nextPhaseAfterTurn(nextUnplaced),
    false,
  );
}

function applySlideMove(state: GameState, from: NodeId, to: NodeId): GameState {
  if (state.phase !== 'moving') {
    throw new Error('Cannot move a piece outside the moving phase');
  }
  const legalDestinations = getLegalDestinations(state, from);
  if (!legalDestinations.includes(to)) {
    throw new Error(`Illegal move from ${from} to ${to}`);
  }

  const isFly = canPlayerFly(state, state.currentPlayer);
  const nextBoard = [...state.board];
  nextBoard[from] = null;
  nextBoard[to] = state.currentPlayer;

  const formedMill = isInMill(nextBoard, to, state.currentPlayer);
  const opponentHasPieces = countPiecesOnBoard(nextBoard, getOpponent(state.currentPlayer)) > 0;
  const lastMove: LastMove = {
    player: state.currentPlayer,
    action: isFly ? 'fly' : 'move',
    from,
    to,
    captured: null,
  };

  if (formedMill && opponentHasPieces) {
    return {
      ...state,
      board: nextBoard,
      pendingCapture: true,
      lastMove,
    };
  }

  return finalizeTurn(
    {
      ...state,
      board: nextBoard,
      halfMovesSinceCapture: state.halfMovesSinceCapture + 1,
      lastMove,
    },
    getOpponent(state.currentPlayer),
    'moving',
    false,
  );
}

export function applyMove(state: GameState, move: Move): GameState {
  if (state.phase === 'gameOver') {
    throw new Error('Cannot apply move: game is already over');
  }
  if (move.type === 'capture') {
    return applyCaptureMove(state, move.target);
  }
  if (state.pendingCapture) {
    throw new Error('Must complete pending capture before placing or moving');
  }
  if (move.type === 'place') {
    return applyPlaceMove(state, move.to);
  }
  return applySlideMove(state, move.from, move.to);
}
