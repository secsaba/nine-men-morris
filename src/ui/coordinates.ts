export const DEFAULT_SHOW_COORDINATES = true;

export const COORDINATES_STORAGE_KEY = 'nine-men-morris:show-coordinates';

export function resolveInitialShowCoordinates(): boolean {
  try {
    if (typeof window === 'undefined' || typeof window.localStorage === 'undefined') {
      return DEFAULT_SHOW_COORDINATES;
    }
    const stored = window.localStorage.getItem(COORDINATES_STORAGE_KEY);
    if (stored === 'true') {
      return true;
    }
    if (stored === 'false') {
      return false;
    }
    return DEFAULT_SHOW_COORDINATES;
  } catch {
    return DEFAULT_SHOW_COORDINATES;
  }
}

export function saveShowCoordinates(show: boolean): void {
  try {
    if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
      window.localStorage.setItem(COORDINATES_STORAGE_KEY, String(show));
    }
  } catch {
    // Ignore storage quota or security errors
  }
}
