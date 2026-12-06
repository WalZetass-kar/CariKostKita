'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

/**
 * Pola seamless garis denah arsitektur minimalis (floorplan / blueprint lines)
 * dengan warna abu-abu kebiruan & marun pudar (opacity ~4.5%–5.5%).
 * Mendukung mode 'light' (section putih) dan 'dark' (Hero section marun).
 */
export function ArchitecturalGridPattern({
  variant = 'light',
}: {
  variant?: 'light' | 'dark';
}) {
  const uid = useId().replace(/:/g, '');
  const subgridId = `ckk-subgrid-${uid}`;
  const blueprintId = `ckk-blueprint-${uid}`;
  const isDark = variant === 'dark';

  const primaryStroke = isDark ? '#F6F2EA' : '#64748B';
  const accentStroke = isDark ? '#E8C589' : '#6B1218';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
      style={
        isDark
          ? undefined
          : {
              WebkitMaskImage:
                'radial-gradient(ellipse 92% 84% at 50% 50%, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.95) 72%, rgba(0,0,0,0) 100%)',
              maskImage:
                'radial-gradient(ellipse 92% 84% at 50% 50%, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0.95) 72%, rgba(0,0,0,0) 100%)',
            }
      }
    >
      <svg
        className={`h-full w-full ${isDark ? 'opacity-[0.05]' : 'opacity-[0.055]'}`}
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={subgridId}
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 20 0 L 0 0 0 20"
              fill="none"
              stroke={primaryStroke}
              strokeWidth="0.55"
              strokeOpacity="0.55"
            />
          </pattern>

          {/* Modul denah arsitektur 80x80: garis dinding, sudut siku, & busur pintu */}
          <pattern
            id={blueprintId}
            width="80"
            height="80"
            patternUnits="userSpaceOnUse"
          >
            <rect width="80" height="80" fill={`url(#${subgridId})`} />
            <path
              d="M 80 0 L 0 0 0 80"
              fill="none"
              stroke={accentStroke}
              strokeWidth="0.95"
              strokeOpacity="0.8"
            />
            {/* Simbol busur bukaan pintu minimalis */}
            <path
              d="M 20 40 A 18 18 0 0 1 38 22"
              fill="none"
              stroke={primaryStroke}
              strokeWidth="0.85"
              strokeDasharray="2.5 2.5"
            />
            <line
              x1="20"
              y1="22"
              x2="20"
              y2="40"
              stroke={primaryStroke}
              strokeWidth="0.9"
            />
            {/* Tanda persimpangan (+) & titik koordinat emas */}
            <path
              d="M -3 0 L 3 0 M 0 -3 L 0 3"
              fill="none"
              stroke={accentStroke}
              strokeWidth="1.2"
            />
            <circle cx="60" cy="60" r="1.4" fill="#C58B39" />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill={`url(#${blueprintId})`} />
      </svg>

      {!isDark && (
        <div className="absolute inset-0 bg-gradient-to-b from-white via-transparent to-white" />
      )}
    </div>
  );
}

/**
 * Garis alur perjalanan arsitektural (dashed path) untuk section 'Tiga Langkah Mudah'.
 */
export function StepJourneyPathPattern() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="hidden h-full w-full opacity-[0.06] md:block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M-40,255 C240,185 430,305 720,235 C1010,165 1200,285 1480,215"
          fill="none"
          stroke="#6B1218"
          strokeWidth="2"
          strokeDasharray="7 8"
        />
        <path
          d="M-40,275 C240,205 430,325 720,255 C1010,185 1200,305 1480,235"
          fill="none"
          stroke="#C58B39"
          strokeWidth="1.2"
          strokeDasharray="3 10"
        />
        <circle cx="280" cy="232" r="5" fill="#6B1218" />
        <circle cx="720" cy="235" r="5" fill="#C58B39" />
        <circle cx="1160" cy="240" r="5" fill="#6B1218" />
      </svg>
    </div>
  );
}

/**
 * Corak garis kontur peta kota / topografi organik bernuansa cokelat krem
 * dipadukan dengan tekstur paper grain / noise SVG super halus (opacity 3%–5.5%)
 * untuk section berlatar krem hangat (#F6F2EA): 'Dirancang Khusus' & 'FAQ'.
 */
