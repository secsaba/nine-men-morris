import { ALL_NODES, BOARD_SEGMENTS, NODE_COORDS, NODE_LABELS } from '../engine/board';
import { canPlayerFly, countPiecesOnBoard } from '../engine/rules';
import type { Difficulty, GameState, NodeId, Player } from '../engine/types';

export interface ViewState {
  readonly game: GameState;
  readonly difficulty: Difficulty;
  readonly selectedNode: NodeId | null;
  readonly legalDestinations: readonly NodeId[];
  readonly capturableNodes: readonly NodeId[];
  readonly isMachineThinking: boolean;
}

export interface RendererCallbacks {
  readonly onNodeSelect: (node: NodeId) => void;
  readonly onDifficultyChange: (difficulty: Difficulty) => void;
  readonly onNewGame: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Readonly<Record<string, string | number>> = {},
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

function getStatusText(view: ViewState): {
  readonly primary: string;
  readonly hint: string;
  readonly dotClass: string;
} {
  const { game, isMachineThinking } = view;

  if (game.result !== null) {
    if (game.result.kind === 'draw') {
      const reason =
        game.result.reason === 'threefold-repetition'
          ? 'Threefold position repetition'
          : '50 moves without a capture';
      return {
        primary: 'Game Over — Draw',
        hint: reason,
        dotClass: 'status-dot--over',
      };
    }
    const winnerLabel = game.result.winner === 'human' ? 'You win!' : 'Machine wins';
    const reason =
      game.result.reason === 'insufficient-pieces'
        ? 'Opponent reduced to 2 pieces'
        : 'Opponent has no legal moves';
    return {
      primary: `Game Over — ${winnerLabel}`,
      hint: reason,
      dotClass: 'status-dot--over',
    };
  }

  if (isMachineThinking || game.currentPlayer === 'machine') {
    return {
      primary: 'Machine is thinking…',
      hint:
        game.phase === 'placing'
          ? 'Placing phase'
          : canPlayerFly(game, 'machine')
            ? 'Machine can fly'
            : 'Moving phase',
      dotClass: 'status-dot--machine',
    };
  }

  if (game.pendingCapture) {
    return {
      primary: 'Mill formed! Remove a Machine piece',
      hint: 'Click any highlighted dark stone',
      dotClass: 'status-dot--capture',
    };
  }

  if (game.phase === 'placing') {
    return {
      primary: 'Your turn — place a piece',
      hint: `${game.unplaced.human} remaining to place`,
      dotClass: 'status-dot--human',
    };
  }

  const flying = canPlayerFly(game, 'human');
  if (view.selectedNode !== null) {
    return {
      primary: flying
        ? 'Your turn — fly to any highlighted spot'
        : 'Your turn — choose a highlighted destination',
      hint: 'Click a green spot to move, or click your stone again to cancel',
      dotClass: 'status-dot--human',
    };
  }

  return {
    primary: flying ? 'Your turn — select a piece to fly' : 'Your turn — select a piece to move',
    hint: flying ? '3 pieces left: you may jump to any empty spot' : 'Slide along any board line',
    dotClass: 'status-dot--human',
  };
}

function renderTrayStones(count: number, stoneClass: string, emptyLabel: string): HTMLElement {
  const container = document.createElement('div');
  container.className = 'tray-pieces';
  if (count === 0) {
    const empty = document.createElement('span');
    empty.className = 'tray-empty';
    empty.textContent = emptyLabel;
    container.appendChild(empty);
    return container;
  }

  for (let i = 0; i < count; i++) {
    const stone = document.createElement('span');
    stone.className = `mini-stone ${stoneClass}`;
    stone.setAttribute('aria-hidden', 'true');
    container.appendChild(stone);
  }
  return container;
}

function renderPlayerPanel(view: ViewState, player: Player): HTMLElement {
  const { game } = view;
  const isHuman = player === 'human';
  const isActive = game.phase !== 'gameOver' && game.currentPlayer === player;
  const onBoard = countPiecesOnBoard(game.board, player);
  const remainingToPlace = game.unplaced[player];
  const takenCount = game.captured[player];

  const panel = document.createElement('section');
  panel.className = `player-panel player-panel--${player}${isActive ? ' player-panel--active' : ''}`;
  panel.setAttribute('aria-label', isHuman ? 'Your pieces' : 'Machine pieces');

  // Header
  const header = document.createElement('div');
  header.className = 'player-header';

  const identity = document.createElement('div');
  identity.className = 'player-identity';
  const dot = document.createElement('span');
  dot.className = `mini-stone ${isHuman ? 'mini-stone--human' : 'mini-stone--machine'}`;
  dot.setAttribute('aria-hidden', 'true');
  const name = document.createElement('span');
  name.textContent = isHuman ? 'You' : 'Machine';
  identity.append(dot, name);

  const badge = document.createElement('span');
  badge.className = `turn-badge${isActive ? '' : ' turn-badge--idle'}`;
  badge.textContent = isActive ? 'Turn' : 'Wait';

  header.append(identity, badge);
  panel.appendChild(header);

  // Remaining to place
  const remainingSection = document.createElement('div');
  remainingSection.className = 'tray-section';
  const remLabel = document.createElement('div');
  remLabel.className = 'tray-label-row';
  const remTitle = document.createElement('span');
  remTitle.textContent = 'To Place';
  const remCount = document.createElement('span');
  remCount.className = 'tray-count';
  remCount.textContent = String(remainingToPlace);
  remLabel.append(remTitle, remCount);
  remainingSection.append(
    remLabel,
    renderTrayStones(
      remainingToPlace,
      isHuman ? 'mini-stone--human' : 'mini-stone--machine',
      'All placed',
    ),
  );
  panel.appendChild(remainingSection);

  // Taken / captured pieces (opponent's stones captured by this player)
  const takenSection = document.createElement('div');
  takenSection.className = 'tray-section';
  const takenLabel = document.createElement('div');
  takenLabel.className = 'tray-label-row';
  const takenTitle = document.createElement('span');
  takenTitle.textContent = 'Taken';
  const takenCountEl = document.createElement('span');
  takenCountEl.className = 'tray-count';
  takenCountEl.textContent = String(takenCount);
  takenLabel.append(takenTitle, takenCountEl);
  takenSection.append(
    takenLabel,
    renderTrayStones(
      takenCount,
      isHuman ? 'mini-stone--machine mini-stone--taken' : 'mini-stone--human mini-stone--taken',
      'None yet',
    ),
  );
  panel.appendChild(takenSection);

  // On-board count
  const stat = document.createElement('div');
  stat.className = 'panel-stat';
  const flyingNote = canPlayerFly(game, player) ? ' (Flying)' : '';
  const statLabel = document.createElement('span');
  statLabel.textContent = 'On board';
  const statValue = document.createElement('strong');
  statValue.textContent = `${onBoard}${flyingNote}`;
  stat.append(statLabel, statValue);
  panel.appendChild(stat);

  return panel;
}

function isNodeInteractive(view: ViewState, node: NodeId): boolean {
  const { game, isMachineThinking, legalDestinations, capturableNodes } = view;
  if (game.phase === 'gameOver' || isMachineThinking || game.currentPlayer !== 'human') {
    return false;
  }
  if (game.pendingCapture) {
    return capturableNodes.includes(node);
  }
  if (game.phase === 'placing') {
    return game.board[node] === null;
  }
  return game.board[node] === 'human' || legalDestinations.includes(node);
}

function renderBoardSvg(view: ViewState, onNodeSelect: (node: NodeId) => void): SVGSVGElement {
  const { game, selectedNode, legalDestinations, capturableNodes } = view;
  const svg = svgEl('svg', {
    viewBox: '0 0 600 600',
    class: 'board-svg',
    role: 'group',
    'aria-label': "Nine Men's Morris board",
  });

  // 1. Board lines
  const linesGroup = svgEl('g', { 'aria-hidden': 'true' });
  for (const [a, b] of BOARD_SEGMENTS) {
    const p1 = NODE_COORDS[a]!;
    const p2 = NODE_COORDS[b]!;
    linesGroup.appendChild(
      svgEl('line', {
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        class: 'board-line',
      }),
    );
  }
  svg.appendChild(linesGroup);

  // 2. Machine last-move trail & origin/capture markers (rendered beneath pieces)
  const lastMove = game.lastMove;
  if (lastMove !== null && lastMove.player === 'machine') {
    const markerGroup = svgEl('g', { 'aria-hidden': 'true' });
    if (lastMove.from !== null) {
      const fromPt = NODE_COORDS[lastMove.from]!;
      const toPt = NODE_COORDS[lastMove.to]!;
      markerGroup.appendChild(
        svgEl('line', {
          x1: fromPt.x,
          y1: fromPt.y,
          x2: toPt.x,
          y2: toPt.y,
          class: 'machine-move-trail',
        }),
      );
      markerGroup.appendChild(
        svgEl('circle', {
          cx: fromPt.x,
          cy: fromPt.y,
          r: 16,
          class: 'machine-move-origin',
        }),
      );
    }
    if (lastMove.captured !== null && game.board[lastMove.captured] === null) {
      const capPt = NODE_COORDS[lastMove.captured]!;
      markerGroup.appendChild(
        svgEl('circle', {
          cx: capPt.x,
          cy: capPt.y,
          r: 17,
          class: 'machine-capture-ring',
        }),
      );
      const d = 7;
      markerGroup.appendChild(
        svgEl('line', {
          x1: capPt.x - d,
          y1: capPt.y - d,
          x2: capPt.x + d,
          y2: capPt.y + d,
          class: 'machine-capture-mark',
        }),
      );
      markerGroup.appendChild(
        svgEl('line', {
          x1: capPt.x + d,
          y1: capPt.y - d,
          x2: capPt.x - d,
          y2: capPt.y + d,
          class: 'machine-capture-mark',
        }),
      );
    }
    svg.appendChild(markerGroup);
  }

  // 3. Intersections & pieces
  const legalSet = new Set<NodeId>(legalDestinations);
  const captureSet = new Set<NodeId>(capturableNodes);

  for (const node of ALL_NODES) {
    const pt = NODE_COORDS[node]!;
    const cell = game.board[node] ?? null;
    const interactive = isNodeInteractive(view, node);
    const isLegalDest = legalSet.has(node);
    const isCapturable = captureSet.has(node);
    const isSelected = selectedNode === node;
    const isMachineDest =
      lastMove !== null &&
      lastMove.player === 'machine' &&
      lastMove.to === node &&
      cell === 'machine';

    const labelParts = [`Intersection ${NODE_LABELS[node] ?? node}`];
    if (cell === 'human') labelParts.push('your piece');
    else if (cell === 'machine') labelParts.push('machine piece');
    else labelParts.push('empty');
    if (isSelected) labelParts.push('selected');
    if (isLegalDest) labelParts.push('legal destination');
    if (isCapturable) labelParts.push('capturable');

    const group = svgEl('g', {
      class: `node-group${interactive ? ' node-group--interactive' : ''}`,
      role: 'button',
      tabindex: interactive ? 0 : -1,
      'aria-label': labelParts.join(', '),
      'data-node': node,
    });

    // Focus ring
    group.appendChild(
      svgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: 29,
        class: 'node-focus-ring',
      }),
    );

