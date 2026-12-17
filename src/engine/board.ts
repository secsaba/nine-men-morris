import type { NodeId, Point } from './types';

export const BOARD_SIZE = 24;
export const PIECES_PER_PLAYER = 9;
export const FLYING_THRESHOLD = 3;
export const MIN_PIECES_TO_CONTINUE = 3;
export const DRAW_HALF_MOVE_LIMIT = 50;

export const ALL_NODES: readonly NodeId[] = Array.from({ length: BOARD_SIZE }, (_, i) => i);

/**
 * Standard 24-node Nine Men's Morris layout:
 * - Outer ring:  0..7  (clockwise from top-left)
 * - Middle ring: 8..15 (clockwise from top-left)
 * - Inner ring:  16..23 (clockwise from top-left)
 */
export const ADJACENCY: readonly (readonly NodeId[])[] = [
  // Outer ring (0..7)
  [1, 7], // 0: a7
  [0, 2, 9], // 1: d7
  [1, 3], // 2: g7
  [2, 4, 11], // 3: g4
  [3, 5], // 4: g1
  [4, 6, 13], // 5: d1
  [5, 7], // 6: a1
  [6, 0, 15], // 7: a4
  // Middle ring (8..15)
  [9, 15], // 8: b6
  [8, 10, 1, 17], // 9: d6
  [9, 11], // 10: f6
  [10, 12, 3, 19], // 11: f4
  [11, 13], // 12: f2
  [12, 14, 5, 21], // 13: d2
  [13, 15], // 14: b2
  [14, 8, 7, 23], // 15: b4
  // Inner ring (16..23)
  [17, 23], // 16: c5
  [16, 18, 9], // 17: d5
  [17, 19], // 18: e5
  [18, 20, 11], // 19: e4
  [19, 21], // 20: e3
  [20, 22, 13], // 21: d3
  [21, 23], // 22: c3
  [22, 16, 15], // 23: c4
];

export type Mill = readonly [NodeId, NodeId, NodeId];

export const MILLS: readonly Mill[] = [
  // Outer ring
  [0, 1, 2],
  [2, 3, 4],
  [4, 5, 6],
  [6, 7, 0],
  // Middle ring
  [8, 9, 10],
  [10, 11, 12],
  [12, 13, 14],
  [14, 15, 8],
  // Inner ring
  [16, 17, 18],
  [18, 19, 20],
  [20, 21, 22],
  [22, 23, 16],
  // Connecting spokes
  [1, 9, 17],
  [3, 11, 19],
  [5, 13, 21],
  [7, 15, 23],
];

export const MILLS_BY_NODE: readonly (readonly Mill[])[] = ALL_NODES.map((node) =>
  MILLS.filter((mill) => mill[0] === node || mill[1] === node || mill[2] === node),
);

/**
 * Undirected line segments for SVG board rendering (32 edges).
 */
export const BOARD_SEGMENTS: readonly (readonly [NodeId, NodeId])[] = (() => {
  const segments: [NodeId, NodeId][] = [];
  for (const node of ALL_NODES) {
    const neighbors = ADJACENCY[node] ?? [];
    for (const neighbor of neighbors) {
      if (node < neighbor) {
        segments.push([node, neighbor]);
      }
    }
  }
  return segments;
})();

/**
 * Algebraic labels (a1..g7) for screen-reader accessibility and debugging.
 */
export const NODE_LABELS: readonly string[] = [
  'a7',
  'd7',
  'g7',
  'g4',
  'g1',
  'd1',
  'a1',
  'a4',
  'b6',
  'd6',
  'f6',
  'f4',
  'f2',
  'd2',
  'b2',
  'b4',
  'c5',
  'd5',
  'e5',
  'e4',
  'e3',
  'd3',
  'c3',
  'c4',
];

const GRID_STEP = 80;
const GRID_OFFSET = 60;

/**
 * Algebraic file labels left-to-right (columns 0..6) and rank labels top-to-bottom (rows 0..6).
 */
export const FILE_LABELS: readonly string[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
export const RANK_LABELS: readonly string[] = ['7', '6', '5', '4', '3', '2', '1'];

/**
 * SVG axis coordinates for columns 0..6 and rows 0..6 within the 600x600 viewBox.
 */
export const GRID_AXIS_COORDS: readonly number[] = FILE_LABELS.map(
  (_, index) => GRID_OFFSET + index * GRID_STEP,
);

const GRID_POSITIONS: readonly (readonly [number, number])[] = [
  // Outer ring (0..7)
  [0, 0],
  [3, 0],
  [6, 0],
  [6, 3],
  [6, 6],
  [3, 6],
  [0, 6],
  [0, 3],
  // Middle ring (8..15)
  [1, 1],
  [3, 1],
  [5, 1],
  [5, 3],
  [5, 5],
  [3, 5],
  [1, 5],
  [1, 3],
  // Inner ring (16..23)
  [2, 2],
  [3, 2],
  [4, 2],
  [4, 3],
  [4, 4],
  [3, 4],
  [2, 4],
  [2, 3],
];

/**
 * Normalized SVG coordinates within a 600x600 viewBox (60..540).
 */
export const NODE_COORDS: readonly Point[] = GRID_POSITIONS.map(([col, row]) => ({
  x: GRID_OFFSET + col * GRID_STEP,
  y: GRID_OFFSET + row * GRID_STEP,
}));
