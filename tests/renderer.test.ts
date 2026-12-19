// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluatePosition } from '../src/engine/ai';
import { FILE_LABELS, GRID_AXIS_COORDS, NODE_COORDS, RANK_LABELS } from '../src/engine/board';
import { createInitialState } from '../src/engine/rules';
import type { GameState } from '../src/engine/types';
import { bootstrap } from '../src/main';
import { GameController } from '../src/ui/controller';
import { COORDINATES_STORAGE_KEY } from '../src/ui/coordinates';
import { SOUND_STORAGE_KEY } from '../src/ui/sound';
import { THEME_STORAGE_KEY } from '../src/ui/theme';
import { renderApp, unmountApp, type RendererCallbacks, type ViewState } from '../src/ui/renderer';

function makeView(overrides: Partial<ViewState> = {}): ViewState {
  const game = overrides.game ?? createInitialState();
  const isMachineThinking = overrides.isMachineThinking ?? false;
  const replayPly = overrides.replayPly ?? null;
  const isReplaying = overrides.isReplaying ?? replayPly !== null;
  return {
    game,
    difficulty: 'medium',
    firstPlayer: 'human',
    theme: 'warm-stone',
    isMuted: false,
    showCoordinates: true,
    selectedNode: null,
    legalDestinations: [],
    capturableNodes: [],
    isMachineThinking,
    canUndo: false,
    history: [],
    replayPly,
    isReplaying,
    liveResult: overrides.liveResult ?? game.result,
    activeHint: null,
    canRequestHint:
      !isReplaying &&
      game.phase !== 'gameOver' &&
      !isMachineThinking &&
      game.currentPlayer === 'human',
    evaluation: evaluatePosition(game),
    ...overrides,
  };
}

