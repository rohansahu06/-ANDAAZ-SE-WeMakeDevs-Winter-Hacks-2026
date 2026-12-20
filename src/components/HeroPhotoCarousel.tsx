import { Pause, Play, Utensils } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CULINARY_IMAGES,
  HERO_ROTATION_SLIDES,
  type CulinaryImageAsset,
} from '../lib/culinaryAssets';
import type { CulinaryImageKey } from '../types/recipe';

export const HERO_ROTATION_INTERVAL_MS = 3000;
const HERO_IMAGE_SIZES = '(max-width: 1024px) 94vw, 580px';

interface HeroPhotoCarouselProps {
  reducedMotion?: boolean;
}

function getSystemReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function pickResponsiveWebpSrc(asset: CulinaryImageAsset): string {
  if (typeof window === 'undefined') {
    return asset.webpSrc;
  }
  const viewportWidth = window.innerWidth || 1024;
  const dpr = window.devicePixelRatio || 1;
  const renderedCssWidth = viewportWidth <= 1024 ? viewportWidth * 0.94 : 580;
  const targetWidth = renderedCssWidth * dpr;
  const firstVariant = asset.webpSrcSet.split(',')[0]?.trim().split(/\s+/)[0];
  if (targetWidth <= 640 && firstVariant) {
    return firstVariant;
  }
  return asset.webpSrc;
}

