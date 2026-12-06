import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PublicNavbar } from '@/components/layout/PublicNavbar';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { KostDetailView } from '@/components/kost/KostDetailView';
import { SITE_URL } from '@/lib/api-config';
import { loadKostBundle } from '@/lib/kost-server';
import {
  buildKostSlug,
  extractKostImages,
  normalizeMediaUrl,
  parseKostIdFromSlug,
} from '@/lib/slug';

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
  const title = `${kost.name || kost.nama_kost} | CariKostKita`;
  const location = [kost.district, kost.city].filter(Boolean).join(', ');
  const description = (
    kost.description ||
    `Sewa kost ${kost.gender_type || ''} di ${location || 'Indonesia'}. Foto asli, fasilitas lengkap, hubungi pemilik langsung di CariKostKita.`
  ).slice(0, 155);
  const firstImg = normalizeMediaUrl(extractKostImages(kost)[0]) || `${SITE_URL}/og-placeholder.svg`;
  const canonical = `${SITE_URL}/kost/${buildKostSlug(kost)}`;

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      url: canonical,
      images: [{ url: firstImg }],
    },
  };
}

export default async function KostDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const id = parseKostIdFromSlug(slug);
  if (!id) notFound();

  const { kost, rooms, reviews, owner } = await loadKostBundle(id);
  if (!kost) notFound();

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    name: kost.name || kost.nama_kost,
    description: kost.description || undefined,
    address: kost.address || undefined,
    url: `${SITE_URL}/kost/${buildKostSlug(kost)}`,
    image: extractKostImages(kost).map((u) => normalizeMediaUrl(u)).filter(Boolean),
    priceRange: kost.price_min ? `Rp${Number(kost.price_min).toLocaleString('id-ID')}` : undefined,
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <PublicNavbar />
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-8 sm:px-6">
        <KostDetailView kost={kost} rooms={rooms} reviews={reviews} owner={owner} />
      </main>
      <PublicFooter />
    </div>
  );
}
