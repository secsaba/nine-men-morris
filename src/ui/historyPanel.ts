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

function createActionButton(
  label: string,
  action: string,
  ariaLabel: string,
  onClick: () => void,
  extraClass = '',
): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = extraClass ? `history-btn ${extraClass}` : 'history-btn';
  button.textContent = label;
  button.setAttribute('data-action', action);
  button.setAttribute('aria-label', ariaLabel);
  button.addEventListener('click', onClick);
  return button;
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

function handleListKeyDown(
  event: KeyboardEvent,
  refs: HistoryPanelRefs,
  getCallbacks: () => HistoryPanelCallbacks,
): void {
  if (event.ctrlKey || event.metaKey || event.altKey) {
    return;
  }
  const callbacks = getCallbacks();
  const canStepBack = (refs.lastState?.history.length ?? 0) > 0 && refs.lastState?.replayPly !== 0;
  const canStepForward = refs.lastState?.isReplaying === true;

  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
    event.preventDefault();
    if (canStepBack) {
      refs.pendingKeyboardFocus = true;
    }
    callbacks.onStepReplay(-1);
  } else if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
    event.preventDefault();
    if (canStepForward) {
      refs.pendingKeyboardFocus = true;
    }
    callbacks.onStepReplay(1);
  } else if (event.key === 'Home') {
    event.preventDefault();
    if (canStepBack) {
      refs.pendingKeyboardFocus = true;
    }
    callbacks.onSelectReplayPly(0);
  } else if (event.key === 'End' || event.key === 'Escape') {
    event.preventDefault();
    if (canStepForward) {
      refs.pendingKeyboardFocus = true;
    }
    callbacks.onExitReplay();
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
  const actor = entry.player === 'human' ? 'You' : 'Machine';
  button.setAttribute('aria-label', `Move ${entry.ply}, ${actor}: ${entry.notation}`);
  button.addEventListener('click', () => getCallbacks().onSelectReplayPly(entry.ply));
  return button;
}

function rebuildHistoryBody(
  refs: HistoryPanelRefs,
  history: readonly HistoryEntry[],
  startingPlayer: Player,
  getCallbacks: () => HistoryPanelCallbacks,
): void {
  refs.body.replaceChildren();
  refs.moveButtons = new Map<number, HTMLButtonElement>();
  refs.listEl = null;
  refs.activePly = 0;

  const plyCount = history.length;
  if (plyCount === 0) {
    const empty = document.createElement('p');
    empty.className = 'history-empty';
    empty.textContent = 'No moves yet';
    refs.body.appendChild(empty);
    return;
  }

  const firstLabel = startingPlayer === 'human' ? 'You' : 'Machine';
  const secondLabel = startingPlayer === 'human' ? 'Machine' : 'You';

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
  list.addEventListener('keydown', (event) => handleListKeyDown(event, refs, getCallbacks));
  list.addEventListener('focusout', (event) => {
    if (!(event.relatedTarget instanceof Node && list.contains(event.relatedTarget))) {
      refs.pendingKeyboardFocus = false;
    }
  });

  for (let i = 0; i < plyCount; i += 2) {
    const first = history[i];
    const second = history[i + 1];
    if (!first) continue;

    const row = document.createElement('li');
    row.className = 'history-row';

    const num = document.createElement('span');
    num.className = 'history-turn-num';
    num.textContent = `${Math.floor(i / 2) + 1}.`;

    const firstBtn = buildMoveButton(first, getCallbacks);
    refs.moveButtons.set(first.ply, firstBtn);

    let secondEl: HTMLElement;
    if (second) {
      const secondBtn = buildMoveButton(second, getCallbacks);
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
    list.appendChild(row);
  }

  refs.listEl = list;
  refs.body.append(colHeaders, list);
}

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

  const transportGroup = document.createElement('div');
  transportGroup.className = 'history-btn-group';
  transportGroup.setAttribute('role', 'group');
  transportGroup.setAttribute('aria-label', 'Replay controls');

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
  transportGroup.append(startButton, prevButton, nextButton, liveButton);

  const transcriptGroup = document.createElement('div');
  transcriptGroup.className = 'history-btn-group';
  transcriptGroup.setAttribute('role', 'group');
  transcriptGroup.setAttribute('aria-label', 'Transcript actions');

  const copyButton = createActionButton('Copy', 'copy-transcript', 'Copy move transcript', () =>
    triggerCopy(refs, getCallbacks),
  );
  const exportButton = createActionButton(
    'Export',
    'export-transcript',
    'Export move transcript',
    () => getCallbacks().onExportTranscript(),
  );
  transcriptGroup.append(copyButton, exportButton);

  toolbar.append(transportGroup, transcriptGroup);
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

  // Store callback getter on the element-scoped closure via rebuild helper when updating
  CALLBACK_GETTERS.set(refs, getCallbacks);
  return refs;
}

const CALLBACK_GETTERS = new WeakMap<HistoryPanelRefs, () => HistoryPanelCallbacks>();

export function updateHistoryPanel(refs: HistoryPanelRefs, state: HistoryPanelState): void {
  const getCallbacks = CALLBACK_GETTERS.get(refs);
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

  if (historyChanged && getCallbacks) {
    rebuildHistoryBody(refs, state.history, state.startingPlayer, getCallbacks);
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

  refs.lastState = state;
}