export function HeroPhotoCarousel({ reducedMotion = false }: HeroPhotoCarouselProps) {
  const [loadedKeys, setLoadedKeys] = useState<Set<CulinaryImageKey>>(
    () => new Set([HERO_ROTATION_SLIDES[0].key])
  );
  const [failedKeys, setFailedKeys] = useState<Set<CulinaryImageKey>>(() => new Set());
  const [activeIndex, setActiveIndex] = useState(0);
  const [systemReducedMotion, setSystemReducedMotion] = useState(getSystemReducedMotion);
  const [isTabHidden, setIsTabHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
  );
  const [userPaused, setUserPaused] = useState(false);
  const decodedKeysRef = useRef<Set<CulinaryImageKey>>(new Set());
  const preloadedMapRef = useRef<Map<CulinaryImageKey, HTMLImageElement>>(new Map());
  const preloadStartedRef = useRef(false);

  const isReducedMotion = reducedMotion || systemReducedMotion;

  // Preload slides 1..N lazily using viewport-appropriate WebP srcSet; skip slide 0 (LCP preloaded) and skip rotation preloads when reduced-motion is active
  useEffect(() => {
    if (
      isReducedMotion ||
      preloadStartedRef.current ||
      typeof window === 'undefined' ||
      typeof window.Image === 'undefined'
    ) {
      return;
    }

    preloadStartedRef.current = true;
    let cancelled = false;
    const preloadedImages: HTMLImageElement[] = [];

    for (const slide of HERO_ROTATION_SLIDES.slice(1)) {
      const asset = CULINARY_IMAGES[slide.key];
      const preloader = new window.Image();
      preloader.decoding = 'async';

      const markReady = () => {
        if (cancelled) return;
        setLoadedKeys((prev) => {
          if (prev.has(slide.key)) return prev;
          const next = new Set(prev);
          next.add(slide.key);
          return next;
        });
      };

      const markFailed = () => {
        if (cancelled) return;
        setFailedKeys((prev) => {
          if (prev.has(slide.key)) return prev;
          const next = new Set(prev);
          next.add(slide.key);
          return next;
        });
      };

      preloader.onload = markReady;
      preloader.onerror = markFailed;
      preloader.sizes = HERO_IMAGE_SIZES;
      preloader.srcset = asset.webpSrcSet;
      preloader.src = pickResponsiveWebpSrc(asset);
      preloadedMapRef.current.set(slide.key, preloader);

      if (preloader.complete && preloader.naturalWidth > 0) {
        markReady();
      }
      preloadedImages.push(preloader);
    }

    return () => {
      cancelled = true;
      for (const img of preloadedImages) {
        img.onload = null;
        img.onerror = null;
      }
    };
  }, [isReducedMotion]);

  // Track prefers-reduced-motion media query dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const handleChange = () => setSystemReducedMotion(mediaQuery.matches);
    handleChange();

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    }
    mediaQuery.addListener(handleChange);
    return () => mediaQuery.removeListener(handleChange);
  }, []);

  // Pause rotation when browser tab is hidden and resume when visible
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibilityChange = () => {
      setIsTabHidden(document.visibilityState === 'hidden');
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, []);

  // Maintain stable order with zero consecutive duplicates and only verified non-broken images
  const activeSlides = useMemo(
    () =>
      HERO_ROTATION_SLIDES.filter(
        (slide) => loadedKeys.has(slide.key) && !failedKeys.has(slide.key)
      ),
    [loadedKeys, failedKeys]
  );

  const safeIndex = activeSlides.length > 0 ? activeIndex % activeSlides.length : 0;
  const activeSlide = activeSlides[safeIndex] ?? null;
  const activeAsset = activeSlide ? CULINARY_IMAGES[activeSlide.key] : null;

  // Warm decode cache once using the already-preloaded responsive Image instance
  useEffect(() => {
    if (activeSlides.length <= 1 || typeof window === 'undefined') {
      return;
    }
    const nextSlide = activeSlides[(safeIndex + 1) % activeSlides.length];
    if (decodedKeysRef.current.has(nextSlide.key)) return;
    decodedKeysRef.current.add(nextSlide.key);

    const warmup = preloadedMapRef.current.get(nextSlide.key);
    if (warmup && typeof warmup.decode === 'function') {
      warmup.decode().catch(() => {
        // Ignore abort/decode rejections; onload gating handles availability
      });
    }
  }, [activeSlides, safeIndex]);

  // Single 3000ms infinite interval cleanly restarted/disposed on eligibility changes or unmount
  const canRotate = !isReducedMotion && !isTabHidden && !userPaused && activeSlides.length > 1;

  useEffect(() => {
    if (!canRotate) {
      return;
    }

    const slideCount = activeSlides.length;
    const timerId = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slideCount);
    }, HERO_ROTATION_INTERVAL_MS);

    return () => {
      window.clearInterval(timerId);
    };
  }, [canRotate, activeSlides.length]);

  const handleImageLoad = (key: CulinaryImageKey) => {
    setLoadedKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const handleImageError = (key: CulinaryImageKey) => {
    setFailedKeys((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  return (
    <div
      className="flex flex-col"
      role="region"
      aria-roledescription="carousel"
      aria-label="Real Indian family kitchen photographs"
    >
      <div className="relative w-full aspect-[4/3] sm:aspect-[3/2] lg:min-h-[380px] rounded-xl overflow-hidden border border-[#E6DFD5] bg-[#EFE9DF]">
        {activeSlides.length === 0 ? (
          <div
            role="img"
            aria-label="Intergenerational Indian home cooking scenes"
            className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#EFE9DF]"
          >
            <Utensils className="w-7 h-7 text-[#735743] mb-2" aria-hidden="true" />
            <p className="text-xs font-medium text-[#5C4D43] max-w-xs">
              Real family kitchen photography across generations.
            </p>
          </div>
        ) : (
          activeSlides.map((slide, idx) => {
            const asset = CULINARY_IMAGES[slide.key];
            const isCurrent = idx === safeIndex;
            return (
              <picture key={slide.key} className="contents">
                <source
                  type="image/webp"
                  srcSet={asset.webpSrcSet}
                  sizes={HERO_IMAGE_SIZES}
                />
                <img
                  src={asset.src}
                  width={asset.width}
                  height={asset.height}
                  alt={asset.alt}
                  referrerPolicy="no-referrer"
                  loading={idx === 0 ? 'eager' : 'lazy'}
                  decoding="async"
                  fetchPriority={idx === 0 ? 'high' : 'auto'}
                  aria-hidden={!isCurrent}
                  onLoad={() => handleImageLoad(slide.key)}
                  onError={() => handleImageError(slide.key)}
                  className={`absolute inset-0 w-full h-full object-cover ${slide.objectPositionClass} ${
                    isReducedMotion ? '' : 'transition-opacity duration-700 ease-in-out'
                  } ${isCurrent ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'}`}
                />
              </picture>
            );
          })
        )}
      </div>

      <div className="mt-2.5 min-h-[44px] flex items-center justify-between gap-3">
        <p className="text-xs text-[#735743] leading-snug">
          {activeAsset ? (
            <>
              <span>{activeAsset.sourceLabel}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{activeAsset.caption}</span>
            </>
          ) : (
            <span>Real Family Kitchen Photo</span>
          )}
        </p>

        {activeSlides.length > 1 && (
          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-xs font-medium text-[#5C4D43] tabular-nums"
              aria-label={`Photo ${safeIndex + 1} of ${activeSlides.length}`}
            >
              {safeIndex + 1}/{activeSlides.length}
            </span>
            {!isReducedMotion && (
              <button
                type="button"
                onClick={() => setUserPaused((p) => !p)}
                aria-pressed={userPaused}
                aria-label={userPaused ? 'Resume photo rotation' : 'Pause photo rotation'}
                className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#E6DFD5] bg-white text-[#5C4D43] hover:text-[#231C18] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
              >
                {userPaused ? (
                  <Play className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
