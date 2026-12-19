import { describe, expect, it } from 'vitest';
import {
  formatMoveNotation,
  formatSingleMoveNotation,
  formatTranscript,
} from '../src/engine/notation';
import type { HistoryEntry } from '../src/engine/types';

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

describe('formatSingleMoveNotation', () => {
  it('formats place, move, and capture moves cleanly', () => {
    expect(formatSingleMoveNotation({ type: 'place', to: 1 })).toBe('d7');
    expect(formatSingleMoveNotation({ type: 'move', from: 1, to: 9 })).toBe('d7–d6');
    expect(formatSingleMoveNotation({ type: 'capture', target: 3 })).toBe('×g4');
    expect(formatSingleMoveNotation({ type: 'capture', target: 99 })).toBe('×99');
  });
});

function makeEntry(ply: number, player: HistoryEntry['player'], notation: string): HistoryEntry {
  return {
    ply,
    player,
    action: 'place',
    from: null,
    to: 1,
    captured: null,
    notation,
  };
}

describe('formatTranscript', () => {
  it('returns only the 3-line header when history is empty', () => {
    expect(formatTranscript([], { startingPlayer: 'human', result: null })).toBe(
      ["Nine Men's Morris", 'Order: You / Machine', 'Result: In progress'].join('\n'),
    );
    expect(formatTranscript([], { startingPlayer: 'machine', result: null })).toBe(
      ["Nine Men's Morris", 'Order: Machine / You', 'Result: In progress'].join('\n'),
    );
  });

  it('formats complete and incomplete turn pairs separated by pipe characters', () => {
    const history: HistoryEntry[] = [
      makeEntry(1, 'human', 'd7 ×g4'),
      makeEntry(2, 'machine', 'd1'),
      makeEntry(3, 'human', 'a7–d7'),
    ];
    expect(formatTranscript(history, { startingPlayer: 'human', result: null })).toBe(
      [
        "Nine Men's Morris",
        'Order: You / Machine',
        'Result: In progress',
        '',
        '1. d7 ×g4 | d1',
        '2. a7–d7',
      ].join('\n'),
    );
  });

  it('maps every GameResult variant to a clear summary string', () => {
    const cases: ReadonlyArray<{
      readonly result: Parameters<typeof formatTranscript>[1]['result'];
      readonly expected: string;
    }> = [
      { result: null, expected: 'Result: In progress' },
      {
        result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
        expected: 'Result: You win (opponent reduced to 2 pieces)',
      },
      {
        result: { kind: 'win', winner: 'human', reason: 'no-legal-moves' },
        expected: 'Result: You win (opponent has no legal moves)',
      },
      {
        result: { kind: 'win', winner: 'machine', reason: 'insufficient-pieces' },
        expected: 'Result: Machine wins (opponent reduced to 2 pieces)',
      },
      {
        result: { kind: 'win', winner: 'machine', reason: 'no-legal-moves' },
        expected: 'Result: Machine wins (opponent has no legal moves)',
      },
      {
        result: { kind: 'draw', reason: 'threefold-repetition' },
        expected: 'Result: Draw (threefold position repetition)',
      },
      {
        result: { kind: 'draw', reason: 'fifty-move-rule' },
        expected: 'Result: Draw (50 moves without a capture)',
      },
    ];

    for (const testCase of cases) {
      const lines = formatTranscript([], {
        startingPlayer: 'human',
        result: testCase.result,
      }).split('\n');
      expect(lines[2]).toBe(testCase.expected);
    }
  });
});