function makeCallbacks(overrides: Partial<RendererCallbacks> = {}): RendererCallbacks {
  return {
    onNodeSelect: vi.fn(),
    onDifficultyChange: vi.fn(),
    onFirstPlayerChange: vi.fn(),
    onThemeChange: vi.fn(),
    onToggleMute: vi.fn(),
    onToggleCoordinates: vi.fn(),
    onRequestHint: vi.fn(),
    onUndo: vi.fn(),
    onNewGame: vi.fn(),
    onSelectReplayPly: vi.fn(),
    onStepReplay: vi.fn(),
    onExitReplay: vi.fn(),
    onCopyTranscript: vi.fn().mockResolvedValue(true),
    onExportTranscript: vi.fn(),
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
    window.localStorage.removeItem(SOUND_STORAGE_KEY);
    window.localStorage.removeItem(COORDINATES_STORAGE_KEY);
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
    expect(root.querySelector('.status-hint')?.textContent).toBe(
      'Select any highlighted dark stone',
    );

    // Moving (unselected, selected, and selected with activeHint)
    const movingBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    movingBoard[0] = 'human';
    movingBoard[1] = 'human';
    movingBoard[2] = 'human';
    movingBoard[3] = 'human';
    movingBoard[4] = 'machine';
    movingBoard[5] = 'machine';
    movingBoard[6] = 'machine';
    movingBoard[7] = 'machine';
    const movingGame: GameState = {
      ...createInitialState(),
      board: movingBoard,
      phase: 'moving',
      unplaced: { human: 0, machine: 0 },
    };
    renderApp(root, makeView({ game: movingGame }), callbacks);
    expect(root.querySelector('.status-main')?.textContent).toBe(
      'Your turn — select a piece to move',
    );
    expect(root.querySelector('.status-hint')?.textContent).toBe('Slide along any board line');

    renderApp(
      root,
      makeView({ game: movingGame, selectedNode: 1, legalDestinations: [9] }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe('Your turn — pick a move');
    expect(root.querySelector('.status-hint')?.textContent).toBe(
      'Pick a marked spot, or the same stone to cancel',
    );

    renderApp(
      root,
      makeView({
        game: movingGame,
        selectedNode: 1,
        legalDestinations: [9],
        activeHint: {
          move: { type: 'move', from: 1, to: 9 },
          evaluation: { score: 100, humanPercent: 65, source: 'search' },
        },
      }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe('Your turn — pick a move');
    expect(root.querySelector('.status-hint')?.textContent).toBe('Suggested: move d7–d6');

    // Flying (unselected & selected)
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
    expect(root.querySelector('.status-hint')?.textContent).toBe(
      '3 pieces left — jump to any empty spot',
    );

    renderApp(
      root,
      makeView({ game: flyingGame, selectedNode: 0, legalDestinations: [8, 9] }),
      callbacks,
    );
    expect(root.querySelector('.status-main')?.textContent).toBe('Your turn — fly to any spot');
    expect(root.querySelector('.status-hint')?.textContent).toBe(
      'Pick a marked spot, or the same stone to cancel',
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

    // Focus a board node, enter Machine thinking (captures pendingNodeFocus),
    // then move focus to #theme-select, switch theme, and exit thinking -> focus stays on #theme-select
    const sharedGame = createInitialState();
    renderApp(root, makeView({ game: sharedGame, theme: 'classic-wood' }), callbacks);
    const node0 = root.querySelector<SVGElement>('[data-node="0"]');
    node0?.focus();
    expect(document.activeElement).toBe(node0);

    renderApp(
      root,
      makeView({ game: sharedGame, theme: 'classic-wood', isMachineThinking: true }),
      callbacks,
    );
    const svgDuringThinking = root.querySelector('.board-svg');

    select?.focus();
    select!.value = 'dark';
    select?.dispatchEvent(new Event('change'));
    expect(callbacks.onThemeChange).toHaveBeenCalledWith('dark');

    // Theme-only re-render skips rebuilding the arena SVG and preserves focus on #theme-select
    renderApp(
      root,
      makeView({ game: sharedGame, theme: 'dark', isMachineThinking: true }),
      callbacks,
    );
    expect(select?.value).toBe('dark');
    expect(root.querySelector('.board-svg')).toBe(svgDuringThinking);
    expect(document.activeElement).toBe(select);

    // Exiting Machine thinking rebuilds the arena, but cleared pendingNodeFocus does not steal focus
    renderApp(
      root,
      makeView({ game: sharedGame, theme: 'dark', isMachineThinking: false }),
      callbacks,
    );
    expect(root.querySelector('.board-svg')).not.toBe(svgDuringThinking);
    expect(document.activeElement).toBe(select);

    // Theme-only re-render while a board node is focused keeps focus on that SVG node without rebuild
    const activeBoardNode = root.querySelector<SVGElement>('[data-node="0"]');
    const svgBeforeNodeThemeSwitch = root.querySelector('.board-svg');
    activeBoardNode?.focus();
    renderApp(
      root,
      makeView({ game: sharedGame, theme: 'slate', isMachineThinking: false }),
      callbacks,
    );
    expect(root.querySelector('.board-svg')).toBe(svgBeforeNodeThemeSwitch);
    expect(document.activeElement).toBe(activeBoardNode);
  });

  it('rebuilds the arena when selectedNode, isMachineThinking, legalDestinations, or capturableNodes change on the same game', () => {
    const callbacks = makeCallbacks();
    const sharedGame = createInitialState();

    renderApp(root, makeView({ game: sharedGame }), callbacks);
    const svg0 = root.querySelector('.board-svg');

    // selectedNode change invalidates arena
    renderApp(root, makeView({ game: sharedGame, selectedNode: 0 }), callbacks);
    const svg1 = root.querySelector('.board-svg');
    expect(svg1).not.toBe(svg0);

    // legalDestinations length change invalidates arena
    renderApp(
      root,
      makeView({ game: sharedGame, selectedNode: 0, legalDestinations: [1, 7] }),
      callbacks,
    );
    const svg2 = root.querySelector('.board-svg');
    expect(svg2).not.toBe(svg1);

    // legalDestinations same length with different node IDs invalidates arena
    renderApp(
      root,
      makeView({ game: sharedGame, selectedNode: 0, legalDestinations: [1, 9] }),
      callbacks,
    );
    const svg3 = root.querySelector('.board-svg');
    expect(svg3).not.toBe(svg2);

    // capturableNodes length change invalidates arena
    renderApp(
      root,
      makeView({
        game: sharedGame,
        selectedNode: 0,
        legalDestinations: [1, 9],
        capturableNodes: [8],
      }),
      callbacks,
    );
    const svg4 = root.querySelector('.board-svg');
    expect(svg4).not.toBe(svg3);

    // capturableNodes same length with different node ID invalidates arena
    renderApp(
      root,
      makeView({
        game: sharedGame,
        selectedNode: 0,
        legalDestinations: [1, 9],
        capturableNodes: [10],
      }),
      callbacks,
    );
    const svg5 = root.querySelector('.board-svg');
    expect(svg5).not.toBe(svg4);

    // isMachineThinking change invalidates arena
    renderApp(
      root,
      makeView({
        game: sharedGame,
        selectedNode: 0,
        legalDestinations: [1, 9],
        capturableNodes: [10],
        isMachineThinking: true,
      }),
      callbacks,
    );
    const svg6 = root.querySelector('.board-svg');
    expect(svg6).not.toBe(svg5);

    // Identical arena values with only a theme change reuses the existing SVG
    renderApp(
      root,
      makeView({
        game: sharedGame,
        selectedNode: 0,
        legalDestinations: [1, 9],
        capturableNodes: [10],
        isMachineThinking: true,
        theme: 'dark',
      }),
      callbacks,
    );
    expect(root.querySelector('.board-svg')).toBe(svg6);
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

  it('handles OS dark mode default, mid-game switching, and throwing storage in bootstrap()', () => {
    vi.useFakeTimers();
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-color-scheme: dark)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });

    try {
      // First visit with empty localStorage + OS dark mode -> applies dark without writing to storage
      const controller = bootstrap(root);
      expect(controller).not.toBeNull();
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();

      const select = root.querySelector<HTMLSelectElement>('[data-action="theme-select"]');
      expect(select?.value).toBe('dark');

      // Mid-game switch while Machine is thinking preserves game/undo/history and persists theme
      root.querySelector<SVGElement>('[data-node="1"]')?.dispatchEvent(new MouseEvent('click'));
      expect(controller?.getViewState().isMachineThinking).toBe(true);

      select!.value = 'classic-wood';
      select?.dispatchEvent(new Event('change'));
      expect(document.documentElement.getAttribute('data-theme')).toBe('classic-wood');
      expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('classic-wood');

      vi.advanceTimersByTime(400);
      expect(controller?.getViewState().isMachineThinking).toBe(false);
      expect(controller?.getViewState().canUndo).toBe(true);
      expect(controller?.getViewState().history).toHaveLength(2);
      controller?.destroy();

      // Throwing localStorage during bootstrap() and theme change still renders & updates DOM
      const getSpy = vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
        throw new Error('SecurityError');
      });
      const setSpy = vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
        throw new Error('QuotaExceededError');
      });

      const resilientController = bootstrap(root);
      expect(resilientController).not.toBeNull();
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

      const resilientSelect = root.querySelector<HTMLSelectElement>('[data-action="theme-select"]');
      resilientSelect!.value = 'slate';
      expect(() => resilientSelect?.dispatchEvent(new Event('change'))).not.toThrow();
      expect(document.documentElement.getAttribute('data-theme')).toBe('slate');
      expect(resilientController?.getViewState().theme).toBe('slate');

      getSpy.mockRestore();
      setSpy.mockRestore();
      resilientController?.destroy();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
    }
  });

  it('renders glowing mill highlights for single and double mills and clears on non-mill moves', () => {
    const callbacks = makeCallbacks();

    // Initial board: no mill highlights, legend includes Formed mill swatch
    renderApp(root, makeView(), callbacks);
    expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(0);
    expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(0);
    expect(root.querySelector('.legend-swatch--mill')).not.toBeNull();
    expect(root.querySelector('.legend')?.textContent).toContain('Formed mill');

    // Single mill formed at [0, 1, 2] during pendingCapture
    const singleMillBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    singleMillBoard[0] = 'human';
    singleMillBoard[1] = 'human';
    singleMillBoard[2] = 'human';
    singleMillBoard[8] = 'machine';

    const pendingMillGame: GameState = {
      ...createInitialState(),
      board: singleMillBoard,
      pendingCapture: true,
      unplaced: { human: 6, machine: 8 },
      lastMove: { player: 'human', action: 'place', from: null, to: 2, captured: null },
    };

    renderApp(root, makeView({ game: pendingMillGame, capturableNodes: [8] }), callbacks);
    expect(root.querySelectorAll('.mill-highlight-glow')).toHaveLength(1);
    expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(1);
    expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(3);

    // Mill highlight persists immediately after capture resolves
    const postCaptureBoard = [...singleMillBoard];
    postCaptureBoard[8] = null;
    const postCaptureGame: GameState = {
      ...pendingMillGame,
      board: postCaptureBoard,
      currentPlayer: 'machine',
      pendingCapture: false,
      captured: { human: 1, machine: 0 },
      lastMove: { player: 'human', action: 'place', from: null, to: 2, captured: 8 },
    };

    renderApp(root, makeView({ game: postCaptureGame }), callbacks);
    expect(root.querySelectorAll('.mill-highlight-glow')).toHaveLength(1);
    expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(1);
    expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(3);

    // Double mill at corner node 2 ([0, 1, 2] and [2, 3, 4]) highlights 2 lines and 5 stones
    const doubleMillBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    doubleMillBoard[0] = 'machine';
    doubleMillBoard[1] = 'machine';
    doubleMillBoard[2] = 'machine';
    doubleMillBoard[3] = 'machine';
    doubleMillBoard[4] = 'machine';
    doubleMillBoard[9] = 'human';

    const doubleMillGame: GameState = {
      ...createInitialState(),
      board: doubleMillBoard,
      currentPlayer: 'machine',
      pendingCapture: true,
      unplaced: { human: 8, machine: 4 },
      lastMove: { player: 'machine', action: 'place', from: null, to: 2, captured: null },
    };

    renderApp(root, makeView({ game: doubleMillGame }), callbacks);
    expect(root.querySelectorAll('.mill-highlight-glow')).toHaveLength(2);
    expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(2);
    expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(5);

    // Non-mill move clears mill highlights
    const nonMillBoard = [...doubleMillBoard];
    nonMillBoard[10] = 'human';
    const nonMillGame: GameState = {
      ...doubleMillGame,
      board: nonMillBoard,
      currentPlayer: 'machine',
      pendingCapture: false,
      lastMove: { player: 'human', action: 'place', from: null, to: 10, captured: null },
    };

    renderApp(root, makeView({ game: nonMillGame }), callbacks);
    expect(root.querySelectorAll('.mill-highlight-glow')).toHaveLength(0);
    expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(0);
    expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(0);
  });

  it('animates forward place, slide, fly, and capture moves without inline styles or spurious replays', () => {
    const callbacks = makeCallbacks();
    const animateCalls: {
      readonly el: Element;
      readonly keyframes: Keyframe[];
      readonly options: KeyframeAnimationOptions;
      readonly mockAnim: { onfinish: (() => void) | null; oncancel: (() => void) | null };
    }[] = [];

    const originalAnimate = SVGElement.prototype.animate;
    Object.defineProperty(SVGElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: function mockAnimate(
        this: Element,
        keyframes: Keyframe[],
        options: KeyframeAnimationOptions,
      ) {
        const mockAnim = {
          onfinish: null as (() => void) | null,
          oncancel: null as (() => void) | null,
        };
        animateCalls.push({ el: this, keyframes, options, mockAnim });
        return mockAnim;
      },
    });

    try {
      // 1. Initial render: no animation
      const s0 = createInitialState();
      renderApp(root, makeView({ game: s0, history: [] }), callbacks);
      expect(root.querySelector('.stone-visual--placed')).toBeNull();
      expect(root.querySelector('.capture-ghost')).toBeNull();
      expect(animateCalls).toHaveLength(0);

      // 2. Forward placement: adds .stone-visual--placed on placed node, no inline style
      const board1 = [...s0.board];
      board1[0] = 'human';
      const s1: GameState = {
        ...s0,
        board: board1,
        currentPlayer: 'machine',
        unplaced: { human: 8, machine: 9 },
        lastMove: { player: 'human', action: 'place', from: null, to: 0, captured: null },
      };
      const hist1 = [
        {
          ply: 1,
          player: 'human' as const,
          action: 'place' as const,
          from: null,
          to: 0,
          captured: null,
          notation: 'a7',
        },
      ];
      renderApp(root, makeView({ game: s1, history: hist1 }), callbacks);
      expect(root.querySelector('[data-node="0"] .stone-visual--placed')).not.toBeNull();
      expect(root.querySelector('[style]')).toBeNull();

      // 3. Re-render on same game (e.g. isMachineThinking toggle) does NOT replay placement
      renderApp(root, makeView({ game: s1, history: hist1, isMachineThinking: true }), callbacks);
      expect(root.querySelector('.stone-visual--placed')).toBeNull();

      // 4. Undo (history shrinks) does NOT animate
      renderApp(root, makeView({ game: s0, history: [] }), callbacks);
      expect(root.querySelector('.stone-visual--placed')).toBeNull();
      expect(animateCalls).toHaveLength(0);

      // 5. Forward slide move triggers WAAPI slide (~220ms) and hides destination stone until finish
      const slideBeforeBoard = Array.from(
        { length: 24 },
        () => null,
      ) as GameState['board'][number][];
      slideBeforeBoard[0] = 'human';
      slideBeforeBoard[2] = 'human';
      slideBeforeBoard[4] = 'human';
      slideBeforeBoard[6] = 'human';
      slideBeforeBoard[8] = 'machine';
      slideBeforeBoard[10] = 'machine';
      slideBeforeBoard[12] = 'machine';
      slideBeforeBoard[14] = 'machine';
      const slideBefore: GameState = {
        ...s0,
        board: slideBeforeBoard,
        phase: 'moving',
        unplaced: { human: 0, machine: 0 },
      };
      renderApp(root, makeView({ game: slideBefore, history: hist1 }), callbacks);
      animateCalls.length = 0;

      const slideAfterBoard = [...slideBeforeBoard];
      slideAfterBoard[0] = null;
      slideAfterBoard[1] = 'human';
      const slideAfter: GameState = {
        ...slideBefore,
        board: slideAfterBoard,
        currentPlayer: 'machine',
        lastMove: { player: 'human', action: 'move', from: 0, to: 1, captured: null },
      };
      const hist2 = [
        ...hist1,
        {
          ply: 2,
          player: 'human' as const,
          action: 'move' as const,
          from: 0,
          to: 1,
          captured: null,
          notation: 'a7–d7',
        },
      ];
      renderApp(root, makeView({ game: slideAfter, history: hist2 }), callbacks);

      expect(animateCalls).toHaveLength(1);
      expect(animateCalls[0]?.options.duration).toBe(220);
      expect(animateCalls[0]?.el.classList.contains('moving-stone-ghost')).toBe(true);
      expect(animateCalls[0]?.el.classList.contains('moving-stone-ghost--flying')).toBe(false);
      expect(root.querySelector('[data-node="1"] .stone-visual--animating')).not.toBeNull();
      expect(root.querySelector('[style]')).toBeNull();

      // Finishing animation reveals destination stone and removes animation layer cleanly
      animateCalls[0]?.mockAnim.onfinish?.();
      expect(root.querySelector('.moving-stone-ghost')).toBeNull();
      expect(root.querySelector('.animation-layer')).toBeNull();
      expect(root.querySelector('[data-node="1"] .stone-visual--animating')).toBeNull();

      // 6. Forward fly move triggers distinct lift-and-glide WAAPI (~320ms, scale keyframe, flying class)
      const flyAfterBoard = [...slideAfterBoard];
      flyAfterBoard[8] = null;
      flyAfterBoard[20] = 'machine';
      const flyAfter: GameState = {
        ...slideAfter,
        board: flyAfterBoard,
        currentPlayer: 'human',
        pendingCapture: true,
        lastMove: { player: 'machine', action: 'fly', from: 8, to: 20, captured: null },
      };
      const hist3 = [
        ...hist2,
        {
          ply: 3,
          player: 'machine' as const,
          action: 'fly' as const,
          from: 8,
          to: 20,
          captured: null,
          notation: 'b6–e3',
        },
      ];
      renderApp(root, makeView({ game: flyAfter, history: hist3 }), callbacks);

      expect(animateCalls).toHaveLength(2);
      expect(animateCalls[1]?.options.duration).toBe(320);
      expect(animateCalls[1]?.keyframes).toHaveLength(3);
      expect(String(animateCalls[1]?.keyframes[1]?.transform)).toContain('scale(');
      expect(animateCalls[1]?.el.classList.contains('moving-stone-ghost--flying')).toBe(true);
      animateCalls[1]?.mockAnim.onfinish?.();

      // 7. Forward capture renders a transient capture ghost at the removed intersection
      const captureAfterBoard = [...flyAfterBoard];
      captureAfterBoard[2] = null;
      const captureAfter: GameState = {
        ...flyAfter,
        board: captureAfterBoard,
        currentPlayer: 'human',
        pendingCapture: false,
        captured: { human: 0, machine: 1 },
        lastMove: { player: 'machine', action: 'fly', from: 8, to: 20, captured: 2 },
      };
      renderApp(root, makeView({ game: captureAfter, history: hist3 }), callbacks);
      const captureGhost = root.querySelector('.capture-ghost');
      expect(captureGhost).not.toBeNull();
      expect(captureGhost?.querySelector('.stone-human')).not.toBeNull();
      captureGhost?.dispatchEvent(new Event('animationend'));
      expect(root.querySelector('.capture-ghost')).toBeNull();
      expect(root.querySelector('.animation-layer')).toBeNull();
    } finally {
      Object.defineProperty(SVGElement.prototype, 'animate', {
        configurable: true,
        writable: true,
        value: originalAnimate,
      });
    }
  });

  it('skips piece motion animations under prefers-reduced-motion while keeping mill highlights visible', () => {
    const callbacks = makeCallbacks();
    const originalMatchMedia = window.matchMedia;
    const animateSpy = vi.fn();
    const originalAnimate = SVGElement.prototype.animate;

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
    Object.defineProperty(SVGElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: animateSpy,
    });

    try {
      const beforeBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
      beforeBoard[0] = 'human';
      beforeBoard[1] = 'human';
      beforeBoard[3] = 'human';
      beforeBoard[8] = 'machine';
      const beforeGame: GameState = {
        ...createInitialState(),
        board: beforeBoard,
        phase: 'moving',
        unplaced: { human: 0, machine: 0 },
      };
      renderApp(root, makeView({ game: beforeGame, history: [] }), callbacks);

      const afterBoard = [...beforeBoard];
      afterBoard[3] = null;
      afterBoard[2] = 'human';
      const afterGame: GameState = {
        ...beforeGame,
        board: afterBoard,
        pendingCapture: true,
        lastMove: { player: 'human', action: 'move', from: 3, to: 2, captured: null },
      };
      const hist1 = [
        {
          ply: 1,
          player: 'human' as const,
          action: 'move' as const,
          from: 3,
          to: 2,
          captured: null,
          notation: 'g4–g7',
        },
      ];
      renderApp(
        root,
        makeView({ game: afterGame, history: hist1, capturableNodes: [8] }),
        callbacks,
      );

      expect(animateSpy).not.toHaveBeenCalled();
      expect(root.querySelector('.moving-stone-ghost')).toBeNull();
      expect(root.querySelector('.stone-visual--animating')).toBeNull();
      // Static mill highlight remains visible
      expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(1);
      expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(3);

      // Capture under reduced motion: no capture ghost or animation layer
      const capturedBoard = [...afterBoard];
      capturedBoard[8] = null;
      const capturedGame: GameState = {
        ...afterGame,
        board: capturedBoard,
        currentPlayer: 'machine',
        pendingCapture: false,
        captured: { human: 1, machine: 0 },
        lastMove: { player: 'human', action: 'move', from: 3, to: 2, captured: 8 },
      };
      renderApp(root, makeView({ game: capturedGame, history: hist1 }), callbacks);
      expect(root.querySelector('.capture-ghost')).toBeNull();
      expect(root.querySelector('.animation-layer')).toBeNull();

      // Placement under reduced motion: no .stone-visual--placed
      const fresh = createInitialState();
      renderApp(root, makeView({ game: fresh, history: [] }), callbacks);
      const placedBoard = [...fresh.board];
      placedBoard[0] = 'human';
      const placedGame: GameState = {
        ...fresh,
        board: placedBoard,
        currentPlayer: 'machine',
        unplaced: { human: 8, machine: 9 },
        lastMove: { player: 'human', action: 'place', from: null, to: 0, captured: null },
      };
      const placeHist = [
        {
          ply: 1,
          player: 'human' as const,
          action: 'place' as const,
          from: null,
          to: 0,
          captured: null,
          notation: 'a7',
        },
      ];
      renderApp(root, makeView({ game: placedGame, history: placeHist }), callbacks);
      expect(root.querySelector('.stone-visual--placed')).toBeNull();

      // Fly under reduced motion: no WAAPI call or ghost
      const flyBeforeBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
      flyBeforeBoard[0] = 'human';
      flyBeforeBoard[2] = 'human';
      flyBeforeBoard[4] = 'human';
      flyBeforeBoard[8] = 'machine';
      flyBeforeBoard[10] = 'machine';
      flyBeforeBoard[12] = 'machine';
      const flyBefore: GameState = {
        ...fresh,
        board: flyBeforeBoard,
        phase: 'moving',
        unplaced: { human: 0, machine: 0 },
      };
      renderApp(root, makeView({ game: flyBefore, history: [] }), callbacks);
      const flyAfterBoard = [...flyBeforeBoard];
      flyAfterBoard[0] = null;
      flyAfterBoard[19] = 'human';
      const flyAfter: GameState = {
        ...flyBefore,
        board: flyAfterBoard,
        currentPlayer: 'machine',
        lastMove: { player: 'human', action: 'fly', from: 0, to: 19, captured: null },
      };
      const flyHist = [
        {
          ply: 1,
          player: 'human' as const,
          action: 'fly' as const,
          from: 0,
          to: 19,
          captured: null,
          notation: 'a7–e4',
        },
      ];
      renderApp(root, makeView({ game: flyAfter, history: flyHist }), callbacks);
      expect(animateSpy).not.toHaveBeenCalled();
      expect(root.querySelector('.moving-stone-ghost')).toBeNull();
    } finally {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: originalMatchMedia,
      });
      Object.defineProperty(SVGElement.prototype, 'animate', {
        configurable: true,
        writable: true,
        value: originalAnimate,
      });
    }
  });

  it('degrades gracefully when Element.animate is unavailable without hiding the destination stone', () => {
    const callbacks = makeCallbacks();
    const originalAnimate = SVGElement.prototype.animate;

    Object.defineProperty(SVGElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: undefined,
    });

    try {
      const beforeBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
      beforeBoard[0] = 'human';
      beforeBoard[2] = 'human';
      beforeBoard[4] = 'human';
      beforeBoard[8] = 'machine';
      beforeBoard[10] = 'machine';
      beforeBoard[12] = 'machine';
      const beforeGame: GameState = {
        ...createInitialState(),
        board: beforeBoard,
        phase: 'moving',
        unplaced: { human: 0, machine: 0 },
      };
      renderApp(root, makeView({ game: beforeGame, history: [] }), callbacks);

      const afterBoard = [...beforeBoard];
      afterBoard[0] = null;
      afterBoard[19] = 'human';
      const afterGame: GameState = {
        ...beforeGame,
        board: afterBoard,
        currentPlayer: 'machine',
        lastMove: { player: 'human', action: 'fly', from: 0, to: 19, captured: null },
      };
      const hist1 = [
        {
          ply: 1,
          player: 'human' as const,
          action: 'fly' as const,
          from: 0,
          to: 19,
          captured: null,
          notation: 'a7–e4',
        },
      ];

      expect(() =>
        renderApp(root, makeView({ game: afterGame, history: hist1 }), callbacks),
      ).not.toThrow();
      expect(root.querySelector('.animation-layer')).toBeNull();
      expect(root.querySelector('.moving-stone-ghost')).toBeNull();
      expect(root.querySelector('[data-node="19"] .stone-visual')).not.toBeNull();
      expect(root.querySelector('[data-node="19"] .stone-visual--animating')).toBeNull();
    } finally {
      Object.defineProperty(SVGElement.prototype, 'animate', {
        configurable: true,
        writable: true,
        value: originalAnimate,
      });
    }
  });

  it('integrates GameController and renderer across real slide, fly, mill, capture, oncancel, selection, theme, undo, and new game', () => {
    vi.useFakeTimers();
    const animateCalls: {
      readonly el: Element;
      readonly keyframes: Keyframe[];
      readonly options: KeyframeAnimationOptions;
      readonly mockAnim: { onfinish: (() => void) | null; oncancel: (() => void) | null };
    }[] = [];

    const originalAnimate = SVGElement.prototype.animate;
    Object.defineProperty(SVGElement.prototype, 'animate', {
      configurable: true,
      writable: true,
      value: function mockAnimate(
        this: Element,
        keyframes: Keyframe[],
        options: KeyframeAnimationOptions,
      ) {
        const mockAnim = {
          onfinish: null as (() => void) | null,
          oncancel: null as (() => void) | null,
        };
        animateCalls.push({ el: this, keyframes, options, mockAnim });
        return mockAnim;
      },
    });

    // Moving-phase state where human has 4 stones and can slide 3 -> 2 to form mill [0, 1, 2]
    const initialBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
    initialBoard[0] = 'human';
    initialBoard[1] = 'human';
    initialBoard[3] = 'human';
    initialBoard[6] = 'human';
    initialBoard[8] = 'machine';
    initialBoard[10] = 'machine';
    initialBoard[12] = 'machine';
    initialBoard[14] = 'machine';

    const initialState: GameState = {
      ...createInitialState(),
      board: initialBoard,
      phase: 'moving',
      unplaced: { human: 0, machine: 0 },
    };

    let controller: GameController | null = null;
    const renderCallbacks: RendererCallbacks = {
      onNodeSelect: (node) => controller?.selectNode(node),
      onDifficultyChange: (difficulty) => controller?.setDifficulty(difficulty),
      onFirstPlayerChange: (player) => controller?.setFirstPlayer(player),
      onThemeChange: (theme) => controller?.setTheme(theme),
      onToggleMute: () => controller?.toggleMute(),
      onToggleCoordinates: () => controller?.toggleCoordinates(),
      onRequestHint: () => controller?.requestHint(),
      onUndo: () => controller?.undo(),
      onNewGame: () => controller?.newGame(),
      onSelectReplayPly: (ply) => controller?.selectReplayPly(ply),
      onStepReplay: (delta) => controller?.stepReplay(delta),
      onExitReplay: () => controller?.exitReplay(),
      onCopyTranscript: () => Promise.resolve(true),
      onExportTranscript: () => undefined,
    };

    try {
      controller = new GameController({
        initialState,
        initialDifficulty: 'easy',
        aiDelayMs: 100,
        aiCaptureDelayMs: 100,
        onRender: (view) => renderApp(root, view, renderCallbacks),
      });

      // Selecting and deselecting a stone must not trigger animations
      controller.selectNode(3);
      expect(animateCalls).toHaveLength(0);
      controller.selectNode(3);
      expect(animateCalls).toHaveLength(0);

      // Real slide 3 -> 2 forms mill [0, 1, 2]
      controller.selectNode(3);
      controller.selectNode(2);

      expect(animateCalls).toHaveLength(1);
      const slideDx = NODE_COORDS[3]!.x - NODE_COORDS[2]!.x;
      const slideDy = NODE_COORDS[3]!.y - NODE_COORDS[2]!.y;
      expect(animateCalls[0]?.keyframes[0]?.transform).toBe(
        `translate(${slideDx}px, ${slideDy}px)`,
      );
      expect(animateCalls[0]?.keyframes[1]?.transform).toBe('translate(0px, 0px)');
      expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(1);
      expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(3);
      expect(root.querySelector('[data-node="2"] .stone-visual--animating')).not.toBeNull();

      // Cancelling the WAAPI animation (oncancel) cleans up layer and reveals destination stone
      animateCalls[0]?.mockAnim.oncancel?.();
      expect(root.querySelector('.animation-layer')).toBeNull();
      expect(root.querySelector('[data-node="2"] .stone-visual--animating')).toBeNull();

      // Switching theme during pending capture does not replay slide animation or clear mill highlight
      controller.setTheme('dark');
      expect(animateCalls).toHaveLength(1);
      expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(1);

      // Real capture of machine stone at node 8 renders machine capture ghost and preserves mill highlight
      controller.selectNode(8);
      const captureGhost = root.querySelector('.capture-ghost');
      expect(captureGhost).not.toBeNull();
      expect(captureGhost?.querySelector('.stone-machine')).not.toBeNull();
      captureGhost?.dispatchEvent(new Event('animationend'));
      expect(root.querySelector('.animation-layer')).toBeNull();
      expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(1);

      // Machine replies (real AI move)
      vi.advanceTimersByTime(250);
      const animCountAfterMachine = animateCalls.length;
      expect(animCountAfterMachine).toBeGreaterThanOrEqual(2);
      animateCalls[animateCalls.length - 1]?.mockAnim.onfinish?.();

      // Real human move 2 -> 3, then non-initial Undo must NOT replay animations
      controller.selectNode(2);
      expect(animateCalls).toHaveLength(animCountAfterMachine);
      controller.selectNode(3);
      const animCountBeforeUndo = animateCalls.length;
      expect(animCountBeforeUndo).toBe(animCountAfterMachine + 1);
      vi.advanceTimersByTime(250);
      const animCountAfterSecondReply = animateCalls.length;

      // Non-initial Undo (reverts to state after turn 1, where lastMove !== null)
      controller.undo();
      expect(animateCalls).toHaveLength(animCountAfterSecondReply);
      expect(root.querySelector('.stone-visual--placed')).toBeNull();
      expect(root.querySelector('.capture-ghost')).toBeNull();

      // New Game clears mill highlights and triggers no animations
      controller.newGame();
      expect(animateCalls).toHaveLength(animCountAfterSecondReply);
      expect(root.querySelectorAll('.mill-highlight-line')).toHaveLength(0);
      expect(root.querySelectorAll('.mill-stone-halo')).toHaveLength(0);

      // Real fly move (human has 3 stones on board: 0, 2, 4 -> flies 0 to 19)
      controller.destroy();
      animateCalls.length = 0;
      const flyBoard = Array.from({ length: 24 }, () => null) as GameState['board'][number][];
      flyBoard[0] = 'human';
      flyBoard[2] = 'human';
      flyBoard[4] = 'human';
      flyBoard[8] = 'machine';
      flyBoard[10] = 'machine';
      flyBoard[12] = 'machine';
      flyBoard[14] = 'machine';

      controller = new GameController({
        initialState: {
          ...createInitialState(),
          board: flyBoard,
          phase: 'moving',
          unplaced: { human: 0, machine: 0 },
        },
        initialDifficulty: 'easy',
        aiDelayMs: 100,
        onRender: (view) => renderApp(root, view, renderCallbacks),
      });

      controller.selectNode(0);
      controller.selectNode(19);
      expect(animateCalls).toHaveLength(1);
      const flyDx = NODE_COORDS[0]!.x - NODE_COORDS[19]!.x;
      const flyDy = NODE_COORDS[0]!.y - NODE_COORDS[19]!.y;
      expect(animateCalls[0]?.options.duration).toBe(320);
      expect(animateCalls[0]?.keyframes[0]?.transform).toBe(
        `translate(${flyDx}px, ${flyDy}px) scale(1)`,
      );
      expect(animateCalls[0]?.keyframes[1]?.transform).toBe(
        `translate(${flyDx * 0.5}px, ${flyDy * 0.5}px) scale(1.18)`,
      );
      expect(animateCalls[0]?.el.classList.contains('moving-stone-ghost--flying')).toBe(true);
      expect(root.querySelector('[style]')).toBeNull();

      controller.destroy();
    } finally {
      Object.defineProperty(SVGElement.prototype, 'animate', {
        configurable: true,
        writable: true,
        value: originalAnimate,
      });
    }
  });

  it('renders an accessible mute toggle that updates in place without re-rendering the board arena', () => {
    const callbacks = makeCallbacks();
    const game = createInitialState();
    renderApp(root, makeView({ game, isMuted: false }), callbacks);

    const muteBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-mute"]');
    expect(muteBtn).not.toBeNull();
    expect(muteBtn?.type).toBe('button');
    expect(muteBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(muteBtn?.getAttribute('aria-label')).toBe('Mute sound effects');
    expect(muteBtn?.textContent).toContain('Sound');
    expect(muteBtn?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(root.querySelector('[style]')).toBeNull();

    const initialBoardSvg = root.querySelector('.board-svg');
    expect(initialBoardSvg).not.toBeNull();

    muteBtn?.click();
    expect(callbacks.onToggleMute).toHaveBeenCalledTimes(1);

    // Re-render with isMuted: true on the same game -> updates button in place, does NOT rebuild .arena
    renderApp(root, makeView({ game, isMuted: true }), callbacks);
    expect(muteBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(muteBtn?.getAttribute('aria-label')).toBe('Mute sound effects');
    expect(muteBtn?.textContent).toContain('Muted');
    expect(root.querySelector('.board-svg')).toBe(initialBoardSvg);
    expect(root.querySelector('[style]')).toBeNull();
  });

  it('hydrates and persists mute preference in bootstrap()', () => {
    window.localStorage.setItem(SOUND_STORAGE_KEY, 'true');
    const controller = bootstrap(root);
    expect(controller).not.toBeNull();

    const muteBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-mute"]');
    expect(muteBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(muteBtn?.textContent).toContain('Muted');

    muteBtn?.click();
    expect(muteBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(muteBtn?.textContent).toContain('Sound');
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('false');

    muteBtn?.click();
    expect(muteBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(window.localStorage.getItem(SOUND_STORAGE_KEY)).toBe('true');

    controller?.destroy();
  });

  it('renders an always-visible CSP-safe SVG Advantage Bar that updates in place without re-rendering the arena', () => {
    const callbacks = makeCallbacks();
    const game = createInitialState();
    renderApp(root, makeView({ game }), callbacks);

    const evalBar = root.querySelector<HTMLElement>('.eval-bar');
    expect(evalBar).not.toBeNull();
    expect(evalBar?.getAttribute('role')).toBe('meter');
    expect(evalBar?.getAttribute('aria-label')).toBe('Position advantage');
    expect(evalBar?.getAttribute('aria-valuemin')).toBe('0');
    expect(evalBar?.getAttribute('aria-valuemax')).toBe('100');
    expect(evalBar?.getAttribute('aria-valuenow')).toBe('50');
    expect(evalBar?.getAttribute('aria-valuetext')).toBe('Even');

    const humanRect = evalBar?.querySelector<SVGRectElement>('.eval-bar-human');
    const evalSvg = evalBar?.querySelector<SVGSVGElement>('.eval-bar-svg');
    const midline = evalBar?.querySelector<SVGLineElement>('.eval-bar-midline');
    const readout = evalBar?.querySelector<HTMLElement>('.eval-bar-readout');
    expect(evalSvg?.getAttribute('aria-hidden')).toBe('true');
    expect(midline?.getAttribute('x1')).toBe('50');
    expect(midline?.getAttribute('x2')).toBe('50');
    expect(humanRect?.getAttribute('width')).toBe('50');
    expect(readout?.textContent).toBe('Even');
    expect(root.querySelector('[style]')).toBeNull();

    // Near-even boundary: ±14 -> Even, ±15 -> You/Machine +0.2, ±99_899 -> not Winning
    renderApp(
      root,
      makeView({ game, evaluation: { score: 14, humanPercent: 52, source: 'heuristic' } }),
      callbacks,
    );
    expect(readout?.textContent).toBe('Even');

    renderApp(
      root,
      makeView({ game, evaluation: { score: -15, humanPercent: 48, source: 'heuristic' } }),
      callbacks,
    );
    expect(readout?.textContent).toBe('Machine +0.1');

    renderApp(
      root,
      makeView({ game, evaluation: { score: 99_899, humanPercent: 96, source: 'search' } }),
      callbacks,
    );
    expect(readout?.textContent).not.toContain('Winning');

    const initialBoardSvg = root.querySelector('.board-svg');

    // Update evaluation only (same game) -> updates in place without rebuilding .arena
    renderApp(
      root,
      makeView({
        game,
        evaluation: { score: 125, humanPercent: 70, source: 'search' },
      }),
      callbacks,
    );
    expect(evalBar?.getAttribute('aria-valuenow')).toBe('70');
    expect(evalBar?.getAttribute('aria-valuetext')).toBe('You +1.3');
    expect(humanRect?.getAttribute('width')).toBe('70');
    expect(readout?.textContent).toBe('You +1.3');
    expect(root.querySelector('.board-svg')).toBe(initialBoardSvg);
    expect(root.querySelector('[style]')).toBeNull();

    // Machine advantage
    renderApp(
      root,
      makeView({
        game,
        evaluation: { score: -240, humanPercent: 17, source: 'heuristic' },
      }),
      callbacks,
    );
    expect(evalBar?.getAttribute('aria-valuenow')).toBe('17');
    expect(readout?.textContent).toBe('Machine +2.4');
    expect(humanRect?.getAttribute('width')).toBe('17');

    // Forced win & forced loss
    renderApp(
      root,
      makeView({
        game,
        evaluation: { score: 100_000, humanPercent: 100, source: 'search' },
      }),
      callbacks,
    );
    expect(readout?.textContent).toBe('You — Winning');
    expect(humanRect?.getAttribute('width')).toBe('100');

    renderApp(
      root,
      makeView({
        game,
        evaluation: { score: -100_000, humanPercent: 0, source: 'search' },
      }),
      callbacks,
    );
    expect(readout?.textContent).toBe('Machine — Winning');
    expect(humanRect?.getAttribute('width')).toBe('0');

    // Terminal draw, human win & machine win
    const drawGame: GameState = {
      ...game,
      phase: 'gameOver',
      result: { kind: 'draw', reason: 'fifty-move-rule' },
    };
    renderApp(
      root,
      makeView({
        game: drawGame,
        evaluation: { score: 0, humanPercent: 50, source: 'terminal' },
      }),
      callbacks,
    );
    expect(readout?.textContent).toBe('Draw');

    const humanWinGame: GameState = {
      ...game,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    renderApp(
      root,
      makeView({
        game: humanWinGame,
        evaluation: { score: 100_000, humanPercent: 100, source: 'terminal' },
      }),
      callbacks,
    );
    expect(readout?.textContent).toBe('You win');
    expect(humanRect?.getAttribute('width')).toBe('100');

    const winGame: GameState = {
      ...game,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'machine', reason: 'no-legal-moves' },
    };
    renderApp(
      root,
      makeView({
        game: winGame,
        evaluation: { score: -100_000, humanPercent: 0, source: 'terminal' },
      }),
      callbacks,
    );
    expect(readout?.textContent).toBe('Machine wins');
    expect(humanRect?.getAttribute('width')).toBe('0');
    expect(root.querySelector('[style]')).toBeNull();
  });

  it('renders header Hint button, SVG board hint overlays for place/move/fly/capture, status notation, and legend swatch', () => {
    const callbacks = makeCallbacks();
    const game = createInitialState();
    renderApp(root, makeView({ game }), callbacks);

    const hintBtn = root.querySelector<HTMLButtonElement>('[data-action="hint"]');
    expect(hintBtn).not.toBeNull();
    expect(hintBtn?.type).toBe('button');
    expect(hintBtn?.disabled).toBe(false);
    expect(hintBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('.legend-swatch--hint')).not.toBeNull();

    hintBtn?.click();
    expect(callbacks.onRequestHint).toHaveBeenCalledTimes(1);

    // Place hint overlay + exact SVG coordinates + status notation
    renderApp(
      root,
      makeView({
        game,
        activeHint: {
          move: { type: 'place', to: 1 },
          evaluation: { score: 20, humanPercent: 53, source: 'search' },
        },
      }),
      callbacks,
    );
    expect(hintBtn?.getAttribute('aria-pressed')).toBe('true');
    const placeLayer = root.querySelector('.hint-layer');
    expect(placeLayer?.getAttribute('aria-hidden')).toBe('true');
    const placeRing = root.querySelector('.hint-layer .hint-ring');
    expect(placeRing?.getAttribute('cx')).toBe(String(NODE_COORDS[1]!.x));
    expect(placeRing?.getAttribute('cy')).toBe(String(NODE_COORDS[1]!.y));
    expect(root.querySelector('.status-main')?.textContent).toBe('Your turn — place a piece');
    expect(root.querySelector('.status-hint')?.textContent).toBe('Suggested: place at d7');
    expect(root.querySelector('[style]')).toBeNull();

    // Slide move hint overlay + exact SVG coordinates + status notation
    const movingGame: GameState = {
      ...game,
      phase: 'moving',
      unplaced: { human: 0, machine: 0 },
      board: game.board.map((_, idx) => {
        if (idx === 1 || idx === 4 || idx === 6 || idx === 12) return 'human';
        if (idx === 8 || idx === 10 || idx === 14 || idx === 16) return 'machine';
        return null;
      }),
    };
    renderApp(
      root,
      makeView({
        game: movingGame,
        activeHint: {
          move: { type: 'move', from: 1, to: 9 },
          evaluation: { score: 35, humanPercent: 56, source: 'search' },
        },
      }),
      callbacks,
    );
    const hintLine = root.querySelector('.hint-layer .hint-line');
    const hintOrigin = root.querySelector('.hint-layer .hint-origin');
    const hintDest = root.querySelector('.hint-layer .hint-ring');
    expect(hintLine?.getAttribute('x1')).toBe(String(NODE_COORDS[1]!.x));
    expect(hintLine?.getAttribute('y1')).toBe(String(NODE_COORDS[1]!.y));
    expect(hintLine?.getAttribute('x2')).toBe(String(NODE_COORDS[9]!.x));
    expect(hintLine?.getAttribute('y2')).toBe(String(NODE_COORDS[9]!.y));
    expect(hintOrigin?.getAttribute('cx')).toBe(String(NODE_COORDS[1]!.x));
    expect(hintOrigin?.getAttribute('cy')).toBe(String(NODE_COORDS[1]!.y));
    expect(hintDest?.getAttribute('cx')).toBe(String(NODE_COORDS[9]!.x));
    expect(hintDest?.getAttribute('cy')).toBe(String(NODE_COORDS[9]!.y));
    expect(root.querySelector('.status-hint')?.textContent).toBe('Suggested: move d7–d6');
    expect(root.querySelector('[style]')).toBeNull();

    // Fly move hint status notation (human has 3 pieces)
    const flyingGame: GameState = {
      ...movingGame,
      board: game.board.map((_, idx) => {
        if (idx === 1 || idx === 4 || idx === 6) return 'human';
        if (idx === 8 || idx === 10 || idx === 14 || idx === 16) return 'machine';
        return null;
      }),
    };
    renderApp(
      root,
      makeView({
        game: flyingGame,
        activeHint: {
          move: { type: 'move', from: 1, to: 19 },
          evaluation: { score: 15, humanPercent: 52, source: 'search' },
        },
      }),
      callbacks,
    );
    expect(root.querySelector('.status-hint')?.textContent).toBe('Suggested: fly d7–e4');
    expect(root.querySelector('[style]')).toBeNull();

    // Capture hint overlay + exact SVG coordinates + status notation
    const captureGame: GameState = {
      ...movingGame,
      pendingCapture: true,
    };
    renderApp(
      root,
      makeView({
        game: captureGame,
        capturableNodes: [8, 10, 14, 16],
        activeHint: {
          move: { type: 'capture', target: 8 },
          evaluation: { score: 120, humanPercent: 69, source: 'search' },
        },
      }),
      callbacks,
    );
    const capRing = root.querySelector('.hint-layer .hint-capture-ring');
    expect(capRing?.getAttribute('cx')).toBe(String(NODE_COORDS[8]!.x));
    expect(capRing?.getAttribute('cy')).toBe(String(NODE_COORDS[8]!.y));
    expect(root.querySelector('.status-hint')?.textContent).toBe('Suggested: capture ×b6');
    expect(root.querySelector('[style]')).toBeNull();

    // Disabled during Machine turn and gameOver; aria-pressed resets to false
    renderApp(root, makeView({ game, isMachineThinking: true, canRequestHint: false }), callbacks);
    expect(hintBtn?.disabled).toBe(true);
    expect(hintBtn?.getAttribute('aria-pressed')).toBe('false');

    const overGame: GameState = {
      ...game,
      phase: 'gameOver',
      result: { kind: 'win', winner: 'human', reason: 'insufficient-pieces' },
    };
    renderApp(root, makeView({ game: overGame, canRequestHint: false }), callbacks);
    expect(hintBtn?.disabled).toBe(true);
    expect(root.querySelector('[style]')).toBeNull();
  });

  it('wires Hint button through bootstrap() without replaying piece animations after a real move and clears on move', () => {
    vi.useFakeTimers();
    const controller = bootstrap(root);
    expect(controller).not.toBeNull();

    // Play a real move and let Machine reply so game.lastMove is non-null
    const firstNode = root.querySelector<SVGGElement>('[data-node="0"]');
    firstNode?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    vi.advanceTimersByTime(400);

    // Now request Hint after a real move -> must NOT replay .stone-visual--placed animation
    const hintBtn = root.querySelector<HTMLButtonElement>('[data-action="hint"]');
    expect(hintBtn).not.toBeNull();
    expect(hintBtn?.disabled).toBe(false);
    hintBtn?.click();

    expect(hintBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector('.hint-layer')).not.toBeNull();
    expect(root.querySelector('.status-hint')?.textContent).toContain('Suggested:');
    expect(root.querySelector('.stone-visual--placed')).toBeNull();
    expect(root.querySelector('[style]')).toBeNull();

    // Playing another move clears the hint overlay and resets aria-pressed
    const nextEmpty = root.querySelector<SVGGElement>('.node-group--interactive[data-node]');
    nextEmpty?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(root.querySelector('.hint-layer')).toBeNull();
    expect(hintBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(hintBtn?.disabled).toBe(true);

    controller?.destroy();
  });

  it('renders a-g and 1-7 SVG coordinate labels and toggles visibility in place without rebuilding the board or losing focus', () => {
    const onToggleCoordinates = vi.fn();
    const callbacks = makeCallbacks({ onToggleCoordinates });
    const game = createInitialState();

    renderApp(root, makeView({ game, showCoordinates: true }), callbacks);

    const coordsGroup = root.querySelector<SVGGElement>('.board-svg .board-coords');
    expect(coordsGroup).not.toBeNull();
    expect(coordsGroup?.getAttribute('aria-hidden')).toBe('true');

    const rankLabels = Array.from(
      root.querySelectorAll<SVGTextElement>('.board-coords .board-coord-label--rank'),
    );
    expect(rankLabels).toHaveLength(7);
    expect(rankLabels.map((el) => el.textContent)).toEqual([...RANK_LABELS]);
    rankLabels.forEach((el, idx) => {
      expect(el.getAttribute('x')).toBe('16');
      expect(el.getAttribute('y')).toBe(String(GRID_AXIS_COORDS[idx]));
    });

    const fileLabels = Array.from(
      root.querySelectorAll<SVGTextElement>('.board-coords .board-coord-label--file'),
    );
    expect(fileLabels).toHaveLength(7);
    expect(fileLabels.map((el) => el.textContent)).toEqual([...FILE_LABELS]);
    fileLabels.forEach((el, idx) => {
      expect(el.getAttribute('x')).toBe(String(GRID_AXIS_COORDS[idx]));
      expect(el.getAttribute('y')).toBe('584');
    });

    const arena = root.querySelector<HTMLElement>('.arena');
    expect(arena?.getAttribute('data-coords')).toBe('visible');

    const coordsBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-coords"]');
    expect(coordsBtn).not.toBeNull();
    expect(coordsBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(coordsBtn?.getAttribute('aria-label')).toBe('Show board coordinates');

    coordsBtn?.click();
    expect(onToggleCoordinates).toHaveBeenCalledTimes(1);

    // Focus a board node, then toggle coordinates off — .board-svg identity and focus must remain intact
    const initialSvg = root.querySelector('.board-svg');
    const node0 = root.querySelector<SVGGElement>('[data-node="0"]');
    node0?.focus();
    expect(document.activeElement).toBe(node0);

    renderApp(root, makeView({ game, showCoordinates: false }), callbacks);
    expect(root.querySelector('.board-svg')).toBe(initialSvg);
    expect(document.activeElement).toBe(node0);
    expect(arena?.getAttribute('data-coords')).toBe('hidden');
    expect(coordsBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(root.querySelector('[style]')).toBeNull();
  });

  it('persists board coordinate visibility through bootstrap() and localStorage without replaying animations', () => {
    vi.useFakeTimers();
    const controller = bootstrap(root);
    expect(controller).not.toBeNull();

    const coordsBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-coords"]');
    const arena = root.querySelector<HTMLElement>('.arena');
    expect(coordsBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(arena?.getAttribute('data-coords')).toBe('visible');

    // Play a move and let Machine respond
    const firstNode = root.querySelector<SVGGElement>('[data-node="0"]');
    firstNode?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    vi.advanceTimersByTime(400);

    // Toggle coordinates off — persists to localStorage and keeps the exact same SVG & stone DOM nodes (no animation replay)
    const svgBeforeToggle = root.querySelector('.board-svg');
    const placedStoneBeforeToggle = root.querySelector('.stone-visual--placed');
    expect(placedStoneBeforeToggle).not.toBeNull();
    coordsBtn?.click();
    expect(coordsBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(coordsBtn?.getAttribute('aria-label')).toBe('Show board coordinates');
    expect(arena?.getAttribute('data-coords')).toBe('hidden');
    expect(window.localStorage.getItem(COORDINATES_STORAGE_KEY)).toBe('false');
    expect(root.querySelector('.board-svg')).toBe(svgBeforeToggle);
    expect(root.querySelector('.stone-visual--placed')).toBe(placedStoneBeforeToggle);

    controller?.destroy();

    // Fresh mount restores hidden preference from localStorage and persists toggling back to visible
    document.body.innerHTML = '<main id="app"></main>';
    const freshRoot = document.getElementById('app')!;
    const controller2 = bootstrap(freshRoot);
    const freshCoordsBtn = freshRoot.querySelector<HTMLButtonElement>(
      '[data-action="toggle-coords"]',
    );
    const freshArena = freshRoot.querySelector<HTMLElement>('.arena');
    expect(freshCoordsBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(freshArena?.getAttribute('data-coords')).toBe('hidden');
    expect(freshRoot.querySelector('[style]')).toBeNull();

    freshCoordsBtn?.click();
    expect(freshCoordsBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(freshArena?.getAttribute('data-coords')).toBe('visible');
    expect(window.localStorage.getItem(COORDINATES_STORAGE_KEY)).toBe('true');
    controller2?.destroy();
  });

  it('keeps focus on the Coords toggle button when activated during a Machine turn', () => {
    const callbacks = makeCallbacks();
    const initial = createInitialState();

    // Focus a board node first, then transition to Machine thinking
    renderApp(root, makeView({ game: initial, showCoordinates: true }), callbacks);
    const node0 = root.querySelector<SVGGElement>('[data-node="0"]');
    node0?.focus();
    expect(document.activeElement).toBe(node0);

    renderApp(
      root,
      makeView({ game: initial, isMachineThinking: true, showCoordinates: true }),
      callbacks,
    );

    // User focuses and toggles Coords while Machine is thinking — focus must stay on Coords after Machine replies
    const coordsBtn = root.querySelector<HTMLButtonElement>('[data-action="toggle-coords"]');
    coordsBtn?.focus();
    expect(document.activeElement).toBe(coordsBtn);

    renderApp(
      root,
      makeView({ game: initial, isMachineThinking: true, showCoordinates: false }),
      callbacks,
    );
    expect(document.activeElement).toBe(coordsBtn);
    expect(coordsBtn?.getAttribute('aria-pressed')).toBe('false');

    const nextGame: GameState = {
      ...initial,
      board: initial.board.map((cell, idx) => (idx === 1 ? 'machine' : cell)),
      unplaced: { human: 9, machine: 8 },
    };
    renderApp(
      root,
      makeView({ game: nextGame, isMachineThinking: false, showCoordinates: false }),
      callbacks,
    );
    expect(document.activeElement).toBe(coordsBtn);
  });

  it('renders replay status banner, data-replay framing, read-only nodes, and both-player last-move markers', () => {
    const callbacks = makeCallbacks();
    const initial = createInitialState();
    const humanSlideGame: GameState = {
      ...initial,
      phase: 'moving',
      currentPlayer: 'machine',
      unplaced: { human: 0, machine: 0 },
      board: initial.board.map((cell, idx) => {
        if (idx === 9) return 'human';
        if (idx === 3) return null;
        if (idx === 8 || idx === 10) return 'machine';
        return cell;
      }),
      lastMove: {
        player: 'human',
        action: 'move',
        from: 1,
        to: 9,
        captured: 3,
      },
    };
    const history = [
      {
        ply: 1,
        player: 'human' as const,
        action: 'move' as const,
        from: 1,
        to: 9,
        captured: 3,
        notation: 'd7–d6 ×g4',
      },
      {
        ply: 2,
        player: 'machine' as const,
        action: 'place' as const,
        from: null,
        to: 10,
        captured: null,
        notation: 'g7',
      },
    ];

    // Live mode: Human lastMove markers are NOT rendered
    renderApp(
      root,
      makeView({ game: humanSlideGame, history, replayPly: null, isReplaying: false }),
      callbacks,
    );
    expect(root.querySelector('.arena')?.getAttribute('data-replay')).toBe('live');
    expect(root.querySelector('.machine-move-trail')).toBeNull();
    expect(root.querySelector('.machine-move-dest')).toBeNull();

    // Replay mode at ply 1: shows Human move markers, read-only nodes, and replay status banner
    renderApp(
      root,
      makeView({ game: humanSlideGame, history, replayPly: 1, isReplaying: true }),
      callbacks,
    );
    expect(root.querySelector('.arena')?.getAttribute('data-replay')).toBe('active');
    expect(root.querySelector('.status-dot--replay')).not.toBeNull();
    expect(root.querySelector('.status-banner')?.textContent).toContain(
      'Replay — Move 1 of 2 (You: d7–d6 ×g4)',
    );
    expect(root.querySelector('.status-banner')?.textContent).toContain(
      'Board is read-only — press Live or Esc to return',
    );
    expect(root.querySelector('.machine-move-trail')).not.toBeNull();
    expect(root.querySelector('.machine-move-origin')).not.toBeNull();
    expect(root.querySelector('.machine-move-dest')).not.toBeNull();
    expect(root.querySelector('.machine-capture-ring')).not.toBeNull();
    expect(root.querySelector('.stone-visual--placed')).toBeNull();
    expect(root.querySelector('.animation-layer')).toBeNull();

    // All nodes are strictly read-only during replay
    for (const node of root.querySelectorAll('[data-node]')) {
      expect(node.getAttribute('tabindex')).toBe('-1');
      expect(node.getAttribute('aria-disabled')).toBe('true');
    }
    root.querySelector<SVGGElement>('[data-node="0"]')?.dispatchEvent(new MouseEvent('click'));
    expect(callbacks.onNodeSelect).not.toHaveBeenCalled();

    // Advantage bar reflects the inspected game state
    expect(root.querySelector('.eval-bar')?.getAttribute('aria-valuenow')).toBe(
      String(evaluatePosition(humanSlideGame).humanPercent),
    );

    // Replay at ply 0 shows Start of game banner and hides active Turn badge
    renderApp(
      root,
      makeView({ game: initial, history, replayPly: 0, isReplaying: true }),
      callbacks,
    );
    expect(root.querySelector('.status-banner')?.textContent).toContain(
      'Replay — Start of game (0 of 2)',
    );
    expect(root.querySelector('.player-panel--active')).toBeNull();
    expect(root.querySelector('.legend')?.textContent).toContain('Last move');
    expect(root.querySelector('.legend')?.textContent).not.toContain("Machine's last move");
    expect(root.querySelector('[style]')).toBeNull();
  });

  it('suppresses piece motion animations across replay entry, scrubbing, and exit and clears pending board focus', () => {
    const callbacks = makeCallbacks();
    const animateCalls: unknown[] = [];
    const proto = SVGElement.prototype as unknown as {
      animate?: (
        keyframes: Keyframe[] | PropertyIndexedKeyframes,
        opts?: KeyframeAnimationOptions,
      ) => unknown;
    };
    const originalAnimate = proto.animate;
    proto.animate = vi.fn((keyframes, opts) => {
      animateCalls.push({ keyframes, opts });
      return { onfinish: null, oncancel: null };
    });

    try {
      const s0 = createInitialState();
      const s1: GameState = {
        ...s0,
        board: s0.board.map((cell, idx) => (idx === 1 ? 'human' : cell)),
        currentPlayer: 'machine',
        unplaced: { human: 8, machine: 9 },
        lastMove: { player: 'human', action: 'place', from: null, to: 1, captured: null },
      };
      const s2: GameState = {
        ...s1,
        board: s1.board.map((cell, idx) => (idx === 9 ? 'machine' : cell)),
        currentPlayer: 'human',
        unplaced: { human: 8, machine: 8 },
        lastMove: { player: 'machine', action: 'place', from: null, to: 9, captured: null },
      };
      const s3Slide: GameState = {
        ...s2,
        phase: 'moving',
        board: s2.board.map((cell, idx) => {
          if (idx === 1) return null;
          if (idx === 2) return 'human';
          return cell;
        }),
        lastMove: { player: 'human', action: 'move', from: 1, to: 2, captured: null },
      };
      const history1 = [
        {
          ply: 1,
          player: 'human' as const,
          action: 'place' as const,
          from: null,
          to: 1,
          captured: null,
          notation: 'd7',
        },
      ];
      const history2 = [
        ...history1,
        {
          ply: 2,
          player: 'machine' as const,
          action: 'place' as const,
          from: null,
          to: 9,
          captured: null,
          notation: 'd6',
        },
      ];

      // Start live at s1 with focus on board node 0
      renderApp(root, makeView({ game: s1, history: history1 }), callbacks);
      const node0 = root.querySelector<SVGGElement>('[data-node="0"]');
      node0?.focus();
      expect(document.activeElement).toBe(node0);

      // Enter replay at s0 WITHOUT clicking/focusing any outside button (simulates keyboard ArrowLeft)
      renderApp(
        root,
        makeView({ game: s0, history: history2, replayPly: 0, isReplaying: true }),
        callbacks,
      );
      expect(root.querySelector('.stone-visual--placed')).toBeNull();
      expect(root.querySelector('.animation-layer')).toBeNull();

      // Scrub forward to s1 (place) and s3Slide (slide) during replay -> still zero animations
      renderApp(
        root,
        makeView({ game: s1, history: history2, replayPly: 1, isReplaying: true }),
        callbacks,
      );
      renderApp(
        root,
        makeView({ game: s3Slide, history: history2, replayPly: 1, isReplaying: true }),
        callbacks,
      );
      expect(root.querySelector('.stone-visual--placed')).toBeNull();
      expect(root.querySelector('.animation-layer')).toBeNull();
      expect(animateCalls).toHaveLength(0);

      // Exit replay to s2 (where historyLength jumped 1 -> 2 compared to live, 2 -> 2 from replay)
      renderApp(
        root,
        makeView({ game: s2, history: history2, replayPly: null, isReplaying: false }),
        callbacks,
      );
      expect(root.querySelector('.stone-visual--placed')).toBeNull();
      expect(root.querySelector('.animation-layer')).toBeNull();
      expect(animateCalls).toHaveLength(0);
      // pendingNodeFocus was cleared by entering replay, so focus must NOT snap back to node 0
      expect(document.activeElement).not.toBe(root.querySelector('[data-node="0"]'));
    } finally {
      if (originalAnimate === undefined) {
        delete proto.animate;
      } else {
        proto.animate = originalAnimate;
      }
    }
  });

  it('handles scoped app-root keyboard shortcuts while ignoring inputs, history list, modifiers, and vertical arrows', () => {
    const callbacks = makeCallbacks();
    const history = [
      {
        ply: 1,
        player: 'human' as const,
        action: 'place' as const,
        from: null,
        to: 1,
        captured: null,
        notation: 'd7',
      },
    ];

    // Empty history: ArrowLeft is ignored without preventDefault
    renderApp(root, makeView({ history: [], replayPly: null, isReplaying: false }), callbacks);
    const emptyArrow = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });
    document.dispatchEvent(emptyArrow);
    expect(emptyArrow.defaultPrevented).toBe(false);
    expect(callbacks.onStepReplay).not.toHaveBeenCalled();

    // Live mode: ArrowLeft steps back; ArrowRight/Home/End/Escape/ArrowUp/ArrowDown do not trigger
    renderApp(root, makeView({ history, replayPly: null, isReplaying: false }), callbacks);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledWith(-1);

    for (const key of ['ArrowRight', 'Home', 'End', 'Escape', 'ArrowUp', 'ArrowDown']) {
      const ev = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      document.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(1);
    expect(callbacks.onSelectReplayPly).not.toHaveBeenCalled();
    expect(callbacks.onExitReplay).not.toHaveBeenCalled();

    // Already defaultPrevented event is ignored
    const prevented = new KeyboardEvent('keydown', {
      key: 'ArrowLeft',
      bubbles: true,
      cancelable: true,
    });
    prevented.preventDefault();
    document.dispatchEvent(prevented);
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(1);

    // Modifier keys ignored
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', ctrlKey: true, bubbles: true }),
    );
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', metaKey: true, bubbles: true }),
    );
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true, bubbles: true }),
    );
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(1);

    // Form control target ignored
    const themeSelect = root.querySelector<HTMLSelectElement>('[data-action="theme-select"]')!;
    themeSelect.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(1);

    // Contenteditable target ignored
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    root.appendChild(editable);
    editable.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(1);
    editable.remove();

    // Target inside .history-list ignored by root handler (handled directly by historyPanel)
    const moveBtn = root.querySelector<HTMLButtonElement>('.history-move-btn')!;
    moveBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(2); // only from historyPanel

    // Replay mode: ArrowRight, Home, End, Escape work at root; ArrowUp/ArrowDown ignored
    renderApp(root, makeView({ history, replayPly: 0, isReplaying: true }), callbacks);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenLastCalledWith(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(callbacks.onSelectReplayPly).toHaveBeenLastCalledWith(0);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(callbacks.onExitReplay).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(callbacks.onExitReplay).toHaveBeenCalledTimes(2);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(3);

    // unmountApp immediately detaches document keydown listener even while root stays connected
    unmountApp(root);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(3);

    // Re-mounting after unmountApp binds exactly one keydown listener
    renderApp(root, makeView({ history, replayPly: null, isReplaying: false }), callbacks);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(4);

    // Detaching root auto-disposes & removes shell from cache so re-attaching re-binds cleanly
    root.remove();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(4);
    document.body.appendChild(root);
    renderApp(root, makeView({ history, replayPly: null, isReplaying: false }), callbacks);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(callbacks.onStepReplay).toHaveBeenCalledTimes(5);
  });

  it('wires move history replay, copy, and export end-to-end through bootstrap()', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    const originalClipboard = navigator.clipboard;
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const createObjectURL = vi.fn().mockReturnValue('blob:e2e');
    const revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      value: createObjectURL,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: revokeObjectURL,
      configurable: true,
      writable: true,
    });
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    try {
      const controller = bootstrap(root);
      expect(controller).not.toBeNull();

      // Play ply 1 (human) and ply 2 (machine)
      root.querySelector<SVGGElement>('[data-node="1"]')?.dispatchEvent(new MouseEvent('click'));
      vi.advanceTimersByTime(400);
      expect(controller?.getViewState().history).toHaveLength(2);

      // Click ply 1 button to enter replay, then step via Next/Prev (onStepReplay)
      root.querySelector<HTMLButtonElement>('.history-move-btn[data-ply="1"]')?.click();
      expect(root.querySelector('.arena')?.getAttribute('data-replay')).toBe('active');
      expect(root.querySelector('.status-banner')?.textContent).toContain('Replay — Move 1 of 2');
      expect(root.querySelector('[style]')).toBeNull();

      root.querySelector<HTMLButtonElement>('[data-action="replay-next"]')?.click();
      expect(root.querySelector('.arena')?.getAttribute('data-replay')).toBe('live');
      root.querySelector<HTMLButtonElement>('[data-action="replay-prev"]')?.click();
      expect(root.querySelector('.status-banner')?.textContent).toContain('Replay — Move 1 of 2');

      // Copy full live transcript while replaying
      const copyBtn = root.querySelector<HTMLButtonElement>('[data-action="copy-transcript"]')!;
      copyBtn.click();
      await vi.waitFor(() => {
        expect(writeText).toHaveBeenCalledTimes(1);
        expect(copyBtn.textContent).toBe('Copied');
      });
      expect(writeText.mock.calls[0]?.[0]).toContain("Nine Men's Morris");
      expect(writeText.mock.calls[0]?.[0]).toContain('1. d7 | ');

      // Export transcript
      root.querySelector<HTMLButtonElement>('[data-action="export-transcript"]')?.click();
      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(clickSpy).toHaveBeenCalledTimes(1);

      // Return to live mode via Live button
      root.querySelector<HTMLButtonElement>('[data-action="replay-live"]')?.click();
      expect(root.querySelector('.arena')?.getAttribute('data-replay')).toBe('live');

      // destroy() calls unmountApp: resets active Copy feedback and detaches root keydown listener
      controller?.destroy();
      expect(copyBtn.textContent).toBe('Copy');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      expect(root.querySelector('.arena')?.getAttribute('data-replay')).toBe('live');
    } finally {
      clickSpy.mockRestore();
      Object.defineProperty(navigator, 'clipboard', {
        value: originalClipboard,
        configurable: true,
      });
      Object.defineProperty(URL, 'createObjectURL', {
        value: originalCreateObjectURL,
        configurable: true,
        writable: true,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        value: originalRevokeObjectURL,
        configurable: true,
        writable: true,
      });
    }
  });
});
