import React, { Suspense } from 'react';
import { KostSearchWorkspace } from '@/components/kost/KostSearchWorkspace';
import { CardSkeleton } from '@/components/ui/Primitives';

export default function AppCariPage() {
  return (
    <Suspense fallback={<CardSkeleton count={6} />}>
      <KostSearchWorkspace basePath="/app/cari" />
    </Suspense>
  );
}
