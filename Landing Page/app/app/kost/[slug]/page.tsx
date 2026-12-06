import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { KostDetailView } from '@/components/kost/KostDetailView';
import { loadKostBundle } from '@/lib/kost-server';
import { parseKostIdFromSlug } from '@/lib/slug';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const id = parseKostIdFromSlug(slug);
  if (!id) {
    return { title: 'Kost Tidak Ditemukan | CariKostKita' };
  }
  const { kost } = await loadKostBundle(id);
  if (!kost) {
    return { title: 'Kost Tidak Ditemukan | CariKostKita' };
  }
  return {
    title: `${kost.name || kost.nama_kost} | Portal Pencari CariKostKita`,
  };
}

export default async function AppKostDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const id = parseKostIdFromSlug(slug);
  if (!id) notFound();

  const { kost, rooms, reviews, owner } = await loadKostBundle(id);
  if (!kost) notFound();

  return <KostDetailView kost={kost} rooms={rooms} reviews={reviews} owner={owner} portalMode />;
}
