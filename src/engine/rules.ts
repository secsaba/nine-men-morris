import { ALL_NODES, BOARD_SIZE, MILLS_BY_NODE, PIECES_PER_PLAYER } from './board';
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

export function createInitialState(): GameState {
  return {
    board: Array.from({ length: BOARD_SIZE }, () => null),
    currentPlayer: 'human',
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

export function isInMill(board: readonly Cell[], node: NodeId, player: Player): boolean {
  if (!isValidNode(node) || board[node] !== player) {
    return false;
  }
  const mills = MILLS_BY_NODE[node] ?? [];
  return mills.some(
    ([a, b, c]) => board[a] === player && board[b] === player && board[c] === player,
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

function nextPhaseAfterTurn(unplaced: Readonly<Record<Player, number>>): Phase {
  return unplaced.human === 0 && unplaced.machine === 0 ? 'moving' : 'placing';
}

export function applyMove(state: GameState, move: Move): GameState {
  if (state.phase === 'gameOver') {
    throw new Error('Cannot apply move: game is already over');
  }

  if (move.type === 'capture') {
    if (!state.pendingCapture) {
      throw new Error('No capture is currently pending');
    }
    const capturable = getCapturableNodes(state);
    if (!capturable.includes(move.target)) {
      throw new Error(`Node ${move.target} cannot be captured`);
    }

    const nextBoard = [...state.board];
    nextBoard[move.target] = null;

    const nextCaptured: Record<Player, number> = {
      ...state.captured,
      [state.currentPlayer]: state.captured[state.currentPlayer] + 1,
    };
    const nextPlayer = getOpponent(state.currentPlayer);
    const nextPhase = nextPhaseAfterTurn(state.unplaced);
    const nextLastMove: LastMove | null = state.lastMove
      ? { ...state.lastMove, captured: move.target }
      : null;

    return {
      ...state,
      board: nextBoard,
      currentPlayer: nextPlayer,
      phase: nextPhase,
      pendingCapture: false,
      captured: nextCaptured,
      halfMovesSinceCapture: 0,
      lastMove: nextLastMove,
    };
  }

  if (state.pendingCapture) {
    throw new Error('Must complete pending capture before placing or moving');
  }

  if (move.type === 'place') {
    if (state.phase !== 'placing') {
      throw new Error('Cannot place a piece outside the placing phase');
    }
    if (!isValidNode(move.to)) {
      throw new Error(`Invalid node index: ${move.to}`);
    }
    if (state.board[move.to] !== null) {
      throw new Error(`Node ${move.to} is already occupied`);
    }
    if (state.unplaced[state.currentPlayer] <= 0) {
      throw new Error(`Player ${state.currentPlayer} has no unplaced pieces remaining`);
    }

    const nextBoard = [...state.board];
    nextBoard[move.to] = state.currentPlayer;

    const nextUnplaced: Record<Player, number> = {
      ...state.unplaced,
      [state.currentPlayer]: state.unplaced[state.currentPlayer] - 1,
    };

    const formedMill = isInMill(nextBoard, move.to, state.currentPlayer);
    const opponentHasPieces = countPiecesOnBoard(nextBoard, getOpponent(state.currentPlayer)) > 0;
    const pendingCapture = formedMill && opponentHasPieces;

    const lastMove: LastMove = {
      player: state.currentPlayer,
      action: 'place',
      from: null,
      to: move.to,
      captured: null,
    };

    if (pendingCapture) {
      return {
        ...state,
        board: nextBoard,
        pendingCapture: true,
        unplaced: nextUnplaced,
        lastMove,
      };
    }

    return {
      ...state,
      board: nextBoard,
      currentPlayer: getOpponent(state.currentPlayer),
      phase: nextPhaseAfterTurn(nextUnplaced),
      pendingCapture: false,
      unplaced: nextUnplaced,
      lastMove,
    };
  }

  throw new Error('Movement moves are not yet implemented');
}
