import type { HistoryEntry, Player } from '../engine/types';

export interface HistoryPanelCallbacks {
  readonly onSelectReplayPly: (ply: number) => void;
  readonly onStepReplay: (delta: number) => void;
  readonly onExitReplay: () => void;
  readonly onCopyTranscript: () => Promise<boolean> | boolean;
  readonly onExportTranscript: () => void;
}

export interface HistoryPanelState {
  readonly history: readonly HistoryEntry[];
  readonly startingPlayer: Player;
  readonly replayPly: number | null;
  readonly isReplaying: boolean;
}

export interface HistoryPanelRefs {
  readonly element: HTMLElement;
  readonly count: HTMLSpanElement;
  readonly startButton: HTMLButtonElement;
  readonly prevButton: HTMLButtonElement;
  readonly nextButton: HTMLButtonElement;
  readonly liveButton: HTMLButtonElement;
  readonly copyButton: HTMLButtonElement;
  readonly exportButton: HTMLButtonElement;
  readonly copyStatus: HTMLSpanElement;
  readonly body: HTMLDivElement;
  readonly getCallbacks: () => HistoryPanelCallbacks;
  lastHistory: readonly HistoryEntry[] | null;
  lastStartingPlayer: Player | null;
  lastState: HistoryPanelState | null;
  moveButtons: Map<number, HTMLButtonElement>;
  listEl: HTMLOListElement | null;
  activePly: number;
  pendingKeyboardFocus: boolean;
  copyTimer: ReturnType<typeof setTimeout> | null;
  copyToken: number;
}

const COPY_FEEDBACK_MS = 1500;

function playerLabel(player: Player): string {
  return player === 'human' ? 'You' : 'Machine';
}

function createActionButton(
  label: string,
  action: string,
  ariaLabel: string,
  onClick: () => void,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'history-btn';
  button.textContent = label;
  button.setAttribute('data-action', action);
  button.setAttribute('aria-label', ariaLabel);
  button.addEventListener('click', onClick);
  return button;
}

function createButtonGroup(
  ariaLabel: string,
  buttons: readonly HTMLButtonElement[],
): HTMLDivElement {
  const group = document.createElement('div');
  group.className = 'history-btn-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', ariaLabel);
  group.append(...buttons);
  return group;
}

function formatHistoryCount(state: HistoryPanelState): string {
  const total = state.history.length;
  if (state.isReplaying && state.replayPly !== null) {
    return state.replayPly === 0 ? `Start (0 / ${total})` : `Move ${state.replayPly} / ${total}`;
  }
  return total === 1 ? '1 move' : `${total} moves`;
}

function clearCopyFeedback(refs: HistoryPanelRefs): void {
  if (refs.copyTimer !== null) {
    clearTimeout(refs.copyTimer);
    refs.copyTimer = null;
  }
  refs.copyButton.textContent = 'Copy';
  refs.copyStatus.textContent = '';
}

export function disposeHistoryPanel(refs: HistoryPanelRefs): void {
  refs.copyToken += 1;
  clearCopyFeedback(refs);
}

function triggerCopy(refs: HistoryPanelRefs, getCallbacks: () => HistoryPanelCallbacks): void {
  const token = refs.copyToken + 1;
  refs.copyToken = token;
  if (refs.copyTimer !== null) {
    clearTimeout(refs.copyTimer);
    refs.copyTimer = null;
  }
  refs.copyStatus.textContent = '';

  Promise.resolve()
    .then(() => getCallbacks().onCopyTranscript())
    .then(
      (ok) => ok,
      () => false,
    )
    .then((ok) => {
      if (refs.copyToken !== token || !refs.element.isConnected) {
        return;
      }
      refs.copyButton.textContent = ok ? 'Copied' : 'Copy failed';
      refs.copyStatus.textContent = ok
        ? 'Transcript copied to clipboard'
        : 'Failed to copy transcript';
      refs.copyTimer = setTimeout(() => {
        if (refs.copyToken === token && refs.element.isConnected) {
          clearCopyFeedback(refs);
        }
      }, COPY_FEEDBACK_MS);
    });
}

function handleListKeyDown(event: KeyboardEvent, refs: HistoryPanelRefs): void {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  const callbacks = refs.getCallbacks();
  const canStepBack = (refs.lastState?.history.length ?? 0) > 0 && refs.lastState?.replayPly !== 0;
  const canStepForward = refs.lastState?.isReplaying === true;

  const runNav = (canMove: boolean, action: () => void): void => {
    event.preventDefault();
    if (canMove) {
      refs.pendingKeyboardFocus = true;
    }
    action();
  };

  switch (event.key) {
    case 'ArrowLeft':
    case 'ArrowUp':
      runNav(canStepBack, () => callbacks.onStepReplay(-1));
      break;
    case 'ArrowRight':
    case 'ArrowDown':
      runNav(canStepForward, () => callbacks.onStepReplay(1));
      break;
    case 'Home':
      runNav(canStepBack, () => callbacks.onSelectReplayPly(0));
      break;
    case 'End':
      runNav(canStepForward, () => callbacks.onExitReplay());
      break;
    case 'Escape':
      if (canStepForward) {
        runNav(true, () => callbacks.onExitReplay());
      }
      break;
  }
}