    // Base dot for empty intersection
    if (cell === null) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 7,
          class: 'node-dot',
        }),
      );
    }

    // Legal destination highlight
    if (isLegalDest) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 18,
          class: 'highlight-legal-ring',
        }),
      );
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 6,
          class: 'highlight-legal-core',
        }),
      );
    }

    // Machine last-move destination highlight
    if (isMachineDest) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 26,
          class: 'machine-move-dest',
        }),
      );
    }

    // Selected piece halo
    if (isSelected) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 26,
          class: 'highlight-selected-ring',
        }),
      );
    }

    // Capturable opponent highlight
    if (isCapturable) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 26,
          class: 'highlight-capture-ring',
        }),
      );
    }

    // Piece stone
    if (cell !== null) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 20,
          class: cell === 'human' ? 'stone-human' : 'stone-machine',
        }),
      );
      group.appendChild(
        svgEl('circle', {
          cx: pt.x - 6,
          cy: pt.y - 6,
          r: 5,
          class: 'stone-shine',
        }),
      );
    }

    // Generous invisible hit area for touch & mouse
    group.appendChild(
      svgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: 28,
        class: 'node-hit',
      }),
    );

    if (interactive) {
      group.addEventListener('click', () => onNodeSelect(node));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onNodeSelect(node);
        }
      });
    }

    svg.appendChild(group);
  }

  return svg;
}

