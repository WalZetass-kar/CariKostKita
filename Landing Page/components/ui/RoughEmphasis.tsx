'use client';

import React from 'react';

interface RoughEmphasisProps {
  children: React.ReactNode;
  className?: string;
}

/** Minimalist hand-drawn architectural house sketch and organic horizon beneath "Seperti Rumah.". */
export function RoughEmphasis({ children, className = '' }: RoughEmphasisProps) {
  return (
    <span className={`relative inline-block pb-[1.12em] sm:pb-[1.06em] ${className}`.trim()}>
      <span className="relative z-10">{children}</span>
      <svg
        aria-hidden="true"
        viewBox="0 0 340 58"
        preserveAspectRatio="xMidYMid meet"
        overflow="visible"
        className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 lg:left-0 lg:translate-x-0 w-[6.6em] max-w-[94vw] h-auto"
      >
        {/* 1. Organic underline merging smoothly into landscape ground horizon */}
        <path
          d="M 6 43 C 72 49, 148 48, 212 45 C 254 43, 296 45, 334 44"
          fill="none"
          stroke="#F5E7CE"
          strokeOpacity="0.94"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '720ms', animationDelay: '180ms' }}
        />

        {/* Secondary soft landscape ground strokes */}
        <path
          d="M 196 51 C 240 53, 286 51.5, 326 49.5"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.68"
          strokeWidth="1.2"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '520ms', animationDelay: '320ms' }}
        />
        <path
          d="M 244 54.5 C 266 55.2, 290 54.5, 308 53.5"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.52"
          strokeWidth="1.05"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '380ms', animationDelay: '440ms' }}
        />

        {/* 2. House walls descending to ground line with natural organic variation */}
        <path
          d="M 250 26 C 249.5 32, 250 39, 250.5 44.5 M 300 26.5 C 300.5 33, 300 39, 299.5 44.5"
          fill="none"
          stroke="#F5E7CE"
          strokeOpacity="0.94"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '540ms', animationDelay: '520ms' }}
        />

        {/* 3. Slightly irregular hand-drawn gabled roof + overhang eaves */}
        <path
          d="M 241 28 C 252 20, 264 13, 275 7.5 C 286 13.5, 298 20.5, 310 27.5"
          fill="none"
          stroke="#F5E7CE"
          strokeOpacity="0.96"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '620ms', animationDelay: '620ms' }}
        />

        {/* Minimalist chimney + architectural double pencil roof over-stroke */}
        <path
          d="M 258 20 C 258 16, 258.5 13, 258.5 12 C 261 11.8, 263 12, 264 12.2 C 264 14, 264 16, 264 17.5"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.82"
          strokeWidth="1.35"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '380ms', animationDelay: '660ms' }}
        />
        <path
          d="M 271 9.5 C 284 15, 298 21.5, 314 28.5"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.65"
          strokeWidth="1.15"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '420ms', animationDelay: '820ms' }}
        />

        {/* 4. Simple doorway resting cleanly on horizon */}
        <path
          d="M 262.5 44.5 C 262.5 39, 262.8 34, 263 30.5 C 266.5 30.2, 269.5 30.4, 272 30.8 C 272 34.5, 272 39.5, 271.8 44.5"
          fill="none"
          stroke="#F5E7CE"
          strokeOpacity="0.92"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '440ms', animationDelay: '880ms' }}
        />

        {/* 5. Small minimalist window frame + inner cross mullion */}
        <path
          d="M 280.5 28.5 C 284 28.2, 288 28.4, 291 28.6 C 291.2 31.5, 291 35, 290.8 37.5 C 287.5 37.7, 283.5 37.6, 280.5 37.4 C 280.3 34.5, 280.4 31.5, 280.5 28.5"
          fill="none"
          stroke="#F5E7CE"
          strokeOpacity="0.92"
          strokeWidth="1.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '400ms', animationDelay: '980ms' }}
        />
        <path
          d="M 285.7 28.7 L 285.6 37.2 M 280.8 33 L 290.6 33"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.72"
          strokeWidth="1.1"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '300ms', animationDelay: '1100ms' }}
        />

        {/* 6. Subtle architectural roof sketch accents */}
        <path
          d="M 255 15 C 258 13, 261 11.5, 264 10"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.65"
          strokeWidth="1.15"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '360ms', animationDelay: '1120ms' }}
        />
        <path
          d="M 307 17 C 311 15.5, 315 15, 319 15.5"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.65"
          strokeWidth="1.1"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '340ms', animationDelay: '1180ms' }}
        />
        <path
          d="M 312 21.5 C 315 20.5, 318 20.5, 321 21"
          fill="none"
          stroke="#D9C3A3"
          strokeOpacity="0.55"
          strokeWidth="1.05"
          strokeLinecap="round"
          pathLength={100}
          className="ckk-sketch-stroke"
          style={{ animationDuration: '320ms', animationDelay: '1220ms' }}
        />
      </svg>
    </span>
  );
}

/** Splits a hero headline into leading text and the trailing emphasis phrase. */
export function splitHeadlineEmphasis(rawHeadline: string): {
  prefix: string;
  focus: string | null;
} {
  const clean = rawHeadline.trim();
  if (!clean) {
    return { prefix: '', focus: null };
  }

  for (const suffix of ['Seperti Rumah.', 'Seperti Rumah']) {
    if (clean.endsWith(suffix) && clean.length > suffix.length) {
      return {
        prefix: clean.slice(0, clean.length - suffix.length).trimEnd(),
        focus: suffix,
      };
    }
  }

  const words = clean.split(/\s+/);
  if (words.length >= 4) {
    return {
      prefix: words.slice(0, -2).join(' '),
      focus: words.slice(-2).join(' '),
    };
  }

  return { prefix: clean, focus: null };
}
