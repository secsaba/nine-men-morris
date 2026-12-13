// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../src/engine/rules';
import type { GameState } from '../src/engine/types';
import { renderApp, type RendererCallbacks, type ViewState } from '../src/ui/renderer';

function makeView(overrides: Partial<ViewState> = {}): ViewState {
  return {
    game: createInitialState(),
    difficulty: 'medium',
    selectedNode: null,
    legalDestinations: [],
    capturableNodes: [],
    isMachineThinking: false,
    ...overrides,
  };
}

function makeCallbacks(overrides: Partial<RendererCallbacks> = {}): RendererCallbacks {
  return {
    onNodeSelect: vi.fn(),
    onDifficultyChange: vi.fn(),
    onNewGame: vi.fn(),
    ...overrides,
  };
}

describe('renderer (DOM)', () => {
  let root: HTMLElement;

  beforeEach(() => {
    document.body.innerHTML = '<main id="app"></main>';
    const el = document.getElementById('app');
    if (!el) {
      throw new Error('Missing #app root');
    }
    root = el;
  });

  it('renders 24 accessible SVG nodes, player trays, and difficulty controls', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView(), callbacks);

    const nodes = root.querySelectorAll('[data-node]');
    expect(nodes).toHaveLength(24);
    for (const node of nodes) {
      expect(node.getAttribute('role')).toBe('button');
      expect(node.getAttribute('aria-label')).toBeTruthy();
      expect(node.getAttribute('tabindex')).toBe('0');
    }

    const humanPanel = root.querySelector('.player-panel--human');
    const machinePanel = root.querySelector('.player-panel--machine');
    expect(humanPanel?.textContent).toContain('To Place');
    expect(humanPanel?.textContent).toContain('9');
    expect(machinePanel?.textContent).toContain('To Place');
    expect(machinePanel?.textContent).toContain('9');

    const diffButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('.diff-btn'));
    expect(diffButtons).toHaveLength(3);
    expect(diffButtons.find((b) => b.textContent === 'Medium')?.getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(diffButtons.find((b) => b.textContent === 'Hard')?.getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('updates persistent aria-live status banner across game phases and results', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView(), callbacks);

    const statusBar = root.querySelector('.status-banner');
    expect(statusBar?.getAttribute('aria-live')).toBe('polite');
    expect(root.querySelector('.status-main')?.textContent).toBe('Your turn — place a piece');

    // Machine thinking
    renderApp(
      root,
      makeView({
        game: { ...createInitialState(), currentPlayer: 'machine' },
        isMachineThinking: true,
      }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe('Machine is thinking…');

    // Pending capture
    renderApp(
      root,
      makeView({
        game: { ...createInitialState(), pendingCapture: true },
        capturableNodes: [1],
      }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe(
      'Mill formed! Remove a Machine piece',
    );

    // Moving & Flying
    const flyingBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    flyingBoard[0] = 'human';
    flyingBoard[1] = 'human';
    flyingBoard[2] = 'human';
    flyingBoard[3] = 'machine';
    flyingBoard[4] = 'machine';
    flyingBoard[5] = 'machine';
    flyingBoard[6] = 'machine';
    const flyingGame: GameState = {
      ...createInitialState(),
      board: flyingBoard,
      phase: 'moving',
      unplaced: { human: 0, machine: 0 },
    };
    renderApp(root, makeView({ game: flyingGame }), callbacks);
    expect(root.querySelector('.status-main')?.textContent).toBe(
      'Your turn — select a piece to fly',
    );

    // Win
    renderApp(
      root,
      makeView({
        game: {
          ...flyingGame,
          phase: 'gameOver',
          result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
        },
      }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe('Game Over — You win!');

    // Draw
    renderApp(
      root,
      makeView({
        game: {
          ...flyingGame,
          phase: 'gameOver',
          result: { kind: 'draw', reason: 'fifty-move-rule' },
        },
      }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe('Game Over — Draw');
  });

  it('activates interactive nodes on Enter/Space and ignores non-interactive nodes', () => {
    const onNodeSelect = vi.fn();
    const callbacks = makeCallbacks({ onNodeSelect });
    const board = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    board[0] = 'human';
    const game: GameState = { ...createInitialState(), board };

    renderApp(root, makeView({ game }), callbacks);

    const emptyNode = root.querySelector<SVGElement>('[data-node="1"]');
    const occupiedNode = root.querySelector<SVGElement>('[data-node="0"]');
    expect(emptyNode?.getAttribute('tabindex')).toBe('0');
    expect(occupiedNode?.getAttribute('tabindex')).toBe('-1');

    emptyNode?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    emptyNode?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
    occupiedNode?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onNodeSelect).toHaveBeenCalledTimes(2);
    expect(onNodeSelect).toHaveBeenNthCalledWith(1, 1);
    expect(onNodeSelect).toHaveBeenNthCalledWith(2, 1);
  });

  it('restores keyboard focus to the board after a Machine thinking transition', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView(), callbacks);

    const node5 = root.querySelector<SVGElement>('[data-node="5"]');
    node5?.focus();
    expect(document.activeElement).toBe(node5);

    // Machine starts thinking (board re-renders with all nodes non-interactive)
    renderApp(
      root,
      makeView({
        game: { ...createInitialState(), currentPlayer: 'machine' },
        isMachineThinking: true,
      }),
      callbacks,
    );

    // Machine finishes; node 5 is now occupied, so focus falls back to first interactive node
    const boardAfter = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    boardAfter[5] = 'machine';
    renderApp(
      root,
      makeView({
        game: { ...createInitialState(), board: boardAfter, currentPlayer: 'human' },
        isMachineThinking: false,
      }),
      callbacks,
    );

    const active = document.activeElement;
    expect(active?.getAttribute('data-node')).toBe('0');
    expect(active?.getAttribute('tabindex')).toBe('0');
  });
});
