'use client';

import React, { useEffect, useRef } from 'react';
import {
  LOTTIE_GUIDE_KOST,
  LOTTIE_OFFLINE_SIGNAL,
  LOTTIE_SEARCH_KOST,
} from '@/lib/lottie-animations';

export type LottiePresetName = 'search' | 'guide' | 'offline';

const PRESET_MAP: Record<LottiePresetName, Record<string, unknown>> = {
  search: LOTTIE_SEARCH_KOST,
  guide: LOTTIE_GUIDE_KOST,
  offline: LOTTIE_OFFLINE_SIGNAL,
};

interface LottieIllustrationProps {
  name: LottiePresetName;
  size?: number;
  className?: string;
}

/** Lazy-loads lottie_light SVG player, keeping initial bundles light and honoring reduced motion. */
export function LottieIllustration({
  name,
  size = 96,
  className = '',
}: LottieIllustrationProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let destroyed = false;
    let instance: { destroy: () => void; goToAndStop: (val: number, isFrame?: boolean) => void } | null = null;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    import('lottie-web/build/player/lottie_light')
      .then((mod) => {
        if (destroyed || !containerRef.current) return;
        const player = mod.default ?? mod;
        const anim = player.loadAnimation({
          container: containerRef.current,
          renderer: 'svg',
          loop: !prefersReduced,
          autoplay: !prefersReduced,
          animationData: PRESET_MAP[name],
          rendererSettings: {
            progressiveLoad: false,
            preserveAspectRatio: 'xMidYMid meet',
          },
        });
        instance = anim;
        if (prefersReduced) {
          anim.goToAndStop(15, true);
        }
      })
      .catch(() => {});

    return () => {
      destroyed = true;
      instance?.destroy();
      if (container) container.innerHTML = '';
    };
  }, [name]);

  return (
    <div
      ref={containerRef}
      data-lottie-name={name}
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`mx-auto shrink-0 ${className}`.trim()}
    />
  );
}
