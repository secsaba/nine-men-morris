import { FORCED_WIN_THRESHOLD, type HintResult, type PositionEvaluation } from '../engine/ai';
import {
  ALL_NODES,
  BOARD_SEGMENTS,
  FILE_LABELS,
  GRID_AXIS_COORDS,
  NODE_COORDS,
  NODE_LABELS,
  RANK_LABELS,
  type Mill,
} from '../engine/board';
import { formatSingleMoveNotation } from '../engine/notation';
import { canPlayerFly, countPiecesOnBoard, getMillsAtNode } from '../engine/rules';
import type {
  Cell,
  Difficulty,
  GameResult,
  GameState,
  HistoryEntry,
  LastMove,
  NodeId,
  Player,
  Point,
} from '../engine/types';
import { createTopBar, updateTopBar, type TopBarRefs } from './controls';
import {
  createHistoryPanel,
  disposeHistoryPanel,
  updateHistoryPanel,
  type HistoryPanelRefs,
} from './historyPanel';
import type { ThemeId } from './theme';

export interface ViewState {
  readonly game: GameState;
  readonly difficulty: Difficulty;
  readonly firstPlayer: Player;
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly showCoordinates: boolean;
  readonly selectedNode: NodeId | null;
  readonly legalDestinations: readonly NodeId[];
  readonly capturableNodes: readonly NodeId[];
  readonly isMachineThinking: boolean;
  readonly canUndo: boolean;
  readonly history: readonly HistoryEntry[];
  readonly replayPly: number | null;
  readonly isReplaying: boolean;
  readonly liveResult: GameResult;
  readonly activeHint: HintResult | null;
  readonly canRequestHint: boolean;
  readonly evaluation: PositionEvaluation;
}

