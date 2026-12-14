// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInitialState } from '../src/engine/rules';
import type { GameState } from '../src/engine/types';
import { bootstrap } from '../src/main';
import { THEME_STORAGE_KEY } from '../src/ui/theme';
import { renderApp, type RendererCallbacks, type ViewState } from '../src/ui/renderer';

function makeView(overrides: Partial<ViewState> = {}): ViewState {
  return {
    game: createInitialState(),
    difficulty: 'medium',
    firstPlayer: 'human',
    theme: 'warm-stone',
    selectedNode: null,
    legalDestinations: [],
    capturableNodes: [],
    isMachineThinking: false,
    canUndo: false,
    history: [],
    ...overrides,
  };
}

function makeCallbacks(overrides: Partial<RendererCallbacks> = {}): RendererCallbacks {
  return {
    onNodeSelect: vi.fn(),
    onDifficultyChange: vi.fn(),
    onFirstPlayerChange: vi.fn(),
    onThemeChange: vi.fn(),
    onUndo: vi.fn(),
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

  afterEach(() => {
    vi.useRealTimers();
    window.localStorage.removeItem(THEME_STORAGE_KEY);
    document.documentElement.removeAttribute('data-theme');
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

  it('does not steal focus from a header control focused during a Machine turn', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView(), callbacks);

    // User plays via keyboard on board node 3
    const node3 = root.querySelector<SVGElement>('[data-node="3"]');
    node3?.focus();
    expect(document.activeElement).toBe(node3);

    // Machine starts thinking
    renderApp(
      root,
      makeView({
        game: { ...createInitialState(), currentPlayer: 'machine' },
        isMachineThinking: true,
      }),
      callbacks,
    );

    // User focuses a header control (Hard difficulty button) while Machine is thinking
    const hardBtn = root.querySelector<HTMLButtonElement>('[data-difficulty="hard"]');
    hardBtn?.focus();
    expect(document.activeElement).toBe(hardBtn);

    // Machine finishes thinking
    renderApp(
      root,
      makeView({
        game: createInitialState(),
        isMachineThinking: false,
      }),
      callbacks,
    );

    expect(document.activeElement).toBe(hardBtn);
  });

  it('clears pendingNodeFocus on gameOver so starting a New Game does not steal focus', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView(), callbacks);

    // Focus a board node before game ends
    const node2 = root.querySelector<SVGElement>('[data-node="2"]');
    node2?.focus();
    expect(document.activeElement).toBe(node2);

    // Game ends
    renderApp(
      root,
      makeView({
        game: {
          ...createInitialState(),
          phase: 'gameOver',
          result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
        },
      }),
      callbacks,
    );

    // User focuses New Game button and starts a fresh game
    const newGameBtn = root.querySelector<HTMLButtonElement>('[data-action="new-game"]');
    newGameBtn?.focus();
    expect(document.activeElement).toBe(newGameBtn);

    renderApp(root, makeView({ game: createInitialState() }), callbacks);

    expect(document.activeElement).toBe(newGameBtn);
  });

  it('renders First player toggle with aria-pressed and invokes onFirstPlayerChange', () => {
    const onFirstPlayerChange = vi.fn();
    const callbacks = makeCallbacks({ onFirstPlayerChange });
    renderApp(root, makeView({ firstPlayer: 'human' }), callbacks);

    const group = root.querySelector('[role="group"][aria-label="First player"]');
    expect(group).not.toBeNull();

    const humanBtn = root.querySelector<HTMLButtonElement>('[data-first-player="human"]');
    const machineBtn = root.querySelector<HTMLButtonElement>('[data-first-player="machine"]');
    expect(humanBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(machineBtn?.getAttribute('aria-pressed')).toBe('false');

    machineBtn?.focus();
    machineBtn?.click();
    expect(onFirstPlayerChange).toHaveBeenCalledWith('machine');

    // Re-render with updated preference: aria-pressed updates and focus stays on machineBtn
    renderApp(root, makeView({ firstPlayer: 'machine' }), callbacks);
    expect(humanBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(machineBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(document.activeElement).toBe(machineBtn);
  });

  it('renders Undo button respecting canUndo and invokes onUndo when enabled', () => {
    const onUndo = vi.fn();
    const callbacks = makeCallbacks({ onUndo });
    renderApp(root, makeView({ canUndo: false }), callbacks);

    const undoBtn = root.querySelector<HTMLButtonElement>('[data-action="undo"]');
    expect(undoBtn).not.toBeNull();
    expect(undoBtn?.disabled).toBe(true);

    renderApp(root, makeView({ canUndo: true }), callbacks);
    expect(undoBtn?.disabled).toBe(false);
    undoBtn?.click();
    expect(onUndo).toHaveBeenCalledTimes(1);
  });

  it('renders Move History panel with startingPlayer column order, move pairs, and empty state', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView({ history: [] }), callbacks);

    const historyPanel = root.querySelector('.history-panel');
    expect(historyPanel).not.toBeNull();
    expect(historyPanel?.textContent).toContain('No moves yet');

    // Render with Human starting first and 2 plies
    renderApp(
      root,
      makeView({
        game: createInitialState('human'),
        history: [
          {
            ply: 1,
            player: 'human',
            action: 'place',
            from: null,
            to: 1,
            captured: null,
            notation: 'd7',
          },
          {
            ply: 2,
            player: 'machine',
            action: 'place',
            from: null,
            to: 0,
            captured: 5,
            notation: 'a7 ×d1',
          },
        ],
      }),
      callbacks,
    );

    const headers = Array.from(root.querySelectorAll('.history-col-header')).map(
      (el) => el.textContent,
    );
    expect(headers).toEqual(['#', 'You', 'Machine']);

    const rows = root.querySelectorAll('.history-row');
    expect(rows).toHaveLength(1);
    expect(rows[0]?.textContent).toContain('1.');
    expect(rows[0]?.textContent).toContain('d7');
    expect(rows[0]?.textContent).toContain('a7 ×d1');

    // Render with Machine starting first
    renderApp(
      root,
      makeView({
        game: createInitialState('machine'),
        history: [
          {
            ply: 1,
            player: 'machine',
            action: 'place',
            from: null,
            to: 9,
            captured: null,
            notation: 'd6',
          },
        ],
      }),
      callbacks,
    );

    const machineFirstHeaders = Array.from(root.querySelectorAll('.history-col-header')).map(
      (el) => el.textContent,
    );
    expect(machineFirstHeaders).toEqual(['#', 'Machine', 'You']);
    expect(root.querySelectorAll('.history-row')).toHaveLength(1);
    expect(root.querySelector('.history-row')?.textContent).toContain('d6');

    // Re-rendering with the same history reference and startingPlayer preserves the list node
    const existingList = root.querySelector('.history-list');
    const sameHistory = [
      {
        ply: 1,
        player: 'machine' as const,
        action: 'place' as const,
        from: null,
        to: 9,
        captured: null,
        notation: 'd6',
      },
    ];
    renderApp(
      root,
      makeView({ game: createInitialState('machine'), history: sameHistory }),
      callbacks,
    );
    const listAfterFirst = root.querySelector('.history-list');
    expect(listAfterFirst).not.toBe(existingList);

    renderApp(
      root,
      makeView({
        game: createInitialState('machine'),
        difficulty: 'hard',
        history: sameHistory,
      }),
      callbacks,
    );
    expect(root.querySelector('.history-list')).toBe(listAfterFirst);
  });

  it('integrates bootstrap + GameController + renderer across play, undo, first-player switch, and new game', () => {
    vi.useFakeTimers();
    const controller = bootstrap(root);
    expect(controller).not.toBeNull();

    const undoBtn = root.querySelector<HTMLButtonElement>('[data-action="undo"]');
    expect(undoBtn?.disabled).toBe(true);
    expect(root.querySelector('.history-panel')?.textContent).toContain('No moves yet');

    // Play a Human placement at node 1 (d7) and let Machine respond
    root.querySelector<SVGElement>('[data-node="1"]')?.dispatchEvent(new MouseEvent('click'));
    vi.advanceTimersByTime(400);

    expect(undoBtn?.disabled).toBe(false);
    expect(root.querySelectorAll('.history-row')).toHaveLength(1);
    expect(root.querySelector('.history-row')?.textContent).toContain('d7');

    // Click Undo -> reverts both moves and disables Undo
    undoBtn?.click();
    expect(undoBtn?.disabled).toBe(true);
    expect(root.querySelector('.history-panel')?.textContent).toContain('No moves yet');

    // Switch First -> Machine (does not start Machine turn until New Game)
    root.querySelector<HTMLButtonElement>('[data-first-player="machine"]')?.click();
    expect(root.querySelector('.status-main')?.textContent).toBe('Your turn — place a piece');

    // Click New Game -> Machine plays opening move, history headers swap to Machine | You
    root.querySelector<HTMLButtonElement>('[data-action="new-game"]')?.click();
    vi.advanceTimersByTime(400);

    const headers = Array.from(root.querySelectorAll('.history-col-header')).map(
      (el) => el.textContent,
    );
    expect(headers).toEqual(['#', 'Machine', 'You']);
    expect(root.querySelectorAll('.history-row')).toHaveLength(1);
    expect(undoBtn?.disabled).toBe(true);

    controller?.destroy();
  });

  it('renders the labeled Theme select with all 4 themes, invokes onThemeChange, and preserves focus', () => {
    const callbacks = makeCallbacks();
    renderApp(root, makeView({ theme: 'classic-wood' }), callbacks);

    const label = root.querySelector<HTMLLabelElement>('label[for="theme-select"]');
    const select = root.querySelector<HTMLSelectElement>('[data-action="theme-select"]');
    expect(label?.textContent).toBe('Theme');
    expect(select).not.toBeNull();
    expect(select?.id).toBe('theme-select');
    expect(Array.from(select!.options).map((o) => o.value)).toEqual([
      'warm-stone',
      'dark',
      'classic-wood',
      'slate',
    ]);
    expect(Array.from(select!.options).map((o) => o.textContent)).toEqual([
      'Warm Stone',
      'Dark',
      'Classic Wood',
      'Slate',
    ]);
    expect(select?.value).toBe('classic-wood');

    // Focus board node first, then move focus to theme select and change theme
    const node0 = root.querySelector<SVGElement>('[data-node="0"]');
    node0?.focus();
    select?.focus();
    select!.value = 'dark';
    select?.dispatchEvent(new Event('change'));
    expect(callbacks.onThemeChange).toHaveBeenCalledWith('dark');

    // Re-rendering with only a theme change must not rebuild the arena SVG or steal focus
    const existingSvg = root.querySelector('.board-svg');
    const sharedGame = createInitialState();
    renderApp(root, makeView({ game: sharedGame, theme: 'classic-wood' }), callbacks);
    const svgBeforeThemeSwitch = root.querySelector('.board-svg');
    expect(svgBeforeThemeSwitch).not.toBe(existingSvg);

    renderApp(root, makeView({ game: sharedGame, theme: 'dark' }), callbacks);
    expect(select?.value).toBe('dark');
    expect(root.querySelector('.board-svg')).toBe(svgBeforeThemeSwitch);
    expect(document.activeElement).toBe(select);
  });

  it('applies resolved initial theme and persists theme changes through bootstrap()', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'slate');
    document.documentElement.removeAttribute('data-theme');

    const controller = bootstrap(root);
    expect(controller).not.toBeNull();
    expect(document.documentElement.getAttribute('data-theme')).toBe('slate');

    const select = root.querySelector<HTMLSelectElement>('[data-action="theme-select"]');
    expect(select?.value).toBe('slate');

    select!.value = 'dark';
    select?.dispatchEvent(new Event('change'));

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(controller?.getViewState().theme).toBe('dark');

    controller?.destroy();
  });
});