function buildMoveButton(
  entry: HistoryEntry,
  getCallbacks: () => HistoryPanelCallbacks,
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'history-move-btn';
  button.textContent = entry.notation;
  button.setAttribute('data-ply', String(entry.ply));
  button.setAttribute(
    'aria-label',
    `Move ${entry.ply}, ${playerLabel(entry.player)}: ${entry.notation}`,
  );
  button.addEventListener('click', () => getCallbacks().onSelectReplayPly(entry.ply));
  return button;
}

function buildHistoryRow(
  turnNumber: number,
  first: HistoryEntry,
  second: HistoryEntry | undefined,
  refs: HistoryPanelRefs,
): HTMLLIElement {
  const row = document.createElement('li');
  row.className = 'history-row';

  const num = document.createElement('span');
  num.className = 'history-turn-num';
  num.textContent = `${turnNumber}.`;

  const firstBtn = buildMoveButton(first, refs.getCallbacks);
  refs.moveButtons.set(first.ply, firstBtn);

  let secondEl: HTMLElement;
  if (second) {
    const secondBtn = buildMoveButton(second, refs.getCallbacks);
    refs.moveButtons.set(second.ply, secondBtn);
    secondEl = secondBtn;
  } else {
    const placeholder = document.createElement('span');
    placeholder.className = 'history-move-placeholder';
    placeholder.textContent = '—';
    placeholder.setAttribute('aria-hidden', 'true');
    secondEl = placeholder;
  }

  row.append(num, firstBtn, secondEl);
  return row;
}

function rebuildHistoryBody(
  refs: HistoryPanelRefs,
  history: readonly HistoryEntry[],
  startingPlayer: Player,
): void {
  refs.body.replaceChildren();
  refs.moveButtons = new Map<number, HTMLButtonElement>();
  refs.listEl = null;
  refs.activePly = 0;

  if (history.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'history-empty';
    empty.textContent = 'No moves yet';
    refs.body.appendChild(empty);
    return;
  }

  const firstLabel = playerLabel(startingPlayer);
  const secondLabel = playerLabel(startingPlayer === 'human' ? 'machine' : 'human');

  const colHeaders = document.createElement('div');
  colHeaders.className = 'history-columns';
  for (const label of ['#', firstLabel, secondLabel]) {
    const col = document.createElement('span');
    col.className = 'history-col-header';
    col.textContent = label;
    colHeaders.appendChild(col);
  }

  const list = document.createElement('ol');
  list.className = 'history-list';
  list.tabIndex = 0;
  list.setAttribute('aria-label', 'Move list');
  list.addEventListener('keydown', (event) => handleListKeyDown(event, refs));
  list.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && list.contains(event.relatedTarget))) {
      refs.pendingKeyboardFocus = false;
    }
  });

  for (let i = 0; i < history.length; i += 2) {
    const first = history[i];
    if (!first) continue;
    list.appendChild(buildHistoryRow(Math.floor(i / 2) + 1, first, history[i + 1], refs));
  }

  refs.listEl = list;
  refs.body.append(colHeaders, list);
}

// Note: relies on .history-list { position: relative } and non-positioned .history-row so offsetTop is relative to list
function scrollButtonIntoList(list: HTMLOListElement, button: HTMLButtonElement): void {
  const itemTop = button.offsetTop;
  const itemBottom = itemTop + button.offsetHeight;
  const viewTop = list.scrollTop;
  const viewBottom = viewTop + list.clientHeight;
  if (itemTop < viewTop) {
    list.scrollTop = itemTop;
  } else if (itemBottom > viewBottom) {
    list.scrollTop = itemBottom - list.clientHeight;
  }
}

function syncActiveSelection(refs: HistoryPanelRefs, state: HistoryPanelState): void {
  const total = state.history.length;
  const nextActivePly = total === 0 ? 0 : (state.replayPly ?? total);

  if (refs.activePly !== nextActivePly) {
    const prevButton = refs.moveButtons.get(refs.activePly);
    if (prevButton) {
      prevButton.removeAttribute('aria-current');
      prevButton.classList.remove('history-move-btn--active', 'history-move-btn--replaying');
    }
    refs.activePly = nextActivePly;
  }

  const activeButton = nextActivePly >= 1 ? (refs.moveButtons.get(nextActivePly) ?? null) : null;
  if (activeButton) {
    activeButton.setAttribute('aria-current', 'step');
    activeButton.classList.add('history-move-btn--active');
    activeButton.classList.toggle('history-move-btn--replaying', state.isReplaying);
  }

  if (refs.pendingKeyboardFocus) {
    refs.pendingKeyboardFocus = false;
    if (activeButton) {
      activeButton.focus();
    } else if (refs.listEl) {
      refs.listEl.focus();
    }
  }

  if (!refs.listEl) {
    return;
  }
  if (!state.isReplaying) {
    refs.listEl.scrollTop = refs.listEl.scrollHeight;
  } else if (state.replayPly === 0) {
    refs.listEl.scrollTop = 0;
  } else if (activeButton) {
    scrollButtonIntoList(refs.listEl, activeButton);
  }
}

