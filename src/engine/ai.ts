import { ADJACENCY, ALL_NODES, MILLS, MILLS_BY_NODE, type Mill } from './board';
import { applyMove, countPiecesOnBoard, getAllLegalMoves, getOpponent, isInMill } from './rules';
import type { Cell, Difficulty, GameState, Move, NodeId, Player } from './types';

const WIN_SCORE = 100_000;

interface SearchContext {
  readonly perspective: Player;
  readonly deadline: number;
  aborted: boolean;
}

const NODE_WEIGHT: readonly number[] = ALL_NODES.map((node) => {
  const degree = ADJACENCY[node]?.length ?? 2;
  if (degree === 4) return 6;
  if (degree === 3) return 3;
  return 1;
});

function analyzeMillLine(
  board: readonly Cell[],
  [a, b, c]: Mill,
  player: Player,
): { readonly own: number; readonly empty: number } {
  const ca = board[a];
  const cb = board[b];
  const cc = board[c];
  const own = (ca === player ? 1 : 0) + (cb === player ? 1 : 0) + (cc === player ? 1 : 0);
  const empty = (ca === null ? 1 : 0) + (cb === null ? 1 : 0) + (cc === null ? 1 : 0);
  return { own, empty };
}

function countMillsAndThreats(
  board: readonly Cell[],
  player: Player,
): { readonly mills: number; readonly twoInRow: number } {
  let mills = 0;
  let twoInRow = 0;

  for (const mill of MILLS) {
    const { own, empty } = analyzeMillLine(board, mill, player);
    if (own === 3) {
      mills += 1;
    } else if (own === 2 && empty === 1) {
      twoInRow += 1;
    }
  }

  return { mills, twoInRow };
}

function countMobility(
  board: readonly Cell[],
  player: Player,
): { readonly liberties: number; readonly blocked: number } {
  let liberties = 0;
  let blocked = 0;
  for (const node of ALL_NODES) {
    if (board[node] === player) {
      let freeNeighbors = 0;
      for (const neighbor of ADJACENCY[node] ?? []) {
        if (board[neighbor] === null) {
          freeNeighbors += 1;
        }
      }
      liberties += freeNeighbors;
      if (freeNeighbors === 0) {
        blocked += 1;
      }
    }
  }
  return { liberties, blocked };
}

export function evaluateState(state: GameState, perspective: Player): number {
  const opponent = getOpponent(perspective);

  if (state.result !== null) {
    if (state.result.kind === 'draw') {
      return 0;
    }
    return state.result.winner === perspective ? WIN_SCORE : -WIN_SCORE;
  }

  const ownPieces = countPiecesOnBoard(state.board, perspective) + state.unplaced[perspective];
  const oppPieces = countPiecesOnBoard(state.board, opponent) + state.unplaced[opponent];

  const ownLines = countMillsAndThreats(state.board, perspective);
  const oppLines = countMillsAndThreats(state.board, opponent);

  const ownMob = countMobility(state.board, perspective);
  const oppMob = countMobility(state.board, opponent);

  let positional = 0;
  if (state.phase === 'placing') {
    for (const node of ALL_NODES) {
      const weight = NODE_WEIGHT[node] ?? 1;
      if (state.board[node] === perspective) {
        positional += weight;
      } else if (state.board[node] === opponent) {
        positional -= weight;
      }
    }
  }

  const pendingCaptureBonus = state.pendingCapture
    ? state.currentPlayer === perspective
      ? 70
      : -70
    : 0;

  return (
    (ownPieces - oppPieces) * 100 +
    (ownLines.mills - oppLines.mills) * 45 +
    (ownLines.twoInRow - oppLines.twoInRow) * 18 +
    (ownMob.liberties - oppMob.liberties) * 5 +
    (oppMob.blocked - ownMob.blocked) * 12 +
    positional +
    pendingCaptureBonus
  );
}

function wouldFormMill(
  board: readonly Cell[],
  node: NodeId,
  player: Player,
  clear?: NodeId,
): boolean {
  const copy = [...board];
  if (clear !== undefined) {
    copy[clear] = null;
  }
  copy[node] = player;
  return isInMill(copy, node, player);
}

function isPartOfTwoInRow(board: readonly Cell[], node: NodeId, player: Player): boolean {
  const mills = MILLS_BY_NODE[node] ?? [];
  return mills.some((mill) => {
    const { own, empty } = analyzeMillLine(board, mill, player);
    return own === 2 && empty === 1;
  });
}

function scoreMoveForOrdering(state: GameState, move: Move): number {
  const player = state.currentPlayer;
  const opponent = getOpponent(player);

  if (move.type === 'capture') {
    let score = 500 + (NODE_WEIGHT[move.target] ?? 1) * 5;
    if (isPartOfTwoInRow(state.board, move.target, opponent)) {
      score += 40;
    }
    return score;
  }

  const to = move.to;
  const from = move.type === 'move' ? move.from : undefined;
  let score = (NODE_WEIGHT[to] ?? 1) * 4;

  if (wouldFormMill(state.board, to, player, from)) {
    score += 300;
  }
  if (wouldFormMill(state.board, to, opponent)) {
    score += 120;
  }
  return score;
}