function captureFocusSelector(root: HTMLElement): string | null {
  const active = document.activeElement;
  if (!(active instanceof Element) || !root.contains(active)) {
    return null;
  }
  const nodeAttr = active.getAttribute('data-node');
  if (nodeAttr !== null) {
    return `[data-node="${nodeAttr}"]`;
  }
  const diffAttr = active.getAttribute('data-difficulty');
  if (diffAttr !== null) {
    return `[data-difficulty="${diffAttr}"]`;
  }
  const actionAttr = active.getAttribute('data-action');
  if (actionAttr !== null) {
    return `[data-action="${actionAttr}"]`;
  }
  return null;
}

function createLegendItem(swatchClass: string, text: string): HTMLElement {
  const item = document.createElement('span');
  item.className = 'legend-item';
  const swatch = document.createElement('span');
  swatch.className = `legend-swatch ${swatchClass}`;
  swatch.setAttribute('aria-hidden', 'true');
  item.append(swatch, document.createTextNode(text));
  return item;
}

export function renderApp(root: HTMLElement, view: ViewState, callbacks: RendererCallbacks): void {
  const focusSelector = captureFocusSelector(root);
  root.replaceChildren();

  // Top bar
  const topBar = document.createElement('header');
  topBar.className = 'top-bar';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'title-group';
  const title = document.createElement('h1');
  title.className = 'game-title';
  title.textContent = "Nine Men's Morris";
  const subtitle = document.createElement('p');
  subtitle.className = 'game-subtitle';
  subtitle.textContent = 'Form mills of three to capture your opponent’s stones';
  titleGroup.append(title, subtitle);

  const controls = document.createElement('div');
  controls.className = 'controls-group';

  const diffGroup = document.createElement('div');
  diffGroup.className = 'difficulty-group';
  diffGroup.setAttribute('role', 'group');
  diffGroup.setAttribute('aria-label', 'Machine difficulty');

  const levels: readonly { readonly id: Difficulty; readonly label: string }[] = [
    { id: 'easy', label: 'Easy' },
    { id: 'medium', label: 'Medium' },
    { id: 'hard', label: 'Hard' },
  ];
  for (const level of levels) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn';
    btn.textContent = level.label;
    btn.setAttribute('data-difficulty', level.id);
    btn.setAttribute('aria-pressed', String(view.difficulty === level.id));
    btn.addEventListener('click', () => callbacks.onDifficultyChange(level.id));
    diffGroup.appendChild(btn);
  }

  const newGameBtn = document.createElement('button');
  newGameBtn.type = 'button';
  newGameBtn.className = 'new-game-btn';
  newGameBtn.textContent = 'New Game';
  newGameBtn.setAttribute('data-action', 'new-game');
  newGameBtn.addEventListener('click', () => callbacks.onNewGame());

  controls.append(diffGroup, newGameBtn);
  topBar.append(titleGroup, controls);

  // Status banner
  const status = getStatusText(view);
  const banner = document.createElement('div');
  banner.className = 'status-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');

  const statusMain = document.createElement('div');
  statusMain.className = 'status-main';
  const statusDot = document.createElement('span');
  statusDot.className = `status-dot ${status.dotClass}`;
  statusDot.setAttribute('aria-hidden', 'true');
  const statusLabel = document.createElement('span');
  statusLabel.textContent = status.primary;
  statusMain.append(statusDot, statusLabel);

  const statusHint = document.createElement('span');
  statusHint.className = 'status-hint';
  statusHint.textContent = status.hint;
  banner.append(statusMain, statusHint);

  // Arena
  const arena = document.createElement('div');
  arena.className = 'arena';

  const humanPanel = renderPlayerPanel(view, 'human');
  const boardCard = document.createElement('div');
  boardCard.className = 'board-card';
  boardCard.appendChild(renderBoardSvg(view, callbacks.onNodeSelect));
  const machinePanel = renderPlayerPanel(view, 'machine');

  arena.append(humanPanel, boardCard, machinePanel);

  // Compact legend
  const legend = document.createElement('footer');
  legend.className = 'legend';
  legend.append(
    createLegendItem('legend-swatch--selected', 'Selected piece'),
    createLegendItem('legend-swatch--legal', 'Possible moves'),
    createLegendItem('legend-swatch--machine', "Machine's last move"),
    createLegendItem('legend-swatch--capture', 'Capturable / taken'),
  );

  root.append(topBar, banner, arena, legend);

  if (focusSelector !== null) {
    const target = root.querySelector(focusSelector);
    if (target instanceof HTMLElement || target instanceof SVGElement) {
      if (target.getAttribute('tabindex') !== '-1') {
        target.focus();
      } else {
        const fallback = root.querySelector<HTMLElement | SVGElement>(
          '.node-group--interactive[tabindex="0"]',
        );
        fallback?.focus();
      }
    }
  }
}
