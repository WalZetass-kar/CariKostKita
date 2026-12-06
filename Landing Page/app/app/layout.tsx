import React from 'react';
import { requireAuth } from '@/lib/auth-server';
import { PortalShell } from '@/components/layout/PortalShell';

export const dynamic = 'force-dynamic';

export default async function AppPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAuth('/app');
  return (
    <PortalShell roleMode="user" initialUser={user}>
      {children}
    </PortalShell>
  );
}
