import React from 'react';

interface HousingSilhouetteBackdropProps {
  tone?: 'dark' | 'light';
  compact?: boolean;
  className?: string;
}

/**
 * Reusable lightweight SVG neighborhood & kost roofline silhouette backdrop.
 * - tone="dark": rich deep maroon cards, banners, CTA bands & dark footers.
 * - tone="light": subtle warm maroon skyline along light footer horizons.
 */
export function HousingSilhouetteBackdrop({
  tone = 'dark',
  compact = false,
  className = '',
}: HousingSilhouetteBackdropProps) {
  const isDark = tone === 'dark';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
    >
      <svg
        viewBox="0 0 1200 180"
        preserveAspectRatio="none"
        className={`absolute inset-x-0 bottom-0 w-full ${
          compact ? 'h-[76px] sm:h-[92px]' : 'h-[115px] sm:h-[138px]'
        }`}
      >
        <path
          d="M0 180 L0 148 Q160 124 340 144 T700 132 T1020 118 L1200 130 L1200 180 Z"
          fill={isDark ? 'rgba(24, 3, 5, 0.34)' : 'rgba(121, 15, 19, 0.045)'}
        />
        <path
          d="M445 142 L445 104 Q430 98 426 84 Q436 86 444 93 Q440 74 449 62 Q456 76 453 92 Q465 82 475 84 Q468 98 453 105 L453 142 Z"
          fill={isDark ? 'rgba(22, 2, 4, 0.42)' : 'rgba(121, 15, 19, 0.05)'}
        />
        <path
          d="M845 134 L845 86 Q825 78 818 60 Q832 63 843 72 Q839 48 852 34 Q861 52 856 71 Q873 57 886 61 Q877 79 857 88 L857 134 Z"
          fill={isDark ? 'rgba(20, 2, 4, 0.44)' : 'rgba(121, 15, 19, 0.055)'}
        />
        <path
          d="M150 180 L150 146 L186 124 L222 146 L222 180 Z
             M240 180 L240 134 L288 106 L336 134 L336 180 Z
             M342 180 L342 142 L374 122 L406 142 L406 180 Z
             M585 180 L585 128 L642 98 L698 128 L698 180 Z
             M706 180 L706 116 L748 92 L790 116 L790 180 Z
             M920 180 L920 132 L968 102 L1016 132 L1016 180 Z
             M1022 180 L1022 114 L1078 82 L1134 114 L1134 180 Z"
          fill={isDark ? 'rgba(18, 2, 4, 0.54)' : 'rgba(121, 15, 19, 0.065)'}
        />
        <path
          d="M0 180 L0 164 Q260 148 540 162 T1040 150 L1200 158 L1200 180 Z"
          fill={isDark ? 'rgba(15, 1, 3, 0.64)' : 'rgba(121, 15, 19, 0.08)'}
        />
        <g
          fill={isDark ? '#E8C589' : '#790F13'}
          fillOpacity={isDark ? '0.24' : '0.09'}
        >
          <rect x="274" y="138" width="10" height="12" rx="2" />
          <rect x="292" y="138" width="10" height="12" rx="2" />
          <rect x="626" y="132" width="11" height="13" rx="2" />
          <rect x="646" y="132" width="11" height="13" rx="2" />
          <rect x="742" y="122" width="10" height="13" rx="2" />
          <rect x="960" y="136" width="10" height="12" rx="2" />
          <rect x="1062" y="120" width="12" height="14" rx="2" />
          <rect x="1084" y="120" width="12" height="14" rx="2" />
        </g>
      </svg>
    </div>
  );
}
