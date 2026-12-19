// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { HistoryEntry } from '../src/engine/types';
import {
  createHistoryPanel,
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
});
