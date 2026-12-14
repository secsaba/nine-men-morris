import { ALL_NODES, BOARD_SEGMENTS, NODE_COORDS, NODE_LABELS, type Mill } from '../engine/board';
import { canPlayerFly, countPiecesOnBoard, getMillsAtNode } from '../engine/rules';
import type {
  Cell,
  Difficulty,
  GameState,
  HistoryEntry,
  LastMove,
  NodeId,
  Player,
  Point,
} from '../engine/types';
import { renderHistoryPanel } from './historyPanel';
import { isThemeId, THEMES, type ThemeId } from './theme';

export interface ViewState {
  readonly game: GameState;
  readonly difficulty: Difficulty;
  readonly firstPlayer: Player;
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly selectedNode: NodeId | null;
  readonly legalDestinations: readonly NodeId[];
  readonly capturableNodes: readonly NodeId[];
  readonly isMachineThinking: boolean;
  readonly canUndo: boolean;
  readonly history: readonly HistoryEntry[];
}

export interface RendererCallbacks {
  readonly onNodeSelect: (node: NodeId) => void;
  readonly onDifficultyChange: (difficulty: Difficulty) => void;
  readonly onFirstPlayerChange: (player: Player) => void;
  readonly onThemeChange: (theme: ThemeId) => void;
  readonly onToggleMute: () => void;
  readonly onUndo: () => void;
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
    let hint = 'Moving phase';
    if (game.phase === 'placing') {
      hint = 'Placing phase';
    } else if (canPlayerFly(game, 'machine')) {
      hint = 'Machine can fly';
    }
    return {
      primary: 'Machine is thinking…',
      hint,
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

function createTraySection(
  label: string,
  count: number,
  stoneClass: string,
  emptyLabel: string,
): HTMLElement {
  const section = document.createElement('div');
  section.className = 'tray-section';

  const labelRow = document.createElement('div');
  labelRow.className = 'tray-label-row';
  const titleEl = document.createElement('span');
  titleEl.textContent = label;
  const countEl = document.createElement('span');
  countEl.className = 'tray-count';
  countEl.textContent = String(count);
  labelRow.append(titleEl, countEl);

  section.append(labelRow, renderTrayStones(count, stoneClass, emptyLabel));
  return section;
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
  panel.append(
    header,
    createTraySection(
      'To Place',
      remainingToPlace,
      isHuman ? 'mini-stone--human' : 'mini-stone--machine',
      'All placed',
    ),
    createTraySection(
      'Taken',
      takenCount,
      isHuman ? 'mini-stone--machine mini-stone--taken' : 'mini-stone--human mini-stone--taken',
      'None yet',
    ),
  );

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

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)')?.matches ?? false;
}

type MoveTransition =
  | { readonly kind: 'place'; readonly to: NodeId; readonly player: Player }
  | { readonly kind: 'slide'; readonly from: NodeId; readonly to: NodeId; readonly player: Player }
  | { readonly kind: 'fly'; readonly from: NodeId; readonly to: NodeId; readonly player: Player }
  | { readonly kind: 'capture'; readonly node: NodeId; readonly player: Player };

function createStoneVisual(pt: Point, player: Player, extraClass = ''): SVGGElement {
  const stoneGroup = svgEl('g', {
    class: extraClass ? `stone-visual ${extraClass}` : 'stone-visual',
  });
  stoneGroup.appendChild(
    svgEl('circle', {
      cx: pt.x,
      cy: pt.y,
      r: 20,
      class: player === 'human' ? 'stone-human' : 'stone-machine',
    }),
  );
  stoneGroup.appendChild(
    svgEl('circle', {
      cx: pt.x - 6,
      cy: pt.y - 6,
      r: 5,
      class: 'stone-shine',
    }),
  );
  return stoneGroup;
}

function createAnimationLayer(): SVGGElement {
  return svgEl('g', { class: 'animation-layer', 'aria-hidden': 'true' });
}

function attachMoveAnimationLayer(
  svg: SVGSVGElement,
  transition: MoveTransition,
  destStoneVisual: SVGGElement | null,
): (() => void) | null {
  if (transition.kind === 'capture') {
    const animationLayer = createAnimationLayer();
    const ghost = svgEl('g', { class: 'capture-ghost' });
    ghost.appendChild(createStoneVisual(NODE_COORDS[transition.node]!, transition.player));
    ghost.addEventListener('animationend', () => animationLayer.remove(), { once: true });
    animationLayer.appendChild(ghost);
    svg.appendChild(animationLayer);
    return null;
  }

  if ((transition.kind !== 'slide' && transition.kind !== 'fly') || destStoneVisual === null) {
    return null;
  }

  const isFly = transition.kind === 'fly';
  const ghost = svgEl('g', {
    class: isFly ? 'moving-stone-ghost moving-stone-ghost--flying' : 'moving-stone-ghost',
  });
  if (typeof ghost.animate !== 'function') {
    return null;
  }

  const fromPt = NODE_COORDS[transition.from]!;
  const toPt = NODE_COORDS[transition.to]!;
  const animationLayer = createAnimationLayer();
  ghost.appendChild(createStoneVisual(toPt, transition.player));
  animationLayer.appendChild(ghost);
  svg.appendChild(animationLayer);

  destStoneVisual.classList.add('stone-visual--animating');

  const dx = fromPt.x - toPt.x;
  const dy = fromPt.y - toPt.y;
  const keyframes: Keyframe[] = isFly
    ? [
        { transform: `translate(${dx}px, ${dy}px) scale(1)` },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) scale(1.18)`, offset: 0.45 },
        { transform: 'translate(0px, 0px) scale(1)' },
      ]
    : [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'translate(0px, 0px)' }];
  const options: KeyframeAnimationOptions = isFly
    ? { duration: 320, easing: 'cubic-bezier(0.25, 0.8, 0.25, 1)', fill: 'forwards' }
    : { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', fill: 'forwards' };

  return (): void => {
    const anim = ghost.animate(keyframes, options);
    const finish = (): void => {
      animationLayer.remove();
      destStoneVisual.classList.remove('stone-visual--animating');
    };
    anim.onfinish = finish;
    anim.oncancel = finish;
  };
}

function renderMillHighlights(mills: readonly Mill[]): SVGGElement {
  const group = svgEl('g', { class: 'mill-highlights', 'aria-hidden': 'true' });
  for (const [start, , end] of mills) {
    const p1 = NODE_COORDS[start]!;
    const p2 = NODE_COORDS[end]!;
    group.appendChild(
      svgEl('line', {
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        class: 'mill-highlight-glow',
      }),
    );
    group.appendChild(
      svgEl('line', {
        x1: p1.x,
        y1: p1.y,
        x2: p2.x,
        y2: p2.y,
        class: 'mill-highlight-line',
      }),
    );
  }
  return group;
}

function renderMachineMoveMarkers(lastMove: LastMove, board: readonly Cell[]): SVGGElement {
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

  if (lastMove.captured !== null && board[lastMove.captured] === null) {
    const capPt = NODE_COORDS[lastMove.captured]!;
    markerGroup.appendChild(
      svgEl('circle', {
        cx: capPt.x,
        cy: capPt.y,
        r: 17,
        class: 'machine-capture-ring',
      }),
    );
    const offset = 7;
    markerGroup.appendChild(
      svgEl('line', {
        x1: capPt.x - offset,
        y1: capPt.y - offset,
        x2: capPt.x + offset,
        y2: capPt.y + offset,
        class: 'machine-capture-mark',
      }),
    );
    markerGroup.appendChild(
      svgEl('line', {
        x1: capPt.x + offset,
        y1: capPt.y - offset,
        x2: capPt.x - offset,
        y2: capPt.y + offset,
        class: 'machine-capture-mark',
      }),
    );
  }

  return markerGroup;
}

function renderBoardSvg(
  view: ViewState,
  onNodeSelect: (node: NodeId) => void,
  transition: MoveTransition | null,
): { readonly svg: SVGSVGElement; readonly startAnimation: (() => void) | null } {
  const { game, selectedNode, legalDestinations, capturableNodes } = view;
  const reducedMotion = prefersReducedMotion();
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

  // 2. Newly formed mill highlights (rendered beneath markers and pieces)
  const lastMove = game.lastMove;
  const formedMills =
    lastMove !== null ? getMillsAtNode(game.board, lastMove.to, lastMove.player) : [];
  if (formedMills.length > 0) {
    svg.appendChild(renderMillHighlights(formedMills));
  }

  // 3. Machine last-move trail & origin/capture markers (rendered beneath pieces)
  if (lastMove !== null && lastMove.player === 'machine') {
    svg.appendChild(renderMachineMoveMarkers(lastMove, game.board));
  }

  // 4. Intersections & pieces
  const legalSet = new Set<NodeId>(legalDestinations);
  const captureSet = new Set<NodeId>(capturableNodes);
  const millNodeSet = new Set<NodeId>(formedMills.flat());
  let destStoneVisual: SVGGElement | null = null;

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
      'aria-disabled': interactive ? 'false' : 'true',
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

    // Newly formed mill stone halo
    if (cell !== null && millNodeSet.has(node)) {
      group.appendChild(
        svgEl('circle', {
          cx: pt.x,
          cy: pt.y,
          r: 26,
          class: 'mill-stone-halo',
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
      const isPlaced = !reducedMotion && transition?.kind === 'place' && transition.to === node;
      const stoneVisual = createStoneVisual(pt, cell, isPlaced ? 'stone-visual--placed' : '');
      if (
        !reducedMotion &&
        (transition?.kind === 'slide' || transition?.kind === 'fly') &&
        transition.to === node
      ) {
        destStoneVisual = stoneVisual;
      }
      group.appendChild(stoneVisual);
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

  // 5. Top-level animation layer for transient moving/captured stones (above nodes, preserves Tab order)
  const startAnimation =
    !reducedMotion && transition !== null
      ? attachMoveAnimationLayer(svg, transition, destStoneVisual)
      : null;

  return { svg, startAnimation };
}

interface ArenaSnapshot {
  readonly game: GameState;
  readonly historyLength: number;
  readonly selectedNode: NodeId | null;
  readonly legalDestinations: readonly NodeId[];
  readonly capturableNodes: readonly NodeId[];
  readonly isMachineThinking: boolean;
}

function detectMoveTransition(prev: ArenaSnapshot | null, view: ViewState): MoveTransition | null {
  if (prev === null || prev.game === view.game || view.game.lastMove === null) {
    return null;
  }

  const last = view.game.lastMove;
  const nextLen = view.history.length;

  if (
    prev.game.pendingCapture &&
    !view.game.pendingCapture &&
    nextLen === prev.historyLength &&
    last.captured !== null &&
    view.game.board[last.captured] === null
  ) {
    const capturedOwner = prev.game.board[last.captured] ?? null;
    if (capturedOwner !== null) {
      return { kind: 'capture', node: last.captured, player: capturedOwner };
    }
  }

  if (nextLen === prev.historyLength + 1 && last.captured === null) {
    if (last.action === 'place') {
      return { kind: 'place', to: last.to, player: last.player };
    }
    if (last.action === 'move' && last.from !== null) {
      return { kind: 'slide', from: last.from, to: last.to, player: last.player };
    }
    if (last.action === 'fly' && last.from !== null) {
      return { kind: 'fly', from: last.from, to: last.to, player: last.player };
    }
  }

  return null;
}

interface AppShell {
  readonly diffButtons: ReadonlyMap<Difficulty, HTMLButtonElement>;
  readonly firstPlayerButtons: ReadonlyMap<Player, HTMLButtonElement>;
  readonly themeSelect: HTMLSelectElement;
  readonly muteButton: HTMLButtonElement;
  readonly muteLabel: HTMLSpanElement;
  readonly undoButton: HTMLButtonElement;
  readonly statusDot: HTMLSpanElement;
  readonly statusLabel: HTMLSpanElement;
  readonly statusHint: HTMLSpanElement;
  readonly arena: HTMLDivElement;
  readonly historyPanel: HTMLElement;
  lastArena: ArenaSnapshot | null;
  lastHistory: readonly HistoryEntry[] | null;
  lastStartingPlayer: Player | null;
  callbacks: RendererCallbacks;
  pendingNodeFocus: string | null;
}

function sameNodeList(a: readonly NodeId[], b: readonly NodeId[]): boolean {
  return a.length === b.length && a.every((node, index) => node === b[index]);
}

function isSameArena(prev: ArenaSnapshot | null, view: ViewState): boolean {
  return (
    prev !== null &&
    prev.game === view.game &&
    prev.selectedNode === view.selectedNode &&
    prev.isMachineThinking === view.isMachineThinking &&
    sameNodeList(prev.legalDestinations, view.legalDestinations) &&
    sameNodeList(prev.capturableNodes, view.capturableNodes)
  );
}

const SHELL_CACHE = new WeakMap<HTMLElement, AppShell>();

function escapeCssValue(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, '\\$&');
}

function isOutsideArenaElement(el: unknown, arena: HTMLElement): boolean {
  return (
    el instanceof Element &&
    el !== document.body &&
    el !== document.documentElement &&
    !arena.contains(el)
  );
}

function isFocusOutsideArena(arena: HTMLElement): boolean {
  return isOutsideArenaElement(document.activeElement, arena);
}

function captureNodeFocusSelector(arena: HTMLElement): string | null {
  const active = document.activeElement;
  if (!(active instanceof Element) || !arena.contains(active)) {
    return null;
  }
  const nodeAttr = active.getAttribute('data-node');
  if (nodeAttr !== null) {
    return `[data-node="${escapeCssValue(nodeAttr)}"]`;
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

function restoreBoardFocus(shell: AppShell, view: ViewState): void {
  if (shell.pendingNodeFocus === null || view.isMachineThinking || view.game.phase === 'gameOver') {
    return;
  }

  const target = shell.arena.querySelector(shell.pendingNodeFocus);
  if (
    (target instanceof HTMLElement || target instanceof SVGElement) &&
    target.getAttribute('tabindex') !== '-1'
  ) {
    target.focus();
    shell.pendingNodeFocus = null;
    return;
  }

  const fallback = shell.arena.querySelector<HTMLElement | SVGElement>(
    '.node-group--interactive[tabindex="0"]',
  );
  if (fallback) {
    fallback.focus();
    shell.pendingNodeFocus = null;
  }
}

function createThemeControl(onThemeChange: (theme: ThemeId) => void): {
  readonly group: HTMLDivElement;
  readonly select: HTMLSelectElement;
} {
  const group = document.createElement('div');
  group.className = 'theme-group';

  const label = document.createElement('label');
  label.className = 'control-label';
  label.htmlFor = 'theme-select';
  label.textContent = 'Theme';

  const select = document.createElement('select');
  select.id = 'theme-select';
  select.className = 'theme-select';
  select.setAttribute('data-action', 'theme-select');
  for (const themeOption of THEMES) {
    const option = document.createElement('option');
    option.value = themeOption.id;
    option.textContent = themeOption.label;
    select.appendChild(option);
  }
  select.addEventListener('change', () => {
    if (isThemeId(select.value)) {
      onThemeChange(select.value);
    }
  });

  group.append(label, select);
  return { group, select };
}

function createMuteButton(onToggleMute: () => void): {
  readonly button: HTMLButtonElement;
  readonly label: HTMLSpanElement;
} {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'mute-btn';
  button.setAttribute('data-action', 'toggle-mute');
  button.setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-label', 'Mute sound effects');

  const icon = svgEl('svg', {
    class: 'mute-icon',
    viewBox: '0 0 24 24',
    width: 15,
    height: 15,
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': 'true',
  });
  icon.appendChild(svgEl('polygon', { points: '11 5 6 9 2 9 2 15 6 15 11 19 11 5' }));

  const waves = svgEl('g', { class: 'mute-icon-waves' });
  waves.appendChild(svgEl('path', { d: 'M15.5 8.5a5 5 0 0 1 0 7' }));
  waves.appendChild(svgEl('path', { d: 'M18.8 5.2a9 9 0 0 1 0 13.6' }));
  icon.appendChild(waves);

  const slash = svgEl('g', { class: 'mute-icon-slash' });
  slash.appendChild(svgEl('line', { x1: 22, y1: 9, x2: 16, y2: 15 }));
  slash.appendChild(svgEl('line', { x1: 16, y1: 9, x2: 22, y2: 15 }));
  icon.appendChild(slash);

  const label = document.createElement('span');
  label.className = 'mute-label';
  label.textContent = 'Sound';

  button.append(icon, label);
  button.addEventListener('click', () => onToggleMute());
  return { button, label };
}

function mountShell(root: HTMLElement, callbacks: RendererCallbacks): AppShell {
  root.replaceChildren();

  const topBar = document.createElement('header');
  topBar.className = 'top-bar';

  const titleGroup = document.createElement('div');
  titleGroup.className = 'title-group';
  const title = document.createElement('h1');
  title.className = 'game-title';
  title.textContent = "Nine Men's Morris";
  const subtitle = document.createElement('p');
  subtitle.className = 'game-subtitle';
  subtitle.textContent = "Form mills of three to capture your opponent's stones";
  titleGroup.append(title, subtitle);

  const controls = document.createElement('div');
  controls.className = 'controls-group';

  const diffGroup = document.createElement('div');
  diffGroup.className = 'difficulty-group';
  diffGroup.setAttribute('role', 'group');
  diffGroup.setAttribute('aria-label', 'Machine difficulty');

  const diffButtons = new Map<Difficulty, HTMLButtonElement>();
  const firstPlayerButtons = new Map<Player, HTMLButtonElement>();
  const levels: readonly { readonly id: Difficulty; readonly label: string }[] = [
    { id: 'easy', label: 'Easy' },
    { id: 'medium', label: 'Medium' },
    { id: 'hard', label: 'Hard' },
  ];

  const { group: themeGroup, select: themeSelect } = createThemeControl((theme) =>
    shell.callbacks.onThemeChange(theme),
  );

  const { button: muteButton, label: muteLabel } = createMuteButton(() =>
    shell.callbacks.onToggleMute(),
  );

  const undoButton = document.createElement('button');
  undoButton.type = 'button';
  undoButton.className = 'undo-btn';
  undoButton.textContent = 'Undo';
  undoButton.setAttribute('data-action', 'undo');

  const historyPanel = document.createElement('section');
  historyPanel.className = 'history-panel';
  historyPanel.setAttribute('aria-label', 'Move history');

  const shell: AppShell = {
    diffButtons,
    firstPlayerButtons,
    themeSelect,
    muteButton,
    muteLabel,
    undoButton,
    statusDot: document.createElement('span'),
    statusLabel: document.createElement('span'),
    statusHint: document.createElement('span'),
    arena: document.createElement('div'),
    historyPanel,
    lastArena: null,
    lastHistory: null,
    lastStartingPlayer: null,
    callbacks,
    pendingNodeFocus: null,
  };

  undoButton.addEventListener('click', () => shell.callbacks.onUndo());

  for (const level of levels) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'diff-btn';
    btn.textContent = level.label;
    btn.setAttribute('data-difficulty', level.id);
    btn.addEventListener('click', () => shell.callbacks.onDifficultyChange(level.id));
    diffButtons.set(level.id, btn);
    diffGroup.appendChild(btn);
  }

  const firstPlayerGroup = document.createElement('div');
  firstPlayerGroup.className = 'first-player-group';
  firstPlayerGroup.setAttribute('role', 'group');
  firstPlayerGroup.setAttribute('aria-label', 'First player');

  const firstLabel = document.createElement('span');
  firstLabel.className = 'control-label';
  firstLabel.textContent = 'First';
  firstLabel.setAttribute('aria-hidden', 'true');
  firstPlayerGroup.appendChild(firstLabel);

  const firstOptions: readonly { readonly id: Player; readonly label: string }[] = [
    { id: 'human', label: 'You' },
    { id: 'machine', label: 'Machine' },
  ];

  for (const option of firstOptions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'first-player-btn';
    btn.textContent = option.label;
    btn.setAttribute('data-first-player', option.id);
    btn.addEventListener('click', () => shell.callbacks.onFirstPlayerChange(option.id));
    firstPlayerButtons.set(option.id, btn);
    firstPlayerGroup.appendChild(btn);
  }

  const newGameBtn = document.createElement('button');
  newGameBtn.type = 'button';
  newGameBtn.className = 'new-game-btn';
  newGameBtn.textContent = 'New Game';
  newGameBtn.setAttribute('data-action', 'new-game');
  newGameBtn.addEventListener('click', () => shell.callbacks.onNewGame());

  controls.append(diffGroup, firstPlayerGroup, themeGroup, muteButton, undoButton, newGameBtn);
  topBar.append(titleGroup, controls);

  // Persistent aria-live status banner
  const banner = document.createElement('div');
  banner.className = 'status-banner';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');

  const statusMain = document.createElement('div');
  statusMain.className = 'status-main';
  shell.statusDot.setAttribute('aria-hidden', 'true');
  statusMain.append(shell.statusDot, shell.statusLabel);

  shell.statusHint.className = 'status-hint';
  banner.append(statusMain, shell.statusHint);

  shell.arena.className = 'arena';

  const legend = document.createElement('footer');
  legend.className = 'legend';
  legend.append(
    createLegendItem('legend-swatch--selected', 'Selected piece'),
    createLegendItem('legend-swatch--legal', 'Possible moves'),
    createLegendItem('legend-swatch--mill', 'Formed mill'),
    createLegendItem('legend-swatch--machine', "Machine's last move"),
    createLegendItem('legend-swatch--capture', 'Capturable / taken'),
  );

  root.append(topBar, banner, shell.arena, historyPanel, legend);
  root.addEventListener('focusin', (event) => {
    if (isOutsideArenaElement(event.target, shell.arena)) {
      shell.pendingNodeFocus = null;
    }
  });
  SHELL_CACHE.set(root, shell);
  return shell;
}

export function renderApp(root: HTMLElement, view: ViewState, callbacks: RendererCallbacks): void {
  const shell = SHELL_CACHE.get(root) ?? mountShell(root, callbacks);
  shell.callbacks = callbacks;

  // Update difficulty and first-player pressed state in place
  for (const [id, btn] of shell.diffButtons) {
    btn.setAttribute('aria-pressed', String(view.difficulty === id));
  }
  for (const [id, btn] of shell.firstPlayerButtons) {
    btn.setAttribute('aria-pressed', String(view.firstPlayer === id));
  }
  shell.themeSelect.value = view.theme;
  shell.muteButton.setAttribute('aria-pressed', String(view.isMuted));
  shell.muteButton.setAttribute(
    'aria-label',
    view.isMuted ? 'Unmute sound effects' : 'Mute sound effects',
  );
  shell.muteLabel.textContent = view.isMuted ? 'Muted' : 'Sound';
  shell.undoButton.disabled = !view.canUndo;

  // Update persistent aria-live status banner in place
  const status = getStatusText(view);
  shell.statusDot.className = `status-dot ${status.dotClass}`;
  shell.statusLabel.textContent = status.primary;
  shell.statusHint.textContent = status.hint;

  // Remember board focus across re-renders & Machine thinking transitions;
  // clear stale focus on gameOver or when focus intentionally leaves the arena.
  const activeNodeSelector = captureNodeFocusSelector(shell.arena);
  if (view.game.phase === 'gameOver') {
    shell.pendingNodeFocus = null;
  } else if (activeNodeSelector !== null) {
    shell.pendingNodeFocus = activeNodeSelector;
  } else if (isFocusOutsideArena(shell.arena)) {
    shell.pendingNodeFocus = null;
  }

  if (!isSameArena(shell.lastArena, view)) {
    const transition = detectMoveTransition(shell.lastArena, view);
    const humanPanel = renderPlayerPanel(view, 'human');
    const boardCard = document.createElement('div');
    boardCard.className = 'board-card';
    const { svg, startAnimation } = renderBoardSvg(
      view,
      (node) => shell.callbacks.onNodeSelect(node),
      transition,
    );
    boardCard.appendChild(svg);
    const machinePanel = renderPlayerPanel(view, 'machine');

    shell.arena.replaceChildren(humanPanel, boardCard, machinePanel);
    startAnimation?.();
    shell.lastArena = {
      game: view.game,
      historyLength: view.history.length,
      selectedNode: view.selectedNode,
      legalDestinations: view.legalDestinations,
      capturableNodes: view.capturableNodes,
      isMachineThinking: view.isMachineThinking,
    };
    restoreBoardFocus(shell, view);
  }

  if (shell.lastHistory !== view.history || shell.lastStartingPlayer !== view.game.startingPlayer) {
    renderHistoryPanel(shell.historyPanel, view.history, view.game.startingPlayer);
    shell.lastHistory = view.history;
    shell.lastStartingPlayer = view.game.startingPlayer;
  }
}
