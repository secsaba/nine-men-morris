// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COORDINATES_STORAGE_KEY,
  DEFAULT_SHOW_COORDINATES,
  resolveInitialShowCoordinates,
  saveShowCoordinates,
} from '../src/ui/coordinates';

describe('coordinates preference utilities', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to visible with the expected storage key', () => {
    expect(DEFAULT_SHOW_COORDINATES).toBe(true);
    expect(COORDINATES_STORAGE_KEY).toBe('nine-men-morris:show-coordinates');
    expect(resolveInitialShowCoordinates()).toBe(true);
  });

  it('reads stored true/false values from localStorage', () => {
    window.localStorage.setItem(COORDINATES_STORAGE_KEY, 'false');
    expect(resolveInitialShowCoordinates()).toBe(false);

    window.localStorage.setItem(COORDINATES_STORAGE_KEY, 'true');
    expect(resolveInitialShowCoordinates()).toBe(true);
  });

  it('falls back to true when localStorage contains an unrecognized value', () => {
    window.localStorage.setItem(COORDINATES_STORAGE_KEY, 'maybe');
    expect(resolveInitialShowCoordinates()).toBe(true);
  });

  it('persists boolean values via saveShowCoordinates', () => {
    saveShowCoordinates(false);
    expect(window.localStorage.getItem(COORDINATES_STORAGE_KEY)).toBe('false');

    saveShowCoordinates(true);
    expect(window.localStorage.getItem(COORDINATES_STORAGE_KEY)).toBe('true');
  });

  it('degrades safely when localStorage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota exceeded');
    });

    expect(resolveInitialShowCoordinates()).toBe(true);
    expect(() => saveShowCoordinates(false)).not.toThrow();
  });

  it('degrades safely when localStorage is unavailable', () => {
    const originalDescriptor = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      value: undefined,
    });
    try {
      expect(resolveInitialShowCoordinates()).toBe(true);
      expect(() => saveShowCoordinates(false)).not.toThrow();
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(window, 'localStorage', originalDescriptor);
      }
    }
  });
});
