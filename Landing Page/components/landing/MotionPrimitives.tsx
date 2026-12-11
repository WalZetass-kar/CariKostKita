'use client';

import React, { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

type ScrollListener = () => void;

const scrollListeners = new Set<ScrollListener>();
let rafPending = false;
let boundGlobalListeners = false;

function runScrollFrame() {
  rafPending = false;
  scrollListeners.forEach((fn) => fn());
}

function scheduleScrollTick() {
  if (rafPending) return;
  rafPending = true;
  window.requestAnimationFrame(runScrollFrame);
}

function subscribeGlobalScroll(fn: ScrollListener): () => void {
  if (typeof window === 'undefined') return () => {};
  scrollListeners.add(fn);

  if (!boundGlobalListeners) {
    boundGlobalListeners = true;
    window.addEventListener('scroll', scheduleScrollTick, { passive: true });
    window.addEventListener('resize', scheduleScrollTick, { passive: true });
  }

  return () => {
    scrollListeners.delete(fn);
    if (scrollListeners.size === 0 && boundGlobalListeners) {
      boundGlobalListeners = false;
      window.removeEventListener('scroll', scheduleScrollTick);
      window.removeEventListener('resize', scheduleScrollTick);
    }
  };
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

/**
 * Top reading progress bar driven strictly by GPU transform (scaleX).
 */
export function ScrollProgressBar() {
  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const update = () => {
      const el = barRef.current;
      if (!el) return;
      if (prefersReducedMotion()) {
        el.style.transform = 'scaleX(0)';
        return;
      }
      const doc = document.documentElement;
      const maxScroll = Math.max(1, doc.scrollHeight - window.innerHeight);
      const ratio = Math.min(1, Math.max(0, window.scrollY / maxScroll));
      el.style.transform = `scaleX(${ratio.toFixed(4)})`;
    };

    update();
    return subscribeGlobalScroll(update);
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-x-0 top-0 z-[65] h-[3px] bg-transparent print:hidden"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-[#9A6518] will-change-transform"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

/**
 * Scroll-driven GPU parallax wrapper using translate3d + optional scale.
 * Automatically disables displacement on <768px screens and under prefers-reduced-motion.
 */
export function ParallaxLayer({
  speed = 0.16,
  scale = 1,
  maxOffsetPx = 48,
  className = '',
  children,
}: {
  speed?: number;
  scale?: number;
  maxOffsetPx?: number;
  className?: string;
  children?: ReactNode;
}) {
  const outerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const update = () => {
      const outer = outerRef.current;
      const inner = innerRef.current;
      if (!outer || !inner) return;

      if (prefersReducedMotion() || window.innerWidth < 768) {
        inner.style.transform = 'none';
        return;
      }

      const rect = outer.getBoundingClientRect();
      const viewportCenter = window.innerHeight * 0.5;
      const elementCenter = rect.top + rect.height * 0.5;
      const deltaFromCenter = elementCenter - viewportCenter;
      const rawOffset = deltaFromCenter * speed;
      const clamped = Math.max(-maxOffsetPx, Math.min(maxOffsetPx, rawOffset));

      inner.style.transform =
        scale !== 1
          ? `translate3d(0, ${clamped.toFixed(2)}px, 0) scale(${scale})`
          : `translate3d(0, ${clamped.toFixed(2)}px, 0)`;
    };

    update();
    return subscribeGlobalScroll(update);
  }, [speed, scale, maxOffsetPx]);

  return (
    <div ref={outerRef} className={className}>
      <div ref={innerRef} className="h-full w-full will-change-transform">
        {children}
      </div>
    </div>
  );
}

/**
 * Repeating IntersectionObserver fade + translate3d reveal (plays on scroll down & scroll back up).
 */
export function EditorialReveal({
  children,
  delayMs = 0,
  className = '',
  direction = 'up',
}: {
  children: ReactNode;
  delayMs?: number;
  className?: string;
  direction?: 'up' | 'left' | 'right' | 'scale';
}) {
  const directionClass = direction === 'up' ? '' : `ckk-editorial-reveal--${direction}`;
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const node = ref.current;
    if (!node) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
          } else {
            // Reset cleanly only when fully outside the viewport so scrolling back replays smoothly
            setVisible(false);
          }
        }
      },
      { threshold: 0.06, rootMargin: '0px 0px -16px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`ckk-editorial-reveal ${directionClass} ${visible ? 'is-visible' : ''} ${className}`}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}

/**
 * Native CSS scroll-snap horizontal rail with desktop mouse drag-to-scroll,
 * dynamic edge-fade cues, 44px prev/next controls, keyboard arrow support,
 * and synchronized GPU-driven progress indicator.
 */
export function HorizontalSnapRail({
  ariaLabel,
  children,
  headerRight,
  className = '',
  trackClassName = '',
  itemCount = 1,
  resetKey,
}: {
  ariaLabel: string;
  children: ReactNode;
  headerRight?: ReactNode;
  className?: string;
  trackClassName?: string;
  itemCount?: number;
  resetKey?: string | number;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef({ active: false, startX: 0, startLeft: 0, moved: false });
  const suppressClickRef = useRef(false);
  const [isDragging, setIsDragging] = useState(false);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(itemCount > 1);

  const syncRailState = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(0, el.scrollWidth - el.clientWidth);
    setCanPrev(el.scrollLeft > 8);
    setCanNext(maxScroll > 8 && el.scrollLeft < maxScroll - 8);

    if (progressRef.current) {
      const ratio =
        maxScroll <= 0 ? 1 : Math.min(1, Math.max(0.12, (el.scrollLeft + el.clientWidth) / el.scrollWidth));
      progressRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
    }
  }, []);

  useEffect(() => {
    if (scrollerRef.current && resetKey !== undefined) {
      scrollerRef.current.scrollLeft = 0;
    }
    syncRailState();
    const onResize = () => syncRailState();
    window.addEventListener('resize', onResize, { passive: true });

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => syncRailState());
      if (scrollerRef.current) ro.observe(scrollerRef.current);
      if (trackRef.current) ro.observe(trackRef.current);
    }

    return () => {
      window.removeEventListener('resize', onResize);
      ro?.disconnect();
    };
  }, [syncRailState, itemCount, resetKey]);

  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      const state = dragStateRef.current;
      if (!state.active || !scrollerRef.current) return;
      const dx = e.clientX - state.startX;
      if (!state.moved && Math.abs(dx) > 6) {
        state.moved = true;
        setIsDragging(true);
      }
      if (state.moved) {
        e.preventDefault();
        scrollerRef.current.scrollLeft = state.startLeft - dx;
      }
    };

    const onMouseUp = () => {
      const state = dragStateRef.current;
      if (!state.active) return;
      state.active = false;
      if (state.moved) {
        suppressClickRef.current = true;
        window.setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
      state.moved = false;
      setIsDragging(false);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !scrollerRef.current) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      startLeft: scrollerRef.current.scrollLeft,
      moved: false,
    };
  };

  const scrollByStep = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.max(280, Math.round(el.clientWidth * 0.78));
    el.scrollBy({
      left: direction * step,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    });
  };

  const edgeMask =
    canPrev && canNext
      ? 'linear-gradient(to right, transparent 0%, #000 3%, #000 97%, transparent 100%)'
      : canNext
        ? 'linear-gradient(to right, #000 0%, #000 96%, transparent 100%)'
        : canPrev
          ? 'linear-gradient(to right, transparent 0%, #000 4%, #000 100%)'
          : undefined;

  return (
    <div className={className}>
      <div
        ref={scrollerRef}
        role="region"
        aria-label={ariaLabel}
        tabIndex={0}
        onScroll={syncRailState}
        onMouseDown={handleMouseDown}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          if (suppressClickRef.current) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            scrollByStep(1);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            scrollByStep(-1);
          }
        }}
        style={
          edgeMask
            ? {
                maskImage: edgeMask,
                WebkitMaskImage: edgeMask,
              }
            : undefined
        }
        className={`overflow-x-auto px-3 py-1.5 pb-3 scroll-pl-3 ckk-hide-scrollbar select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#790F13] focus-visible:outline-offset-4 rounded-xl ${
          isDragging ? 'cursor-grabbing snap-none' : 'cursor-grab snap-x snap-mandatory'
        } ${trackClassName}`}
      >
        <div ref={trackRef} className="flex w-max min-w-full items-stretch gap-5 will-change-transform">
          {children}
        </div>
      </div>

      {/* Rail Progress + Accessible 44x44 Controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-[160px] max-w-md">
          <div className="h-[3px] flex-1 overflow-hidden rounded-full bg-[#E8E0D5]">
            <div
              ref={progressRef}
              className="h-full w-full origin-left bg-[#790F13] transition-transform duration-150 ease-out will-change-transform"
              style={{ transform: 'scaleX(0.25)' }}
            />
          </div>
          {headerRight}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => scrollByStep(-1)}
            disabled={!canPrev}
            aria-label={`Geser ${ariaLabel} ke kiri`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => scrollByStep(1)}
            disabled={!canNext}
            aria-label={`Geser ${ariaLabel} ke kanan`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] disabled:opacity-40 disabled:cursor-not-allowed transition"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}

/**
 * Infinite horizontal marquee of links. Duplicates the list once so the
 * -50% translate loops seamlessly; pauses on hover/focus; the duplicate is
 * hidden from assistive tech. Static scrollable row under reduced motion.
 */
export function HorizontalMarquee({
  ariaLabel,
  children,
}: {
  ariaLabel: string;
  children: ReactNode;
}) {
  const [paused, setPaused] = useState(false);

  return (
    <div className="ckk-marquee" data-paused={paused ? 'true' : 'false'}>
      <div className="ckk-marquee-mask" role="region" aria-label={ariaLabel}>
        <div className="ckk-marquee-track">
          <div className="flex items-center gap-2.5 pr-2.5 shrink-0">{children}</div>
          <div className="flex items-center gap-2.5 pr-2.5 shrink-0" aria-hidden="true">
            {children}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={() => setPaused((value) => !value)}
        aria-pressed={paused}
        className="ckk-marquee-toggle"
      >
        {paused ? 'Lanjutkan' : 'Jeda'}
      </button>
    </div>
  );
}

export interface StoryChapter {
  step: string;
  tag: string;
  title: string;
  summary: string;
  highlights: string[];
  mockup: string;
  mockupAlt: string;
  href: string;
  ctaLabel: string;
}

/**
 * Editorial Horizontal Storytelling:
 * - Desktop (>=1024px & motion allowed): vertical scroll smoothly translates horizontal chapter strip with sticky stage and progress indicator.
 * - Mobile / Tablet / Reduced motion: unpinned native CSS scroll-snap horizontal swipe track + prev/next controls.
 */
export function HorizontalScrollStory({
  chapters,
  heading,
  subheading,
}: {
  chapters: StoryChapter[];
  heading: string;
  subheading: string;
}) {
  const [activeIndex, setActiveIndex] = useState(0);
  const safeIdx = Math.min(activeIndex, Math.max(0, chapters.length - 1));
  const active = chapters[safeIdx];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveIndex((idx + 1) % chapters.length);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveIndex((idx - 1 + chapters.length) % chapters.length);
    }
  };

  if (!active) return null;

  return (
    <section
      id="aplikasi"
      className="relative scroll-mt-[70px] bg-[#F6F2EA] border-y border-[#E8E0D5] py-14 sm:py-20"
    >
      <div className="shell space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-xl">
            <h2 className="text-2xl sm:text-[28px] xl:text-[32px] font-extrabold tracking-tight text-[#261B19] leading-tight">
              {heading}
            </h2>
            <p className="mt-2 text-sm text-[#5C4E4B] leading-relaxed">
              {subheading}
            </p>
          </div>

          <div
            role="tablist"
            aria-label={heading}
            className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0"
          >
            {chapters.map((ch, idx) => {
              const selected = idx === safeIdx;
              return (
                <button
                  key={ch.step}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setActiveIndex(idx)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`inline-flex min-h-[44px] items-center justify-center sm:justify-start gap-2 rounded-xl border px-3.5 py-2 text-xs font-extrabold whitespace-nowrap transition ${
                    selected
                      ? 'border-[#790F13] bg-[#790F13] text-white shadow-sm'
                      : 'border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13]'
                  }`}
                >
                  <span className="tabular-nums">{ch.step}</span>
                  <span>{ch.tag}</span>
                </button>
              );
            })}
          </div>
        </div>

        <article
          role="tabpanel"
          aria-label={active.title}
          className="rounded-2xl border border-[#D8CEBF] bg-white p-6 sm:p-8 lg:p-10 shadow-sm grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-center"
        >
          <div className="md:col-span-7 space-y-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl sm:text-3xl font-extrabold text-[#7E5111] tabular-nums leading-none">
                {active.step}
              </span>
              <span className="h-4 w-px bg-[#D8CEBF]" aria-hidden="true" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#790F13]">
                {active.tag}
              </span>
            </div>

            <h3 className="text-xl sm:text-2xl xl:text-[28px] font-extrabold text-[#261B19] leading-tight tracking-tight">
              {active.title}
            </h3>

            <p className="text-sm text-[#5C4E4B] leading-relaxed">
              {active.summary}
            </p>

            <ul className="space-y-2">
              {active.highlights.map((pt) => (
                <li key={pt} className="flex items-start gap-2.5 text-sm font-medium text-[#261B19]">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#790F13]" aria-hidden="true" />
                  <span>{pt}</span>
                </li>
              ))}
            </ul>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href={active.href}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-5 text-xs sm:text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                {active.ctaLabel}
              </Link>

              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={() => setActiveIndex(Math.max(0, safeIdx - 1))}
                  disabled={safeIdx <= 0}
                  aria-label="Fitur sebelumnya"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] disabled:opacity-40 transition"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <span className="text-xs font-extrabold text-[#6A5D5A] tabular-nums px-1">
                  {String(safeIdx + 1).padStart(2, '0')} / {String(chapters.length).padStart(2, '0')}
                </span>
                <button
                  type="button"
                  onClick={() => setActiveIndex(Math.min(chapters.length - 1, safeIdx + 1))}
                  disabled={safeIdx >= chapters.length - 1}
                  aria-label="Fitur berikutnya"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] disabled:opacity-40 transition"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </div>
            </div>
          </div>

          <div className="md:col-span-5 flex items-center justify-center">
            <Image
              src={active.mockup}
              alt={active.mockupAlt}
              width={240}
              height={490}
              loading="lazy"
              decoding="async"
              className="h-auto w-auto max-h-[300px] sm:max-h-[360px] max-w-[210px] object-contain mx-auto"
              style={{ filter: 'drop-shadow(0 18px 28px rgba(48, 42, 40, 0.16))' }}
              unoptimized
            />
          </div>
        </article>
      </div>
    </section>
  );
}