function orderMoves(state: GameState, moves: readonly Move[]): Move[] {
  return moves
    .map((move) => ({ move, score: scoreMoveForOrdering(state, move) }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.move);
}

function alphaBeta(
  state: GameState,
  depth: number,
  alpha: number,
  beta: number,
  ctx: SearchContext,
): number {
  if (performance.now() >= ctx.deadline) {
    ctx.aborted = true;
    return evaluateState(state, ctx.perspective);
  }

  if (state.phase === 'gameOver') {
    const terminal = evaluateState(state, ctx.perspective);
    // Prefer faster wins and slower losses
    if (terminal > 0) return terminal + depth;
    if (terminal < 0) return terminal - depth;
    return 0;
  }

  if (depth <= 0) {
    return evaluateState(state, ctx.perspective);
  }

  const legalMoves = getAllLegalMoves(state);
  if (legalMoves.length === 0) {
    return evaluateState(state, ctx.perspective);
  }

  const ordered = orderMoves(state, legalMoves);
  const maximizing = state.currentPlayer === ctx.perspective;

  if (maximizing) {
    let best = -Infinity;
    let localAlpha = alpha;
    for (const move of ordered) {
      const next = applyMove(state, move);
      const nextDepth = next.pendingCapture ? depth : depth - 1;
      const value = alphaBeta(next, nextDepth, localAlpha, beta, ctx);
      if (ctx.aborted) return best === -Infinity ? value : best;
      if (value > best) best = value;
      if (best > localAlpha) localAlpha = best;
      if (localAlpha >= beta) break;
    }
    return best;
  }

  let best = Infinity;
  let localBeta = beta;
  for (const move of ordered) {
    const next = applyMove(state, move);
    const nextDepth = next.pendingCapture ? depth : depth - 1;
    const value = alphaBeta(next, nextDepth, alpha, localBeta, ctx);
    if (ctx.aborted) return best === Infinity ? value : best;
    if (value < best) best = value;
    if (best < localBeta) localBeta = best;
    if (alpha >= localBeta) break;
  }
  return best;
}

function searchBestMove(
  state: GameState,
  moves: readonly Move[],
  maxDepth: number,
  timeBudgetMs: number,
  rng: () => number,
): Move {
  const ordered = orderMoves(state, moves);
  let bestMove = ordered[0]!;
  const deadline = performance.now() + timeBudgetMs;

  for (let depth = 1; depth <= maxDepth; depth++) {
    const ctx: SearchContext = {
      perspective: state.currentPlayer,
      deadline,
      aborted: false,
    };

    let depthBestScore = -Infinity;
    let depthBestMoves: Move[] = [];

    for (const move of ordered) {
      const next = applyMove(state, move);
      const nextDepth = next.pendingCapture ? depth : depth - 1;
      const score = alphaBeta(next, nextDepth, -Infinity, Infinity, ctx);
      if (ctx.aborted) {
        break;
      }
      if (score > depthBestScore) {
        depthBestScore = score;
        depthBestMoves = [move];
      } else if (score === depthBestScore) {
        depthBestMoves.push(move);
      }
    }

    if (!ctx.aborted && depthBestMoves.length > 0) {
      const pickIndex = Math.floor(rng() * depthBestMoves.length);
      bestMove = depthBestMoves[pickIndex] ?? depthBestMoves[0]!;
      // Stop early if a forced win is found
      if (depthBestScore >= WIN_SCORE - 100) {
        break;
      }
    }

    if (performance.now() >= deadline) {
      break;
    }
  }

  return bestMove;
}

export function chooseAiMove(
  state: GameState,
  difficulty: Difficulty,
  rng: () => number = Math.random,
): Move | null {
  if (state.phase === 'gameOver') {
    return null;
  }

  const legalMoves = getAllLegalMoves(state);
  if (legalMoves.length === 0) {
    return null;
  }
  if (legalMoves.length === 1) {
    return legalMoves[0]!;
  }

  if (difficulty === 'easy') {
    const ordered = orderMoves(state, legalMoves);
    const poolSize = Math.min(ordered.length, 4);
    // 65% pick from top candidates, 35% pick any legal move for beatable variety
    if (rng() < 0.65) {
      const idx = Math.floor(rng() * poolSize);
      return ordered[idx] ?? ordered[0]!;
    }
    const idx = Math.floor(rng() * ordered.length);
    return ordered[idx] ?? ordered[0]!;
  }

  if (difficulty === 'medium') {
    return searchBestMove(state, legalMoves, 3, 350, rng);
  }

  // Hard: iterative deepening up to depth 5 within 900ms budget
  return searchBestMove(state, legalMoves, 5, 900, rng);
}
