import { describe, expect, it } from 'vitest';
import { formatMoveNotation } from '../src/engine/notation';

describe('formatMoveNotation', () => {
  it('formats a placement without capture', () => {
    expect(formatMoveNotation({ action: 'place', from: null, to: 1, captured: null })).toBe('d7');
    expect(formatMoveNotation({ action: 'place', from: null, to: 0, captured: null })).toBe('a7');
    expect(formatMoveNotation({ action: 'place', from: null, to: 23, captured: null })).toBe('c4');
  });

  it('formats a placement with capture', () => {
    expect(formatMoveNotation({ action: 'place', from: null, to: 1, captured: 3 })).toBe('d7 ×g4');
  });

  it('formats a slide move without and with capture', () => {
    expect(formatMoveNotation({ action: 'move', from: 1, to: 9, captured: null })).toBe('d7–d6');
    expect(formatMoveNotation({ action: 'move', from: 1, to: 9, captured: 3 })).toBe('d7–d6 ×g4');
  });

  it('formats a fly move without and with capture', () => {
    expect(formatMoveNotation({ action: 'fly', from: 0, to: 23, captured: null })).toBe('a7–c4');
    expect(formatMoveNotation({ action: 'fly', from: 0, to: 23, captured: 5 })).toBe('a7–c4 ×d1');
  });

  it('falls back to numeric node id if a node is out of NODE_LABELS range', () => {
    expect(formatMoveNotation({ action: 'place', from: null, to: 99, captured: null })).toBe('99');
  });
});
