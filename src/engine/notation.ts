import { NODE_LABELS } from './board';
import type { LastMove, Move, NodeId } from './types';

function labelFor(node: NodeId): string {
  return NODE_LABELS[node] ?? String(node);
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
