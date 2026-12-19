// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard, downloadTextFile, TRANSCRIPT_FILENAME } from '../src/ui/transcript';

describe('transcript helpers', () => {
  const originalClipboard = navigator.clipboard;
  const originalExecCommand = document.execCommand;
  const originalCreateObjectURL = URL.createObjectURL;
  const originalRevokeObjectURL = URL.revokeObjectURL;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    Object.defineProperty(navigator, 'clipboard', {
      value: originalClipboard,
      configurable: true,
    });
    Object.defineProperty(document, 'execCommand', {
      value: originalExecCommand,
      configurable: true,
      writable: true,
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
    document.body.innerHTML = '';
  });

  it('exports the expected default filename', () => {
    expect(TRANSCRIPT_FILENAME).toBe('nine-men-morris-moves.txt');
  });

  it('copies text using navigator.clipboard.writeText when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const ok = await copyTextToClipboard("Nine Men's Morris\n1. d7");
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith("Nine Men's Morris\n1. d7");
  });

  it('falls back to a temporary .sr-only textarea with zero inline styles and restores focus', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const existingButton = document.createElement('button');
    document.body.appendChild(existingButton);
    existingButton.focus();

    let observedTextarea: HTMLTextAreaElement | null = null;
    const execCommand = vi.fn((command: string) => {
      expect(command).toBe('copy');
      observedTextarea = document.querySelector('textarea');
      expect(observedTextarea).not.toBeNull();
      expect(observedTextarea?.className).toBe('sr-only');
      expect(observedTextarea?.hasAttribute('style')).toBe(false);
      expect(observedTextarea?.value).toBe('1. d7 | d1');
      return true;
    });
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
      writable: true,
    });

    const ok = await copyTextToClipboard('1. d7 | d1');
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(execCommand).toHaveBeenCalledTimes(1);
    expect(document.querySelector('textarea')).toBeNull();
    expect(document.activeElement).toBe(existingButton);
  });

  it('falls back cleanly when navigator.clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });
    const execCommand = vi.fn().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', {
      value: execCommand,
      configurable: true,
      writable: true,
    });

    expect(await copyTextToClipboard('1. a7')).toBe(true);
    expect(execCommand).toHaveBeenCalledWith('copy');
  });

  it('returns false without throwing when both clipboard API and execCommand fail', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
      configurable: true,
    });
    Object.defineProperty(document, 'execCommand', {
      value: vi.fn().mockReturnValue(false),
      configurable: true,
      writable: true,
    });

    expect(await copyTextToClipboard('1. a7')).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();

    Object.defineProperty(document, 'execCommand', {
      value: vi.fn(() => {
        throw new Error('blocked');
      }),
      configurable: true,
      writable: true,
    });
    expect(await copyTextToClipboard('1. a7')).toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });

  it('downloads text via a Blob URL, removes the link, and revokes the URL asynchronously', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn((blob: Blob) => {
      expect(blob.type).toBe('text/plain;charset=utf-8');
      return 'blob:test-transcript';
    });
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

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.getAttribute('href')).toBe('blob:test-transcript');
      expect(this.getAttribute('download')).toBe('.._bad_name.txt');
      expect(this.getAttribute('rel')).toBe('noopener');
      expect(this.className).toBe('sr-only');
      expect(this.hasAttribute('style')).toBe(false);
    });

    const ok = downloadTextFile('../bad:name.txt', "Nine Men's Morris");
    expect(ok).toBe(true);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.advanceTimersByTime(999);
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test-transcript');

    // Cleans up link and revokes object URL even if link.click() throws
    clickSpy.mockImplementationOnce(() => {
      throw new Error('click blocked');
    });
    expect(downloadTextFile(TRANSCRIPT_FILENAME, 'test')).toBe(false);
    expect(document.querySelector('a')).toBeNull();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
  });

  it('returns false without throwing when URL.createObjectURL is unavailable or throws', () => {
    Object.defineProperty(URL, 'createObjectURL', {
      value: undefined,
      configurable: true,
      writable: true,
    });
    expect(downloadTextFile(TRANSCRIPT_FILENAME, 'test')).toBe(false);

    Object.defineProperty(URL, 'createObjectURL', {
      value: vi.fn(() => {
        throw new Error('unsupported');
      }),
      configurable: true,
      writable: true,
    });
    expect(downloadTextFile(TRANSCRIPT_FILENAME, 'test')).toBe(false);
    expect(document.querySelector('a')).toBeNull();
  });
});
