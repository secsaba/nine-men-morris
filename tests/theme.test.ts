// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  applyTheme,
  DEFAULT_THEME,
  isThemeId,
  resolveInitialTheme,
  saveTheme,
  THEME_STORAGE_KEY,
  THEMES,
} from '../src/ui/theme';

function mockMatchMedia(matches: boolean): void {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(prefers-color-scheme: dark)' ? matches : false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

describe('theme utilities', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    mockMatchMedia(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exposes the four curated themes in order with Warm Stone as default', () => {
    expect(DEFAULT_THEME).toBe('warm-stone');
    expect(THEME_STORAGE_KEY).toBe('nine-men-morris:theme');
    expect(THEMES.map((t) => t.id)).toEqual(['warm-stone', 'dark', 'classic-wood', 'slate']);
    expect(THEMES.map((t) => t.label)).toEqual(['Warm Stone', 'Dark', 'Classic Wood', 'Slate']);
  });

  it('validates ThemeId values with isThemeId', () => {
    expect(isThemeId('warm-stone')).toBe(true);
    expect(isThemeId('dark')).toBe(true);
    expect(isThemeId('classic-wood')).toBe(true);
    expect(isThemeId('slate')).toBe(true);
    expect(isThemeId('neon')).toBe(false);
    expect(isThemeId('')).toBe(false);
    expect(isThemeId(null)).toBe(false);
    expect(isThemeId(42)).toBe(false);
  });

  it('returns the stored theme from localStorage when valid', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'classic-wood');
    mockMatchMedia(true);
    expect(resolveInitialTheme()).toBe('classic-wood');
  });

  it('defaults to dark when prefers-color-scheme: dark matches and nothing is stored', () => {
    mockMatchMedia(true);
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('defaults to warm-stone when nothing is stored and prefers-color-scheme is light', () => {
    mockMatchMedia(false);
    expect(resolveInitialTheme()).toBe('warm-stone');
  });

  it('falls back safely when localStorage contains an invalid value', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'corrupted-theme');
    mockMatchMedia(true);
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('handles throwing localStorage gracefully in resolveInitialTheme and saveTheme', () => {
    vi.spyOn(window.localStorage, 'getItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    vi.spyOn(window.localStorage, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });

    mockMatchMedia(false);
    expect(() => resolveInitialTheme()).not.toThrow();
    expect(resolveInitialTheme()).toBe('warm-stone');
    expect(() => saveTheme('slate')).not.toThrow();

    // When localStorage throws, OS dark mode preference still takes effect
    mockMatchMedia(true);
    expect(resolveInitialTheme()).toBe('dark');
  });

  it('falls back to OS dark mode when window.localStorage getter itself throws', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });

    try {
      mockMatchMedia(true);
      expect(resolveInitialTheme()).toBe('dark');
      expect(() => saveTheme('slate')).not.toThrow();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });

  it('falls back to warm-stone when window.matchMedia throws or is unavailable', () => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn(() => {
        throw new Error('matchMedia unavailable');
      }),
    });
    expect(resolveInitialTheme()).toBe('warm-stone');

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: undefined,
    });
    expect(resolveInitialTheme()).toBe('warm-stone');
  });

  it('persists a selected theme to localStorage via saveTheme', () => {
    saveTheme('slate');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('slate');
  });

  it('applies data-theme to documentElement by default or a custom target element', () => {
    applyTheme('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    const container = document.createElement('div');
    applyTheme('classic-wood', container);
    expect(container.getAttribute('data-theme')).toBe('classic-wood');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });
});
