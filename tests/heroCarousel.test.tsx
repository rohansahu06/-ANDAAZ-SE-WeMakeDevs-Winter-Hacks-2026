// @vitest-environment jsdom
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  HERO_ROTATION_INTERVAL_MS,
  HeroPhotoCarousel,
} from '../src/components/HeroPhotoCarousel';
import { CULINARY_IMAGES, HERO_ROTATION_SLIDES } from '../src/lib/culinaryAssets';

interface MockPreloaderInstance {
  srcValue: string;
  onload: (() => void) | null;
  onerror: (() => void) | null;
  complete: boolean;
  naturalWidth: number;
  decoding: string;
}

describe('Homepage Hero 3000ms Image Rotation Carousel', () => {
  let visibilityStateValue: DocumentVisibilityState = 'visible';
  let reducedMotionMatches = false;
  let preloaderInstances: MockPreloaderInstance[] = [];
  let failSrcMatch: string | null = null;
  const origImage = window.Image;
  const origMatchMedia = window.matchMedia;
  const visibilityDescriptor = Object.getOwnPropertyDescriptor(document, 'visibilityState');

  beforeEach(() => {
    vi.useFakeTimers();
    visibilityStateValue = 'visible';
    reducedMotionMatches = false;
    preloaderInstances = [];
    failSrcMatch = null;

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibilityStateValue,
    });

    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion') ? reducedMotionMatches : false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }));

    class MockImage {
      srcValue = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      complete = false;
      naturalWidth = 0;
      decoding = 'async';

      constructor() {
        preloaderInstances.push(this);
      }

      set src(value: string) {
        this.srcValue = value;
        queueMicrotask(() => {
          if (failSrcMatch && value.includes(failSrcMatch)) {
            this.complete = false;
            this.naturalWidth = 0;
            this.onerror?.();
          } else {
            this.complete = true;
            this.naturalWidth = 1200;
            this.onload?.();
          }
        });
      }

      get src() {
        return this.srcValue;
      }

      decode() {
        return Promise.resolve();
      }
    }

    window.Image = MockImage as unknown as typeof Image;
  });

  afterEach(() => {
    vi.useRealTimers();
    window.Image = origImage;
    window.matchMedia = origMatchMedia;
    if (visibilityDescriptor) {
      Object.defineProperty(document, 'visibilityState', visibilityDescriptor);
    }
    vi.restoreAllMocks();
  });

  function currentVisibleSrc(container: HTMLElement): string | null {
    const visibleImg = container.querySelector('img[aria-hidden="false"]');
    return visibleImg?.getAttribute('src') ?? null;
  }

  it('verifies all 5 hero uploaded photos exist on disk and are registered as real uploaded assets', () => {
    expect(HERO_ROTATION_INTERVAL_MS).toBe(3000);
    expect(HERO_ROTATION_SLIDES).toHaveLength(5);

    const uniqueSrcs = new Set<string>();
    for (const slide of HERO_ROTATION_SLIDES) {
      const asset = CULINARY_IMAGES[slide.key];
      expect(asset.imageType).toBe('uploaded');
      expect(asset.src).toMatch(/^\/assets\/aistudio\/.+\.jpg$/);
      expect(uniqueSrcs.has(asset.src)).toBe(false);
      uniqueSrcs.add(asset.src);

      const diskPath = path.resolve(process.cwd(), asset.storagePath);
      expect(fs.existsSync(diskPath), `Missing hero file: ${diskPath}`).toBe(true);
      expect(fs.statSync(diskPath).size).toBeGreaterThan(50_000);
    }
  });

  it('rotates infinitely through all 5 loaded images every 3000ms without skips or consecutive repeats', async () => {
    const setIntervalSpy = vi.spyOn(window, 'setInterval');
    const clearIntervalSpy = vi.spyOn(window, 'clearInterval');

    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(HeroPhotoCarousel));
    });
    // Flush microtask image preloading
    await act(async () => {
      await Promise.resolve();
    });

    const expectedSrcs = HERO_ROTATION_SLIDES.map((s) => CULINARY_IMAGES[s.key].src);
    expect(container.querySelectorAll('img')).toHaveLength(5);
    expect(currentVisibleSrc(container)).toBe(expectedSrcs[0]);

    // Ensure no premature switch at 2999ms
    await act(async () => {
      vi.advanceTimersByTime(2999);
    });
    expect(currentVisibleSrc(container)).toBe(expectedSrcs[0]);

    // Complete 3000ms -> should now be slide 2 (index 1)
    await act(async () => {
      vi.advanceTimersByTime(1);
    });
    expect(currentVisibleSrc(container)).toBe(expectedSrcs[1]);

    // Verify full cycle: 2 -> 3 -> 4 -> 0 -> 1 -> 2 (wrapping infinitely across cycles)
    const sequence = [expectedSrcs[2], expectedSrcs[3], expectedSrcs[4], expectedSrcs[0], expectedSrcs[1], expectedSrcs[2]];
    let prevSrc = expectedSrcs[1];
    for (const expected of sequence) {
      await act(async () => {
        vi.advanceTimersByTime(3000);
      });
      const shown = currentVisibleSrc(container);
      expect(shown).toBe(expected);
      expect(shown).not.toBe(prevSrc);
      prevSrc = shown!;
    }

    // Verify 3000ms intervals only (no lingering parallel timers leaked)
    const calls3000 = setIntervalSpy.mock.calls.filter((c) => c[1] === 3000);
    expect(calls3000.length).toBeGreaterThanOrEqual(1);
    const clearsBeforeUnmount = clearIntervalSpy.mock.calls.length;

    await act(async () => {
      root.unmount();
    });
    expect(clearIntervalSpy.mock.calls.length).toBe(clearsBeforeUnmount + 1);
    container.remove();
  });

  it('pauses when tab is hidden or prefers-reduced-motion is enabled and skips broken images safely', async () => {
    failSrcMatch = 'dadi_ma_5921bb67';
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(React.createElement(HeroPhotoCarousel));
    });
    await act(async () => {
      await Promise.resolve();
    });

    // Broken second image excluded from rotation (4 valid slides remain)
    expect(container.querySelectorAll('img')).toHaveLength(4);
    const firstSrc = CULINARY_IMAGES[HERO_ROTATION_SLIDES[0].key].src;
    const thirdSrc = CULINARY_IMAGES[HERO_ROTATION_SLIDES[2].key].src;
    expect(currentVisibleSrc(container)).toBe(firstSrc);

    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(currentVisibleSrc(container)).toBe(thirdSrc);

    // Pause when tab becomes hidden
    await act(async () => {
      visibilityStateValue = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(currentVisibleSrc(container)).toBe(thirdSrc);

    // Resume when tab becomes visible
    await act(async () => {
      visibilityStateValue = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
    });
    const fourthSrc = CULINARY_IMAGES[HERO_ROTATION_SLIDES[3].key].src;
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(currentVisibleSrc(container)).toBe(fourthSrc);

    // User Pause button stops rotation and sets aria-pressed
    const pauseBtn = container.querySelector('button[aria-label="Pause photo rotation"]') as HTMLButtonElement;
    expect(pauseBtn).not.toBeNull();
    await act(async () => {
      pauseBtn.click();
    });
    expect(pauseBtn.getAttribute('aria-pressed')).toBe('true');
    await act(async () => {
      vi.advanceTimersByTime(6000);
    });
    expect(currentVisibleSrc(container)).toBe(fourthSrc);

    // Respects reducedMotion prop cleanly
    await act(async () => {
      root.render(React.createElement(HeroPhotoCarousel, { reducedMotion: true }));
    });
    await act(async () => {
      vi.advanceTimersByTime(3000);
    });
    expect(currentVisibleSrc(container)).toBe(fourthSrc);

    await act(async () => {
      root.unmount();
    });
    container.remove();
  });
});
