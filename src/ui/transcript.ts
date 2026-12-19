export const TRANSCRIPT_FILENAME = 'nine-men-morris-moves.txt';

function copyWithTextareaFallback(text: string): boolean {
  if (typeof document === 'undefined' || !document.body) {
    return false;
  }
  if (typeof document.execCommand !== 'function') {
    return false;
  }

  const previousFocus = document.activeElement;
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.readOnly = true;
  textarea.className = 'sr-only';
  textarea.setAttribute('aria-hidden', 'true');
  textarea.tabIndex = -1;

  document.body.appendChild(textarea);
  try {
    textarea.select();
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
    if (previousFocus instanceof HTMLElement || previousFocus instanceof SVGElement) {
      previousFocus.focus();
    }
  }
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy fallback
    }
  }
  return copyWithTextareaFallback(text);
}

export function downloadTextFile(filename: string, content: string): boolean {
  if (
    typeof document === 'undefined' ||
    !document.body ||
    typeof Blob === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    return false;
  }

  let objectUrl: string | null = null;
  let link: HTMLAnchorElement | null = null;
  try {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    objectUrl = URL.createObjectURL(blob);
    link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.className = 'sr-only';
    document.body.appendChild(link);
    link.click();
    return true;
  } catch {
    return false;
  } finally {
    link?.remove();
    if (objectUrl !== null && typeof URL.revokeObjectURL === 'function') {
      const urlToRevoke = objectUrl;
      setTimeout(() => {
        URL.revokeObjectURL(urlToRevoke);
      }, 0);
    }
  }
}