export function createHistoryPanel(getCallbacks: () => HistoryPanelCallbacks): HistoryPanelRefs {
  const element = document.createElement('section');
  element.className = 'history-panel';
  element.setAttribute('aria-label', 'Move history');

  const header = document.createElement('div');
  header.className = 'history-header';

  const heading = document.createElement('div');
  heading.className = 'history-heading';
  const title = document.createElement('h2');
  title.className = 'history-title';
  title.textContent = 'Move History';
  const count = document.createElement('span');
  count.className = 'history-count';
  count.textContent = '0 moves';
  heading.append(title, count);

  const toolbar = document.createElement('div');
  toolbar.className = 'history-toolbar';

  const startButton = createActionButton('Start', 'replay-start', 'Go to start of game', () =>
    getCallbacks().onSelectReplayPly(0),
  );
  const prevButton = createActionButton('Prev', 'replay-prev', 'Previous move', () =>
    getCallbacks().onStepReplay(-1),
  );
  const nextButton = createActionButton('Next', 'replay-next', 'Next move', () =>
    getCallbacks().onStepReplay(1),
  );
  const liveButton = createActionButton('Live', 'replay-live', 'Return to live game', () =>
    getCallbacks().onExitReplay(),
  );
  const copyButton = createActionButton('Copy', 'copy-transcript', 'Copy move transcript', () =>
    triggerCopy(refs, getCallbacks),
  );
  const exportButton = createActionButton(
    'Export',
    'export-transcript',
    'Export move transcript',
    () => getCallbacks().onExportTranscript(),
  );

  toolbar.append(
    createButtonGroup('Replay controls', [startButton, prevButton, nextButton, liveButton]),
    createButtonGroup('Transcript actions', [copyButton, exportButton]),
  );
  header.append(heading, toolbar);

  const copyStatus = document.createElement('span');
  copyStatus.className = 'sr-only';
  copyStatus.setAttribute('aria-live', 'polite');

  const body = document.createElement('div');
  body.className = 'history-body';

  element.append(header, copyStatus, body);

  const refs: HistoryPanelRefs = {
    element,
    count,
    startButton,
    prevButton,
    nextButton,
    liveButton,
    copyButton,
    exportButton,
    copyStatus,
    body,
    getCallbacks,
    lastHistory: null,
    lastStartingPlayer: null,
    lastState: null,
    moveButtons: new Map<number, HTMLButtonElement>(),
    listEl: null,
    activePly: 0,
    pendingKeyboardFocus: false,
    copyTimer: null,
    copyToken: 0,
  };

  return refs;
}

export function updateHistoryPanel(refs: HistoryPanelRefs, state: HistoryPanelState): void {
  const total = state.history.length;
  const isAtStart = total === 0 || state.replayPly === 0;

  refs.count.textContent = formatHistoryCount(state);
  refs.startButton.disabled = isAtStart;
  refs.prevButton.disabled = isAtStart;
  refs.nextButton.disabled = !state.isReplaying;
  refs.liveButton.disabled = !state.isReplaying;
  refs.liveButton.classList.toggle('history-btn--live-active', state.isReplaying);
  refs.copyButton.disabled = total === 0;
  refs.exportButton.disabled = total === 0;
  if (total === 0) {
    disposeHistoryPanel(refs);
  }

  const historyChanged =
    refs.lastHistory !== state.history || refs.lastStartingPlayer !== state.startingPlayer;

  let restoreListFocus = false;
  let focusedPly: number | null = null;
  if (historyChanged) {
    const active = document.activeElement;
    if (refs.listEl !== null && active instanceof Node && refs.listEl.contains(active)) {
      restoreListFocus = true;
      const plyAttr = active instanceof Element ? active.getAttribute('data-ply') : null;
      focusedPly = plyAttr !== null ? Number(plyAttr) : null;
    }
    rebuildHistoryBody(refs, state.history, state.startingPlayer);
    refs.lastHistory = state.history;
    refs.lastStartingPlayer = state.startingPlayer;
  }

  const selectionChanged =
    historyChanged ||
    refs.lastState === null ||
    refs.lastState.replayPly !== state.replayPly ||
    refs.lastState.isReplaying !== state.isReplaying;

  if (selectionChanged) {
    syncActiveSelection(refs, state);
  }

  if (restoreListFocus && refs.listEl !== null && !refs.listEl.contains(document.activeElement)) {
    const target = (focusedPly !== null ? refs.moveButtons.get(focusedPly) : null) ?? refs.listEl;
    target.focus();
  }

  refs.lastState = state;
}
