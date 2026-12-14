export type ThemeId = 'warm-stone' | 'dark' | 'classic-wood' | 'slate';

export interface ThemeOption {
  readonly id: ThemeId;
  readonly label: string;
}

export const DEFAULT_THEME: ThemeId = 'warm-stone';

export const THEME_STORAGE_KEY = 'nine-men-morris:theme';

export const THEMES: readonly ThemeOption[] = [
  { id: 'warm-stone', label: 'Warm Stone' },
  { id: 'dark', label: 'Dark' },
  { id: 'classic-wood', label: 'Classic Wood' },
  { id: 'slate', label: 'Slate' },
];

const THEME_IDS: ReadonlySet<string> = new Set(THEMES.map((theme) => theme.id));

export function isThemeId(value: unknown): value is ThemeId {
  return typeof value === 'string' && THEME_IDS.has(value);
}

function readStoredTheme(): ThemeId | null {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return null;
    }
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeId(stored) ? stored : null;
  } catch {
    return null;
  }
}

function prefersDarkScheme(): boolean {
  try {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
  } catch {
    return false;
  }
}

export function resolveInitialTheme(): ThemeId {
  const stored = readStoredTheme();
  if (stored !== null) {
    return stored;
  }
  return prefersDarkScheme() ? 'dark' : DEFAULT_THEME;
}

export function saveTheme(theme: ThemeId): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
  } catch {
    // Ignore storage quota or security errors
  }
}

export function applyTheme(theme: ThemeId, target?: HTMLElement): void {
  const el = target ?? (typeof document !== 'undefined' ? document.documentElement : null);
  if (el) {
    el.setAttribute('data-theme', theme);
  }
}
