import { NODE_LABELS } from './board';
import type { GameResult, HistoryEntry, LastMove, Move, NodeId, Player } from './types';

export interface TranscriptOptions {
  readonly startingPlayer: Player;
  readonly result: GameResult;
}

function labelFor(node: NodeId): string {
  return NODE_LABELS[node] ?? String(node);
}

function formatResultSummary(result: GameResult): string {
  if (result === null) {
    return 'In progress';
  }
  if (result.kind === 'draw') {
    return result.reason === 'threefold-repetition'
      ? 'Draw (threefold position repetition)'
      : 'Draw (50 moves without a capture)';
  }
  const winnerLabel = result.winner === 'human' ? 'You win' : 'Machine wins';
  const reason =
    result.reason === 'insufficient-pieces'
      ? 'opponent reduced to 2 pieces'
      : 'opponent has no legal moves';
  return `${winnerLabel} (${reason})`;
}

export function formatMoveNotation(
  move: Pick<LastMove, 'action' | 'from' | 'to' | 'captured'>,
): string {
  const base =
    move.action === 'place' || move.from === null
      ? labelFor(move.to)
      : `${labelFor(move.from)}–${labelFor(move.to)}`;

  if (move.captured !== null) {
    return `${base} ×${labelFor(move.captured)}`;
  }
  return base;
}

export function formatSingleMoveNotation(move: Move): string {
  if (move.type === 'place') {
    return labelFor(move.to);
  }
  if (move.type === 'capture') {
    return `×${labelFor(move.target)}`;
  }
  return `${labelFor(move.from)}–${labelFor(move.to)}`;
}

export function formatTranscript(
  history: readonly HistoryEntry[],
  options: TranscriptOptions,
): string {
  const order = options.startingPlayer === 'human' ? 'You / Machine' : 'Machine / You';
  const headerLines = [
    "Nine Men's Morris",
    `Order: ${order}`,
    `Result: ${formatResultSummary(options.result)}`,
  ];

  if (history.length === 0) {
    return headerLines.join('\n');
  }

  const moveLines: string[] = [];
  for (let i = 0; i < history.length; i += 2) {
    const first = history[i];
    const second = history[i + 1];
    if (!first) continue;
    const turn = Math.floor(i / 2) + 1;
    moveLines.push(
      second ? `${turn}. ${first.notation} | ${second.notation}` : `${turn}. ${first.notation}`,
    );
  }

  return [...headerLines, '', ...moveLines].join('\n');
}
