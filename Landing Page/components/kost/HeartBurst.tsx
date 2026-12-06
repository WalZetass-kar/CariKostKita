'use client';

import React from 'react';

const PARTICLES = [
  { tx: '0px', ty: '-26px', color: '#E11D48', size: 6 },
  { tx: '19px', ty: '-19px', color: '#E8C589', size: 5 },
  { tx: '26px', ty: '0px', color: '#790F13', size: 6 },
  { tx: '19px', ty: '19px', color: '#E8C589', size: 5 },
  { tx: '0px', ty: '26px', color: '#E11D48', size: 6 },
  { tx: '-19px', ty: '19px', color: '#E8C589', size: 5 },
  { tx: '-26px', ty: '0px', color: '#790F13', size: 6 },
  { tx: '-19px', ty: '-19px', color: '#E8C589', size: 5 },
];

export function HeartBurst({ burstKey }: { burstKey: number }) {
  if (burstKey <= 0) return null;

  return (
    <span
      key={burstKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
    >
      <span className="ckk-heart-ring" />
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          className="ckk-heart-particle"
          style={
            {
              width: `${p.size}px`,
              height: `${p.size}px`,
              backgroundColor: p.color,
              '--tx': p.tx,
              '--ty': p.ty,
              animationDelay: `${(idx % 2) * 28}ms`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
}
