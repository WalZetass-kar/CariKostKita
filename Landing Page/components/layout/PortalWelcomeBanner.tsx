'use client';

import React from 'react';
import { Home, Building2 } from 'lucide-react';
import { HousingSilhouetteBackdrop } from '@/components/layout/HousingSilhouetteBackdrop';

interface PortalWelcomeBannerProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  variant?: 'seeker' | 'owner';
  hasAttachedWidget?: boolean;
  rightAction?: React.ReactNode;
}

export function PortalWelcomeBanner({
  eyebrow,
  title,
  subtitle,
  variant = 'seeker',
  hasAttachedWidget = false,
  rightAction,
}: PortalWelcomeBannerProps) {
  const Icon = variant === 'owner' ? Building2 : Home;

  return (
    <section
      className={`relative overflow-hidden rounded-2xl border border-[#611014]/60 shadow-[0_14px_32px_rgba(58,9,11,0.16)] ${
        hasAttachedWidget
          ? 'px-5 pt-6 pb-11 sm:px-8 sm:pt-7 sm:pb-12'
          : 'px-5 py-6 sm:px-8 sm:py-7'
      }`}
      style={{
        background:
          'linear-gradient(125deg, #8D151A 0%, #580B0E 52%, #2B0507 100%)',
      }}
    >
      <HousingSilhouetteBackdrop tone="dark" />

      {/* Content row */}
      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#E8C589]">
            {eyebrow}
          </p>
          <h1 className="mt-1 text-2xl sm:text-[28px] font-extrabold text-white tracking-tight leading-snug">
            {title}
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#F8E5E5]/90 leading-relaxed">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center gap-3 self-start sm:self-center shrink-0">
          {rightAction}
          <div
            aria-hidden="true"
            className="hidden sm:flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-white/10 backdrop-blur-sm shadow-inner"
          >
            <Icon className="h-6 w-6 text-[#E8C589]" />
          </div>
        </div>
      </div>
    </section>
  );
}
