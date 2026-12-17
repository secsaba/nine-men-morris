import type { Difficulty, Player } from '../engine/types';
import { isThemeId, THEMES, type ThemeId } from './theme';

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

export interface TopBarCallbacks {
  readonly onDifficultyChange: (difficulty: Difficulty) => void;
  readonly onFirstPlayerChange: (player: Player) => void;
  readonly onThemeChange: (theme: ThemeId) => void;
  readonly onToggleMute: () => void;
  readonly onToggleCoordinates: () => void;
  readonly onRequestHint: () => void;
  readonly onUndo: () => void;
  readonly onNewGame: () => void;
}

export interface TopBarState {
  readonly difficulty: Difficulty;
  readonly firstPlayer: Player;
  readonly theme: ThemeId;
  readonly isMuted: boolean;
  readonly showCoordinates: boolean;
  readonly canRequestHint: boolean;
  readonly hasActiveHint: boolean;
  readonly canUndo: boolean;
}

export interface TopBarRefs {
  readonly element: HTMLElement;
  readonly diffButtons: ReadonlyMap<Difficulty, HTMLButtonElement>;
  readonly firstPlayerButtons: ReadonlyMap<Player, HTMLButtonElement>;
  readonly themeSelect: HTMLSelectElement;
  readonly muteButton: HTMLButtonElement;
  readonly muteLabel: HTMLSpanElement;
  readonly coordsButton: HTMLButtonElement;
  readonly hintButton: HTMLButtonElement;
  readonly undoButton: HTMLButtonElement;
}

function createThemeControl(getCallbacks: () => TopBarCallbacks): {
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
      getCallbacks().onThemeChange(select.value);
    }
  });

  group.append(label, select);
  return { group, select };
}

function createMuteButton(getCallbacks: () => TopBarCallbacks): {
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
  button.addEventListener('click', () => getCallbacks().onToggleMute());
  return { button, label };
}

function createCoordsButton(getCallbacks: () => TopBarCallbacks): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'coords-btn';
  button.setAttribute('data-action', 'toggle-coords');
  button.setAttribute('aria-pressed', 'true');
  button.setAttribute('aria-label', 'Show board coordinates');

  const icon = svgEl('svg', {
    class: 'coords-icon',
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
  icon.appendChild(svgEl('rect', { x: 4, y: 4, width: 16, height: 16, rx: 2 }));
  icon.appendChild(svgEl('line', { x1: 12, y1: 4, x2: 12, y2: 20 }));
  icon.appendChild(svgEl('line', { x1: 4, y1: 12, x2: 20, y2: 12 }));

  const label = document.createElement('span');
  label.textContent = 'Coords';

  button.append(icon, label);
  button.addEventListener('click', () => getCallbacks().onToggleCoordinates());
  return button;
}

function createHintButton(getCallbacks: () => TopBarCallbacks): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'hint-btn';
  button.setAttribute('data-action', 'hint');
  button.setAttribute('aria-pressed', 'false');

  const icon = svgEl('svg', {
    class: 'hint-icon',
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
  icon.appendChild(
    svgEl('path', {
      d: 'M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.3 1 2.3h6c0-1 .4-1.8 1-2.3A7 7 0 0 0 12 2z',
    }),
  );

  const label = document.createElement('span');
  label.textContent = 'Hint';

  button.append(icon, label);
  button.addEventListener('click', () => getCallbacks().onRequestHint());
  return button;
}

export function createTopBar(getCallbacks: () => TopBarCallbacks): TopBarRefs {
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
    btn.addEventListener('click', () => getCallbacks().onDifficultyChange(level.id));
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

  const firstPlayerButtons = new Map<Player, HTMLButtonElement>();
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
    btn.addEventListener('click', () => getCallbacks().onFirstPlayerChange(option.id));
    firstPlayerButtons.set(option.id, btn);
    firstPlayerGroup.appendChild(btn);
  }

  const { group: themeGroup, select: themeSelect } = createThemeControl(getCallbacks);
  const { button: muteButton, label: muteLabel } = createMuteButton(getCallbacks);
  const coordsButton = createCoordsButton(getCallbacks);
  const hintButton = createHintButton(getCallbacks);

  const undoButton = document.createElement('button');
  undoButton.type = 'button';
  undoButton.className = 'undo-btn';
  undoButton.textContent = 'Undo';
  undoButton.setAttribute('data-action', 'undo');
  undoButton.addEventListener('click', () => getCallbacks().onUndo());

  const newGameBtn = document.createElement('button');
  newGameBtn.type = 'button';
  newGameBtn.className = 'new-game-btn';
  newGameBtn.textContent = 'New Game';
  newGameBtn.setAttribute('data-action', 'new-game');
  newGameBtn.addEventListener('click', () => getCallbacks().onNewGame());

  controls.append(
    diffGroup,
    firstPlayerGroup,
    themeGroup,
    muteButton,
    coordsButton,
    hintButton,
    undoButton,
    newGameBtn,
  );
  topBar.append(titleGroup, controls);

  return {
    element: topBar,
    diffButtons,
    firstPlayerButtons,
    themeSelect,
    muteButton,
    muteLabel,
    coordsButton,
    hintButton,
    undoButton,
  };
}

export function updateTopBar(refs: TopBarRefs, state: TopBarState): void {
  for (const [id, btn] of refs.diffButtons) {
    btn.setAttribute('aria-pressed', String(state.difficulty === id));
  }
  for (const [id, btn] of refs.firstPlayerButtons) {
    btn.setAttribute('aria-pressed', String(state.firstPlayer === id));
  }
  refs.themeSelect.value = state.theme;
  refs.muteButton.setAttribute('aria-pressed', String(state.isMuted));
  refs.muteLabel.textContent = state.isMuted ? 'Muted' : 'Sound';
  refs.coordsButton.setAttribute('aria-pressed', String(state.showCoordinates));
  refs.hintButton.disabled = !state.canRequestHint;
  refs.hintButton.setAttribute('aria-pressed', String(state.hasActiveHint));
  refs.undoButton.disabled = !state.canUndo;
}
