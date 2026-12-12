import { describe, expect, it } from 'vitest';
import {
  ADJACENCY,
  ALL_NODES,
  BOARD_SEGMENTS,
  MILLS,
  MILLS_BY_NODE,
  NODE_COORDS,
  NODE_LABELS,
} from '../src/engine/board';

describe('Nine Men’s Morris board topology', () => {
  it('defines exactly 24 nodes indexed 0 through 23', () => {
    expect(ALL_NODES).toHaveLength(24);
    expect(ALL_NODES[0]).toBe(0);
    expect(ALL_NODES[23]).toBe(23);
    expect(NODE_COORDS).toHaveLength(24);
    expect(NODE_LABELS).toHaveLength(24);
  });

  it('has symmetric adjacency lists with valid node degrees', () => {
    let totalDegree = 0;
    for (const node of ALL_NODES) {
      const neighbors = ADJACENCY[node];
      expect(neighbors).toBeDefined();
      expect(neighbors!.length).toBeGreaterThanOrEqual(2);
      expect(neighbors!.length).toBeLessThanOrEqual(4);
      totalDegree += neighbors!.length;

      for (const neighbor of neighbors!) {
        expect(ADJACENCY[neighbor]).toContain(node);
      }
    }
    // 12 corners (deg 2) + 8 outer/inner midpoints (deg 3) + 4 middle midpoints (deg 4) = 64
    expect(totalDegree).toBe(64);
  });

  it('defines 16 unique mills of length 3 where every node belongs to exactly 2 mills', () => {
    expect(MILLS).toHaveLength(16);

    const uniqueKeys = new Set<string>();
    for (const mill of MILLS) {
      expect(mill).toHaveLength(3);
      const sorted = [...mill].sort((a, b) => a - b);
      uniqueKeys.add(sorted.join('-'));
      // Each consecutive pair in a mill must be adjacent
      expect(ADJACENCY[mill[0]]).toContain(mill[1]);
      expect(ADJACENCY[mill[1]]).toContain(mill[2]);
    }
    expect(uniqueKeys.size).toBe(16);

    for (const node of ALL_NODES) {
      const millsForNode = MILLS_BY_NODE[node];
      expect(millsForNode).toHaveLength(2);
      for (const mill of millsForNode!) {
        expect(mill).toContain(node);
      }
    }
  });

  it('has 32 undirected board segments matching adjacency edges', () => {
    expect(BOARD_SEGMENTS).toHaveLength(32);
    for (const [a, b] of BOARD_SEGMENTS) {
      expect(ADJACENCY[a]).toContain(b);
      expect(ADJACENCY[b]).toContain(a);
    }
  });

  it('assigns unique SVG coordinates within a 0..600 viewBox', () => {
    const coordKeys = new Set<string>();
    for (const coord of NODE_COORDS) {
      expect(coord.x).toBeGreaterThan(0);
      expect(coord.x).toBeLessThan(600);
      expect(coord.y).toBeGreaterThan(0);
      expect(coord.y).toBeLessThan(600);
      coordKeys.add(`${coord.x},${coord.y}`);
    }
    expect(coordKeys.size).toBe(24);
  });
});
