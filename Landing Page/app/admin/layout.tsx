import React from 'react';
import { requireAdmin } from '@/lib/auth-server';
import { PortalShell } from '@/components/layout/PortalShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireAdmin('/admin');
  return (
    <PortalShell roleMode="admin" initialUser={user}>
      {children}
    </PortalShell>
  );
}