export function CreamTopoDotPattern({
  showContours = true,
}: {
  showContours?: boolean;
}) {
  const uid = useId().replace(/:/g, '');
  const noiseId = `ckk-grain-${uid}`;
  const dotId = `ckk-dots-${uid}`;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Tekstur paper grain / noise halus berbasis SVG feTurbulence */}
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.035]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <filter id={noiseId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${noiseId})`} />
      </svg>

      {/* Dot-matrix krem gelap */}
      <svg
        className="h-full w-full opacity-[0.045]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id={dotId}
            width="24"
            height="24"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="2" cy="2" r="1.05" fill="#7A624B" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${dotId})`} />
      </svg>

      {/* Garis kontur peta kota / topografi organik */}
      {showContours && (
        <svg
          viewBox="0 0 1440 560"
          preserveAspectRatio="none"
          className="absolute inset-0 h-full w-full opacity-[0.055]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <g fill="none" stroke="#8C735B" strokeWidth="1.25">
            <path d="M-90,115 C190,30 390,205 710,130 C1030,55 1230,195 1530,95" />
            <path d="M-90,165 C210,80 420,255 740,180 C1060,105 1260,245 1530,145" />
            <path d="M-90,215 C230,130 450,305 770,230 C1090,155 1290,295 1530,195" />
            <path d="M-90,340 C220,425 490,275 830,360 C1150,440 1330,315 1530,385" />
            <path d="M-90,395 C240,480 510,330 850,415 C1170,495 1350,370 1530,440" />
            <path d="M-90,450 C260,535 530,385 870,470 C1190,550 1370,425 1530,495" />
          </g>
        </svg>
      )}
    </div>
  );
}

/**
 * Ornamen motif geometris tenun / songket Melayu modern
 * (pola belah ketupat / tampuk manggis & garis pucuk rebung yang disederhanakan)
 * di sudut kiri bawah & kanan atas Banner CTA Merah Marun (#6B1218) pada opacity 8%.
 */
export function MaroonCtaGeometricAccent() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden select-none"
    >
      {/* Sudut Kiri Bawah: Motif Belah Ketupat & Pucuk Rebung Songket Melayu */}
      <svg
        viewBox="0 0 320 320"
        className="absolute -bottom-12 -left-12 h-72 w-72 opacity-[0.08]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="none" stroke="#E8C589" strokeWidth="1.35">
          {/* Pucuk Rebung bertingkat */}
          <polygon points="20,300 95,150 170,300" />
          <polygon points="44,300 95,198 146,300" stroke="#FFFFFF" />
          <polygon points="140,300 205,175 270,300" />
          <polygon points="162,300 205,215 248,300" stroke="#FFFFFF" />
          {/* Belah Ketupat Tenun */}
          <polygon points="95,60 135,100 95,140 55,100" />
          <polygon points="95,76 119,100 95,124 71,100" stroke="#FFFFFF" />
          <circle cx="95" cy="100" r="4" fill="#E8C589" />
        </g>
      </svg>

      {/* Sudut Kanan Atas: Motif Belah Ketupat & Garis Tenun Simetris */}
      <svg
        viewBox="0 0 340 340"
        className="absolute -top-14 -right-14 h-80 w-80 opacity-[0.08]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <g fill="none" stroke="#E8C589" strokeWidth="1.35">
          {/* Belah Ketupat besar + dalam */}
          <polygon points="220,20 310,110 220,200 130,110" />
          <polygon points="220,44 286,110 220,176 154,110" stroke="#FFFFFF" />
          <polygon points="220,70 260,110 220,150 180,110" />
          <circle cx="220" cy="110" r="5" fill="#E8C589" />
          {/* Pucuk Rebung terbalik di tepi atas */}
          <polygon points="70,15 125,115 180,15" stroke="#FFFFFF" />
          <polygon points="92,15 125,78 158,15" />
          {/* Garis bingkai tenun diagonal */}
          <line x1="115" y1="220" x2="325" y2="220" strokeDasharray="5 5" />
          <line x1="155" y1="234" x2="325" y2="234" stroke="#FFFFFF" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Angka statistik dengan animasi count-up halus saat masuk viewport.
 */
export function AnimatedStatCounter({
  target,
  prefix = '',
  suffix = '',
  duration = 1400,
}: {
  target: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
}) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [displayValue, setDisplayValue] = useState<number>(target);
  const hasAnimated = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      setDisplayValue(target);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting && !hasAnimated.current) {
            hasAnimated.current = true;
            const start = performance.now();
            const tick = (now: number) => {
              const progress = Math.min((now - start) / duration, 1);
              const eased = 1 - Math.pow(1 - progress, 3);
              setDisplayValue(Math.round(eased * target));
              if (progress < 1) {
                requestAnimationFrame(tick);
              }
            };
            requestAnimationFrame(tick);
            observer.disconnect();
          }
        }
      },
      { threshold: 0.35 }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [target, duration]);

  const formatted = displayValue.toLocaleString('id-ID');
  return (
    <span ref={ref}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

/**
 * Wrapper scroll-reveal bertahap (fade-up halus) berbasis IntersectionObserver.
 */
export function RevealSection({
  children,
  className = '',
  delayMs = 0,
}: {
  children: ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold: 0.08, rootMargin: '0px 0px -30px 0px' }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={`reveal-block ${visible ? 'is-visible' : ''} ${className}`}
      style={delayMs > 0 ? { transitionDelay: `${delayMs}ms` } : undefined}
    >
      {children}
    </div>
  );
}
