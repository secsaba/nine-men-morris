// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEntry } from '../src/engine/types';
import {
  createHistoryPanel,
  disposeHistoryPanel,
  updateHistoryPanel,
  type HistoryPanelCallbacks,
} from '../src/ui/historyPanel';

function makeEntry(ply: number, player: HistoryEntry['player'], notation: string): HistoryEntry {
  return {
    ply,
    player,
    action: 'place',
    from: null,
    to: 1,
    captured: null,
    notation,
  };
}

function makeCallbacks(overrides: Partial<HistoryPanelCallbacks> = {}): HistoryPanelCallbacks {
  return {
    onSelectReplayPly: vi.fn(),
    onStepReplay: vi.fn(),
    onExitReplay: vi.fn(),
    onCopyTranscript: vi.fn().mockResolvedValue(true),
    onExportTranscript: vi.fn(),
    ...overrides,
  };
}

describe('historyPanel component', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('renders empty state with all transport and transcript buttons disabled', () => {
    const callbacks = makeCallbacks();
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    updateHistoryPanel(refs, {
      history: [],
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    expect(refs.element.textContent).toContain('Move History');
    expect(refs.element.textContent).toContain('0 moves');
    expect(refs.element.textContent).toContain('No moves yet');
    expect(refs.element.querySelector('[style]')).toBeNull();

    for (const action of [
      'replay-start',
      'replay-prev',
      'replay-next',
      'replay-live',
      'copy-transcript',
      'export-transcript',
    ]) {
      const btn = refs.element.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
      expect(btn).not.toBeNull();
      expect(btn?.disabled).toBe(true);
    }
  });

  it('renders clickable move buttons, placeholder for odd ply, and updates replay selection in place', () => {
    const callbacks = makeCallbacks();
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    const history: HistoryEntry[] = [
      makeEntry(1, 'human', 'd7'),
      makeEntry(2, 'machine', 'd1'),
      makeEntry(3, 'human', 'a7'),
    ];

    // Live state
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const headers = Array.from(refs.element.querySelectorAll('.history-col-header')).map(
      (el) => el.textContent,
    );
    expect(headers).toEqual(['#', 'You', 'Machine']);
    expect(refs.element.textContent).toContain('3 moves');

    const moveButtons = Array.from(
      refs.element.querySelectorAll<HTMLButtonElement>('.history-move-btn'),
    );
    expect(moveButtons).toHaveLength(3);
    expect(moveButtons[2]?.getAttribute('aria-current')).toBe('step');
    expect(moveButtons[2]?.classList.contains('history-move-btn--active')).toBe(true);
    expect(moveButtons[2]?.classList.contains('history-move-btn--replaying')).toBe(false);
    expect(refs.element.querySelector('.history-move-placeholder')?.textContent).toBe('—');
    expect(
      refs.element.querySelector('.history-move-placeholder')?.getAttribute('aria-hidden'),
    ).toBe('true');

    const listEl = refs.element.querySelector('.history-list');
    const startBtn = refs.element.querySelector<HTMLButtonElement>('[data-action="replay-start"]')!;
    const prevBtn = refs.element.querySelector<HTMLButtonElement>('[data-action="replay-prev"]')!;
    const nextBtn = refs.element.querySelector<HTMLButtonElement>('[data-action="replay-next"]')!;
    const liveBtn = refs.element.querySelector<HTMLButtonElement>('[data-action="replay-live"]')!;
    const copyBtn = refs.element.querySelector<HTMLButtonElement>(
      '[data-action="copy-transcript"]',
    )!;
    const exportBtn = refs.element.querySelector<HTMLButtonElement>(
      '[data-action="export-transcript"]',
    )!;

    expect(startBtn.disabled).toBe(false);
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(true);
    expect(liveBtn.disabled).toBe(true);
    expect(copyBtn.disabled).toBe(false);
    expect(exportBtn.disabled).toBe(false);

    // Click move 1 and transport buttons
    moveButtons[0]?.click();
    expect(callbacks.onSelectReplayPly).toHaveBeenCalledWith(1);
    startBtn.click();
    expect(callbacks.onSelectReplayPly).toHaveBeenCalledWith(0);
    prevBtn.click();
    expect(callbacks.onStepReplay).toHaveBeenCalledWith(-1);
    exportBtn.click();
    expect(callbacks.onExportTranscript).toHaveBeenCalledTimes(1);

    // Update only replayPly -> mid-replay (ply 2) preserves .history-list DOM identity
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 2,
      isReplaying: true,
    });

    expect(refs.element.querySelector('.history-list')).toBe(listEl);
    expect(refs.element.textContent).toContain('Move 2 / 3');
    expect(moveButtons[1]?.getAttribute('aria-current')).toBe('step');
    expect(moveButtons[1]?.classList.contains('history-move-btn--replaying')).toBe(true);
    expect(moveButtons[2]?.hasAttribute('aria-current')).toBe(false);
    expect(startBtn.disabled).toBe(false);
    expect(prevBtn.disabled).toBe(false);
    expect(nextBtn.disabled).toBe(false);
    expect(liveBtn.disabled).toBe(false);
    expect(liveBtn.classList.contains('history-btn--live-active')).toBe(true);

    nextBtn.click();
    expect(callbacks.onStepReplay).toHaveBeenCalledWith(1);
    liveBtn.click();
    expect(callbacks.onExitReplay).toHaveBeenCalledTimes(1);

    // Update only replayPly -> start (ply 0) disables Start/Prev and clears aria-current
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });

    expect(refs.element.querySelector('.history-list')).toBe(listEl);
    expect(refs.element.textContent).toContain('Start (0 / 3)');
    expect(startBtn.disabled).toBe(true);
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);
    expect(liveBtn.disabled).toBe(false);
    expect(refs.element.querySelector('[aria-current="step"]')).toBeNull();
    expect(refs.element.querySelector('[style]')).toBeNull();
  });

  it('announces Copy success and failure via aria-live and resets after 1500ms', async () => {
    vi.useFakeTimers();
    const onCopyTranscript = vi.fn<() => Promise<boolean>>().mockResolvedValueOnce(true);
    const callbacks = makeCallbacks({ onCopyTranscript });
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    updateHistoryPanel(refs, {
      history: [makeEntry(1, 'human', 'd7')],
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const copyBtn = refs.element.querySelector<HTMLButtonElement>(
      '[data-action="copy-transcript"]',
    )!;
    const liveStatus = refs.element.querySelector('[aria-live="polite"]');
    expect(liveStatus).not.toBeNull();
    expect(liveStatus?.classList.contains('sr-only')).toBe(true);

    copyBtn.click();
    await vi.waitFor(() => {
      expect(copyBtn.textContent).toBe('Copied');
    });
    expect(liveStatus?.textContent).toBe('Transcript copied to clipboard');

    vi.advanceTimersByTime(1500);
    expect(copyBtn.textContent).toBe('Copy');
    expect(liveStatus?.textContent).toBe('');

    // Failure case
    onCopyTranscript.mockResolvedValueOnce(false);
    copyBtn.click();
    await vi.waitFor(() => {
      expect(copyBtn.textContent).toBe('Copy failed');
    });
    expect(liveStatus?.textContent).toBe('Failed to copy transcript');

    vi.advanceTimersByTime(1500);
    expect(copyBtn.textContent).toBe('Copy');
  });

  it('supports keyboard navigation inside .history-list and moves focus to active entry or list at ply 0', () => {
    const callbacks = makeCallbacks();
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    const history: HistoryEntry[] = [makeEntry(1, 'human', 'd7'), makeEntry(2, 'machine', 'd1')];

    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const list = refs.element.querySelector<HTMLOListElement>('.history-list')!;
    const buttons = Array.from(
      refs.element.querySelectorAll<HTMLButtonElement>('.history-move-btn'),
    );
    buttons[1]?.focus();

    const dispatch = (key: string): KeyboardEvent => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      buttons[1]?.dispatchEvent(event);
      return event;
    };

    expect(dispatch('ArrowLeft').defaultPrevented).toBe(true);
    expect(callbacks.onStepReplay).toHaveBeenLastCalledWith(-1);

    // Subsequent update moves focus to the newly active move button (ply 1)
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 1,
      isReplaying: true,
    });
    expect(document.activeElement).toBe(buttons[0]);

    expect(
      list.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, cancelable: true }),
      ),
    ).toBe(false);
    expect(callbacks.onStepReplay).toHaveBeenLastCalledWith(-1);

    // Moving to ply 0 moves focus to .history-list container
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });
    expect(document.activeElement).toBe(list);

    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }),
    );
    expect(callbacks.onStepReplay).toHaveBeenLastCalledWith(1);

    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }),
    );
    expect(callbacks.onStepReplay).toHaveBeenLastCalledWith(1);

    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Home', bubbles: true, cancelable: true }),
    );
    expect(callbacks.onSelectReplayPly).toHaveBeenLastCalledWith(0);

    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
    );
    expect(callbacks.onExitReplay).toHaveBeenCalledTimes(1);

    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(callbacks.onExitReplay).toHaveBeenCalledTimes(2);
  });

  it('scrolls only within .history-list without calling scrollIntoView', () => {
    const callbacks = makeCallbacks();
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    const history: HistoryEntry[] = [
      makeEntry(1, 'human', 'd7'),
      makeEntry(2, 'machine', 'd1'),
      makeEntry(3, 'human', 'a7'),
      makeEntry(4, 'machine', 'g7'),
    ];

    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const list = refs.element.querySelector<HTMLOListElement>('.history-list')!;
    const buttons = Array.from(
      refs.element.querySelectorAll<HTMLButtonElement>('.history-move-btn'),
    );
    const scrollIntoViewSpies = buttons.map((btn) => {
      const spy = vi.fn();
      btn.scrollIntoView = spy;
      return spy;
    });

    Object.defineProperty(list, 'clientHeight', { value: 60, configurable: true });
    Object.defineProperty(list, 'scrollHeight', { value: 180, configurable: true });
    buttons.forEach((btn, idx) => {
      Object.defineProperty(btn, 'offsetTop', { value: idx * 40, configurable: true });
      Object.defineProperty(btn, 'offsetHeight', { value: 30, configurable: true });
    });

    // Live mode scrolls list to bottom without calling scrollIntoView
    list.scrollTop = 0;
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });
    expect(list.scrollTop).toBe(0);

    // Return to live mode -> scrolls list to bottom (180) without calling scrollIntoView
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });
    expect(list.scrollTop).toBe(180);

    // Scrub up to ply 1 (offsetTop 0 < scrollTop 180) -> scrolls list up to 0
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 1,
      isReplaying: true,
    });
    expect(list.scrollTop).toBe(0);

    // Scrub down to ply 3 (offsetTop 80, bottom 110 > viewBottom 60) -> scrolls list to 50
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 3,
      isReplaying: true,
    });
    expect(list.scrollTop).toBe(50);

    for (const spy of scrollIntoViewSpies) {
      expect(spy).not.toHaveBeenCalled();
    }
  });

  it('resets copy feedback when history becomes empty, ignores detached resolution, and cancels timer on dispose', async () => {
    vi.useFakeTimers();
    let resolveCopy!: (value: boolean) => void;
    const onCopyTranscript = vi.fn<() => Promise<boolean>>(
      () =>
        new Promise((resolve) => {
          resolveCopy = resolve;
        }),
    );
    const callbacks = makeCallbacks({ onCopyTranscript });
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    const history = [makeEntry(1, 'human', 'd7')];
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const copyBtn = refs.element.querySelector<HTMLButtonElement>(
      '[data-action="copy-transcript"]',
    )!;
    const liveStatus = refs.element.querySelector('[aria-live="polite"]')!;

    // Case 1: in-flight copy resolves after history resets to empty
    copyBtn.click();
    await Promise.resolve();
    updateHistoryPanel(refs, {
      history: [],
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });
    resolveCopy(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(copyBtn.textContent).toBe('Copy');
    expect(liveStatus.textContent).toBe('');

    // Case 2: disposeHistoryPanel clears active feedback and cancels timer
    onCopyTranscript.mockResolvedValueOnce(true);
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });
    copyBtn.click();
    await vi.waitFor(() => {
      expect(copyBtn.textContent).toBe('Copied');
    });
    disposeHistoryPanel(refs);
    expect(copyBtn.textContent).toBe('Copy');
    expect(liveStatus.textContent).toBe('');

    // Case 3: detached panel ignores late resolution
    onCopyTranscript.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveCopy = resolve;
        }),
    );
    copyBtn.click();
    await Promise.resolve();
    refs.element.remove();
    resolveCopy(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(copyBtn.textContent).toBe('Copy');
    expect(liveStatus.textContent).toBe('');
  });

  it('preserves focus inside .history-list when background history updates arrive during replay', () => {
    const callbacks = makeCallbacks();
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    const history1 = [makeEntry(1, 'human', 'd7'), makeEntry(2, 'machine', 'd1')];
    updateHistoryPanel(refs, {
      history: history1,
      startingPlayer: 'human',
      replayPly: 1,
      isReplaying: true,
    });

    const ply1Btn = refs.element.querySelector<HTMLButtonElement>('[data-ply="1"]')!;
    ply1Btn.focus();
    expect(document.activeElement).toBe(ply1Btn);

    // Background move appends ply 3 -> rebuilds body, focus moves to rebuilt ply 1 button
    const history2 = [...history1, makeEntry(3, 'human', 'a7')];
    updateHistoryPanel(refs, {
      history: history2,
      startingPlayer: 'human',
      replayPly: 1,
      isReplaying: true,
    });
    const rebuiltPly1Btn = refs.element.querySelector<HTMLButtonElement>('[data-ply="1"]')!;
    expect(rebuiltPly1Btn).not.toBe(ply1Btn);
    expect(document.activeElement).toBe(rebuiltPly1Btn);

    // At ply 0 with focus on .history-list -> background append keeps focus on rebuilt .history-list
    updateHistoryPanel(refs, {
      history: history2,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });
    const listBefore = refs.element.querySelector<HTMLOListElement>('.history-list')!;
    listBefore.focus();
    const history3 = [...history2, makeEntry(4, 'machine', 'g7')];
    updateHistoryPanel(refs, {
      history: history3,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });
    const listAfter = refs.element.querySelector<HTMLOListElement>('.history-list')!;
    expect(listAfter).not.toBe(listBefore);
    expect(document.activeElement).toBe(listAfter);
  });

  it('handles out-of-order concurrent Copy clicks, timer reset, rejection, and connected dispose cancellation', async () => {
    vi.useFakeTimers();
    let resolveFirst!: (value: boolean) => void;
    let resolveSecond!: (value: boolean) => void;
    const onCopyTranscript = vi
      .fn<() => Promise<boolean>>()
      .mockImplementationOnce(() => new Promise((r) => (resolveFirst = r)))
      .mockImplementationOnce(() => new Promise((r) => (resolveSecond = r)));

    const callbacks = makeCallbacks({ onCopyTranscript });
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    updateHistoryPanel(refs, {
      history: [makeEntry(1, 'human', 'd7')],
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const copyBtn = refs.element.querySelector<HTMLButtonElement>(
      '[data-action="copy-transcript"]',
    )!;
    const liveStatus = refs.element.querySelector('[aria-live="polite"]')!;

    // Out-of-order resolution: fast #2 (true) wins over slow #1 (false)
    copyBtn.click();
    await Promise.resolve();
    copyBtn.click();
    await Promise.resolve();
    resolveSecond(true);
    await vi.waitFor(() => {
      expect(copyBtn.textContent).toBe('Copied');
    });
    expect(liveStatus.textContent).toBe('Transcript copied to clipboard');

    resolveFirst(false);
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    expect(copyBtn.textContent).toBe('Copied');
    expect(liveStatus.textContent).toBe('Transcript copied to clipboard');

    // Second click at t=1000ms resets the 1500ms timer so 'Copied' persists until t=2500ms
    vi.advanceTimersByTime(1000);
    onCopyTranscript.mockResolvedValueOnce(true);
    copyBtn.click();
    for (let i = 0; i < 6; i += 1) {
      await Promise.resolve();
    }
    expect(copyBtn.textContent).toBe('Copied');
    vi.advanceTimersByTime(1000);
    expect(copyBtn.textContent).toBe('Copied');
    vi.advanceTimersByTime(500);
    expect(copyBtn.textContent).toBe('Copy');

    // Rejected promise shows Copy failed without unhandled rejection
    onCopyTranscript.mockRejectedValueOnce(new Error('denied'));
    copyBtn.click();
    await vi.waitFor(() => expect(copyBtn.textContent).toBe('Copy failed'));
    expect(liveStatus.textContent).toBe('Failed to copy transcript');
    vi.advanceTimersByTime(1500);
    expect(copyBtn.textContent).toBe('Copy');

    // Connected disposeHistoryPanel cancels in-flight promise
    let resolveLate!: (value: boolean) => void;
    onCopyTranscript.mockImplementationOnce(() => new Promise((r) => (resolveLate = r)));
    copyBtn.click();
    await Promise.resolve();
    disposeHistoryPanel(refs);
    resolveLate(true);
    await Promise.resolve();
    await Promise.resolve();
    vi.advanceTimersByTime(1500);
    expect(copyBtn.textContent).toBe('Copy');
  });

  it('ignores modifiers/unrelated keys, leaves live Escape unhandled, clears focus on focusout, and focuses last move on End', () => {
    const callbacks = makeCallbacks();
    const refs = createHistoryPanel(() => callbacks);
    document.body.appendChild(refs.element);

    const externalBtn = document.createElement('button');
    document.body.appendChild(externalBtn);

    const history = [makeEntry(1, 'human', 'd7'), makeEntry(2, 'machine', 'd1')];
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });

    const list = refs.element.querySelector<HTMLOListElement>('.history-list')!;
    const buttons = Array.from(
      refs.element.querySelectorAll<HTMLButtonElement>('.history-move-btn'),
    );

    // Modifiers & Tab & live Escape do not preventDefault or call callbacks
    for (const init of [
      { key: 'ArrowLeft', ctrlKey: true },
      { key: 'ArrowLeft', metaKey: true },
      { key: 'ArrowLeft', altKey: true },
      { key: 'Tab' },
      { key: 'Escape' },
    ]) {
      const ev = new KeyboardEvent('keydown', { ...init, bubbles: true, cancelable: true });
      buttons[1]?.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(callbacks.onStepReplay).not.toHaveBeenCalled();
    expect(callbacks.onExitReplay).not.toHaveBeenCalled();

    // At ply 0, ArrowLeft boundary no-op + focusout does not yank focus back from externalBtn
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });
    list.focus();
    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }),
    );
    externalBtn.focus();
    list.dispatchEvent(new FocusEvent('focusout', { relatedTarget: externalBtn, bubbles: true }));
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 1,
      isReplaying: true,
    });
    expect(document.activeElement).toBe(externalBtn);

    // End from ply 0 focuses final move button on return to live mode
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: 0,
      isReplaying: true,
    });
    list.focus();
    list.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, cancelable: true }),
    );
    expect(callbacks.onExitReplay).toHaveBeenCalledTimes(1);
    updateHistoryPanel(refs, {
      history,
      startingPlayer: 'human',
      replayPly: null,
      isReplaying: false,
    });
    expect(document.activeElement).toBe(buttons[1]);
  });
});