export interface RendererCallbacks {
  readonly onNodeSelect: (node: NodeId) => void;
  readonly onDifficultyChange: (difficulty: Difficulty) => void;
  readonly onFirstPlayerChange: (player: Player) => void;
  readonly onThemeChange: (theme: ThemeId) => void;
  readonly onToggleMute: () => void;
  readonly onToggleCoordinates: () => void;
  readonly onRequestHint: () => void;
  readonly onUndo: () => void;
  readonly onNewGame: () => void;
  readonly onSelectReplayPly: (ply: number) => void;
  readonly onStepReplay: (delta: number) => void;
  readonly onExitReplay: () => void;
  readonly onCopyTranscript: () => Promise<boolean> | boolean;
  readonly onExportTranscript: () => void;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

// Board coordinate label positions inside the 600x600 viewBox, clear of outer focus rings (29.5..570.5)
const RANK_LABEL_X = 16;
const FILE_LABEL_Y = 584;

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

function formatHintPrompt(game: GameState, hint: HintResult): string {
  const { move } = hint;
  const notation = formatSingleMoveNotation(move);
  if (move.type === 'place') {
    return `Suggested: place at ${notation}`;
  }
  if (move.type === 'capture') {
    return `Suggested: capture ${notation}`;
  }
  const verb = canPlayerFly(game, game.currentPlayer) ? 'fly' : 'move';
  return `Suggested: ${verb} ${notation}`;
}

function getStatusText(view: ViewState): {
  readonly primary: string;
  readonly hint: string;
  readonly dotClass: string;
} {
  const { game, isMachineThinking, activeHint } = view;

  if (view.isReplaying && view.replayPly !== null) {
    const total = view.history.length;
    if (view.replayPly === 0) {
      return {
        primary: `Replay — Start of game (0 of ${total})`,
        hint: 'Board is read-only — press Live or Esc to return',
        dotClass: 'status-dot--replay',
      };
    }
    const entry = view.history[view.replayPly - 1];
    const actor = entry?.player === 'human' ? 'You' : 'Machine';
    const summary = entry ? ` (${actor}: ${entry.notation})` : '';
    return {
      primary: `Replay — Move ${view.replayPly} of ${total}${summary}`,
      hint: 'Board is read-only — press Live or Esc to return',
      dotClass: 'status-dot--replay',
    };
  }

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

  const hintOverride = activeHint ? formatHintPrompt(game, activeHint) : null;

  if (game.pendingCapture) {
    return {
      primary: 'Mill formed! Remove a Machine piece',
      hint: hintOverride ?? 'Select any highlighted dark stone',
      dotClass: 'status-dot--capture',
    };
  }

  if (game.phase === 'placing') {
    return {
      primary: 'Your turn — place a piece',
      hint: hintOverride ?? `${game.unplaced.human} remaining to place`,
      dotClass: 'status-dot--human',
    };
  }

  const flying = canPlayerFly(game, 'human');
  if (view.selectedNode !== null) {
    return {
      primary: flying ? 'Your turn — fly to any spot' : 'Your turn — pick a move',
      hint: hintOverride ?? 'Pick a marked spot, or the same stone to cancel',
      dotClass: 'status-dot--human',
    };
  }

  const defaultMoveHint = flying
    ? '3 pieces left — jump to any empty spot'
    : 'Slide along any board line';
  return {
    primary: flying ? 'Your turn — select a piece to fly' : 'Your turn — select a piece to move',
    hint: hintOverride ?? defaultMoveHint,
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
  const isActive = !view.isReplaying && game.phase !== 'gameOver' && game.currentPlayer === player;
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
  if (
    view.isReplaying ||
    game.phase === 'gameOver' ||
    isMachineThinking ||
    game.currentPlayer !== 'human'
  ) {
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

function renderLastMoveMarkers(lastMove: LastMove, board: readonly Cell[]): SVGGElement {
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

function renderHintMarkers(hint: HintResult): SVGGElement {
  const group = svgEl('g', { class: 'hint-layer', 'aria-hidden': 'true' });
  const { move } = hint;

  if (move.type === 'place') {
    const pt = NODE_COORDS[move.to]!;
    group.appendChild(
      svgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: 20,
        class: 'hint-ring',
      }),
    );
    return group;
  }

  if (move.type === 'capture') {
    const pt = NODE_COORDS[move.target]!;
    group.appendChild(
      svgEl('circle', {
        cx: pt.x,
        cy: pt.y,
        r: 24,
        class: 'hint-capture-ring',
      }),
    );
    return group;
  }

  const fromPt = NODE_COORDS[move.from]!;
  const toPt = NODE_COORDS[move.to]!;
  group.appendChild(
    svgEl('line', {
      x1: fromPt.x,
      y1: fromPt.y,
      x2: toPt.x,
      y2: toPt.y,
      class: 'hint-line',
    }),
  );
  group.appendChild(
    svgEl('circle', {
      cx: fromPt.x,
      cy: fromPt.y,
      r: 22,
      class: 'hint-origin',
    }),
  );
  group.appendChild(
    svgEl('circle', {
      cx: toPt.x,
      cy: toPt.y,
      r: 20,
      class: 'hint-ring',
    }),
  );
  return group;
}

function createCoordLabel(
  text: string,
  x: number,
  y: number,
  variant: 'rank' | 'file',
): SVGTextElement {
  const label = svgEl('text', {
    x,
    y,
    'text-anchor': 'middle',
    'dominant-baseline': 'central',
    class: `board-coord-label board-coord-label--${variant}`,
  });
  label.textContent = text;
  return label;
}

function renderBoardCoordinates(): SVGGElement {
  const coordsGroup = svgEl('g', { class: 'board-coords', 'aria-hidden': 'true' });
  RANK_LABELS.forEach((rank, row) => {
    coordsGroup.appendChild(createCoordLabel(rank, RANK_LABEL_X, GRID_AXIS_COORDS[row]!, 'rank'));
  });
  FILE_LABELS.forEach((file, col) => {
    coordsGroup.appendChild(createCoordLabel(file, GRID_AXIS_COORDS[col]!, FILE_LABEL_Y, 'file'));
  });
  return coordsGroup;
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

  // 1b. Algebraic coordinate labels (left: 7..1, bottom: a..g)
  svg.appendChild(renderBoardCoordinates());

  // 2. Newly formed mill highlights (rendered beneath markers and pieces)
  const lastMove = game.lastMove;
  const formedMills =
    lastMove !== null ? getMillsAtNode(game.board, lastMove.to, lastMove.player) : [];
  if (formedMills.length > 0) {
    svg.appendChild(renderMillHighlights(formedMills));
  }

  // 3. Last-move trail & origin/capture markers (Machine in live mode; both players in replay)
  const showLastMoveMarkers =
    lastMove !== null && (view.isReplaying || lastMove.player === 'machine');
  if (showLastMoveMarkers) {
    svg.appendChild(renderLastMoveMarkers(lastMove, game.board));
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
    const isLastMoveDest = showLastMoveMarkers && lastMove.to === node && cell === lastMove.player;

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

    // Last-move destination highlight
    if (isLastMoveDest) {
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

  // 4b. Suggested hint overlay (rendered above nodes, pointer-events: none)
  if (view.activeHint !== null) {
    svg.appendChild(renderHintMarkers(view.activeHint));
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
  readonly isReplaying: boolean;
  readonly activeHint: HintResult | null;
}

function detectMoveTransition(prev: ArenaSnapshot | null, view: ViewState): MoveTransition | null {
  if (
    prev === null ||
    prev.isReplaying ||
    view.isReplaying ||
    prev.game === view.game ||
    view.game.lastMove === null
  ) {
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

function formatEvaluationReadout(game: GameState, evaluation: PositionEvaluation): string {
  if (game.result !== null) {
    if (game.result.kind === 'draw') {
      return 'Draw';
    }
    return game.result.winner === 'human' ? 'You win' : 'Machine wins';
  }
  if (evaluation.score >= FORCED_WIN_THRESHOLD) {
    return 'You — Winning';
  }
  if (evaluation.score <= -FORCED_WIN_THRESHOLD) {
    return 'Machine — Winning';
  }
  if (Math.abs(evaluation.score) < 15) {
    return 'Even';
  }
  const delta = (Math.abs(evaluation.score) / 100).toFixed(1);
  return evaluation.score > 0 ? `You +${delta}` : `Machine +${delta}`;
}

interface EvalBarRefs {
  readonly element: HTMLDivElement;
  readonly readout: HTMLSpanElement;
  readonly humanRect: SVGRectElement;
}

function createEvalBar(): EvalBarRefs {
  const element = document.createElement('div');
  element.className = 'eval-bar';
  element.setAttribute('role', 'meter');
  element.setAttribute('aria-label', 'Position advantage');
  element.setAttribute('aria-valuemin', '0');
  element.setAttribute('aria-valuemax', '100');
  element.setAttribute('aria-valuenow', '50');
  element.setAttribute('aria-valuetext', 'Even');

  const labels = document.createElement('div');
  labels.className = 'eval-bar-labels';
  const you = document.createElement('span');
  you.className = 'eval-bar-side';
  you.textContent = 'You';
  const readout = document.createElement('span');
  readout.className = 'eval-bar-readout';
  readout.textContent = 'Even';
  const machine = document.createElement('span');
  machine.className = 'eval-bar-side';
  machine.textContent = 'Machine';
  labels.append(you, readout, machine);

  const svg = svgEl('svg', {
    class: 'eval-bar-svg',
    viewBox: '0 0 100 8',
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });
  svg.appendChild(svgEl('rect', { class: 'eval-bar-machine', x: 0, y: 0, width: 100, height: 8 }));
  const humanRect = svgEl('rect', { class: 'eval-bar-human', x: 0, y: 0, width: 50, height: 8 });
  svg.appendChild(humanRect);
  svg.appendChild(svgEl('line', { class: 'eval-bar-midline', x1: 50, y1: 0, x2: 50, y2: 8 }));
  element.append(labels, svg);

  return { element, readout, humanRect };
}

function updateEvalBar(refs: EvalBarRefs, game: GameState, evaluation: PositionEvaluation): void {
  const text = formatEvaluationReadout(game, evaluation);
  const humanPct = String(evaluation.humanPercent);
  refs.element.setAttribute('aria-valuenow', humanPct);
  refs.element.setAttribute('aria-valuetext', text);
  refs.readout.textContent = text;
  refs.humanRect.setAttribute('width', humanPct);
}

interface AppShell {
  readonly topBar: TopBarRefs;
  readonly statusDot: HTMLSpanElement;
  readonly statusLabel: HTMLSpanElement;
  readonly statusHint: HTMLSpanElement;
  readonly evalBar: EvalBarRefs;
  readonly arena: HTMLDivElement;
  readonly historyPanel: HistoryPanelRefs;
  lastArena: ArenaSnapshot | null;
  lastView: ViewState | null;
  callbacks: RendererCallbacks;
  pendingNodeFocus: string | null;
  dispose: () => void;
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
    prev.isReplaying === view.isReplaying &&
    prev.activeHint === view.activeHint &&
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
  if (
    shell.pendingNodeFocus === null ||
    view.isReplaying ||
    view.isMachineThinking ||
    view.game.phase === 'gameOver'
  ) {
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

function isFormControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (target.tagName === 'SELECT' || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
    return true;
  }
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      target.closest('[contenteditable=""], [contenteditable="true"]') !== null)
  );
}

function createDocumentKeyDownHandler(
  root: HTMLElement,
  shell: AppShell,
): (event: KeyboardEvent) => void {
  return (event: KeyboardEvent): void => {
    if (!root.isConnected) {
      unmountApp(root);
      return;
    }
    if (event.defaultPrevented) {
      return;
    }
    const view = shell.lastView;
    if (!view || view.history.length === 0 || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const target = event.target;
    if (
      isFormControlTarget(target) ||
      (target instanceof Element && target.closest('.history-list') !== null)
    ) {
      return;
    }
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      shell.callbacks.onStepReplay(-1);
      return;
    }
    if (!view.isReplaying) {
      return;
    }
    switch (event.key) {
      case 'ArrowRight':
        event.preventDefault();
        shell.callbacks.onStepReplay(1);
        break;
      case 'Home':
        event.preventDefault();
        shell.callbacks.onSelectReplayPly(0);
        break;
      case 'End':
      case 'Escape':
        event.preventDefault();
        shell.callbacks.onExitReplay();
        break;
    }
  };
}

function mountShell(root: HTMLElement, callbacks: RendererCallbacks): AppShell {
  root.replaceChildren();

  const historyPanel = createHistoryPanel(() => shell.callbacks);
  const topBar = createTopBar(() => shell.callbacks);
  const evalBar = createEvalBar();

  const shell: AppShell = {
    topBar,
    statusDot: document.createElement('span'),
    statusLabel: document.createElement('span'),
    statusHint: document.createElement('span'),
    evalBar,
    arena: document.createElement('div'),
    historyPanel,
    lastArena: null,
    lastView: null,
    callbacks,
    pendingNodeFocus: null,
    dispose: () => undefined,
  };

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
    createLegendItem('legend-swatch--hint', 'Suggested move'),
    createLegendItem('legend-swatch--mill', 'Formed mill'),
    createLegendItem('legend-swatch--machine', 'Last move'),
    createLegendItem('legend-swatch--capture', 'Capturable / taken'),
  );

  root.append(topBar.element, banner, evalBar.element, shell.arena, historyPanel.element, legend);

  const onRootFocusIn = (event: FocusEvent): void => {
    if (isOutsideArenaElement(event.target, shell.arena)) {
      shell.pendingNodeFocus = null;
    }
  };
  root.addEventListener('focusin', onRootFocusIn);

  const onDocumentKeyDown = createDocumentKeyDownHandler(root, shell);
  document.addEventListener('keydown', onDocumentKeyDown);

  shell.dispose = (): void => {
    document.removeEventListener('keydown', onDocumentKeyDown);
    root.removeEventListener('focusin', onRootFocusIn);
    disposeHistoryPanel(historyPanel);
  };

  SHELL_CACHE.set(root, shell);
  return shell;
}

export function unmountApp(root: HTMLElement): void {
  const shell = SHELL_CACHE.get(root);
  if (!shell) {
    return;
  }
  shell.dispose();
  SHELL_CACHE.delete(root);
}

export function renderApp(root: HTMLElement, view: ViewState, callbacks: RendererCallbacks): void {
  const shell = SHELL_CACHE.get(root) ?? mountShell(root, callbacks);
  shell.callbacks = callbacks;
  shell.lastView = view;

  updateTopBar(shell.topBar, {
    difficulty: view.difficulty,
    firstPlayer: view.firstPlayer,
    theme: view.theme,
    isMuted: view.isMuted,
    showCoordinates: view.showCoordinates,
    canRequestHint: view.canRequestHint,
    hasActiveHint: view.activeHint !== null,
    canUndo: view.canUndo,
  });

  // Update board coordinate visibility and replay framing in place without re-rendering .arena
  shell.arena.setAttribute('data-coords', view.showCoordinates ? 'visible' : 'hidden');
  shell.arena.setAttribute('data-replay', view.isReplaying ? 'active' : 'live');

  // Update persistent aria-live status banner in place
  const status = getStatusText(view);
  shell.statusDot.className = `status-dot ${status.dotClass}`;
  shell.statusLabel.textContent = status.primary;
  shell.statusHint.textContent = status.hint;

  // Update persistent Advantage Bar in place (CSP-safe SVG geometry)
  updateEvalBar(shell.evalBar, view.game, view.evaluation);

  // Remember board focus across re-renders & Machine thinking transitions;
  // clear stale focus during replay, on gameOver, or when focus intentionally leaves the arena.
  const activeNodeSelector = captureNodeFocusSelector(shell.arena);
  if (view.isReplaying || view.game.phase === 'gameOver') {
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
      isReplaying: view.isReplaying,
      activeHint: view.activeHint,
    };
    restoreBoardFocus(shell, view);
  }

  updateHistoryPanel(shell.historyPanel, {
    history: view.history,
    startingPlayer: view.game.startingPlayer,
    replayPly: view.replayPly,
    isReplaying: view.isReplaying,
  });
}
