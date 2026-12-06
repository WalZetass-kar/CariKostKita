import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';
import type { KostItem } from '@/lib/types';

export const dynamic = 'force-dynamic';

const MAP_FORWARDED_PARAMS = [
  'q',
  'provinsi',
  'kota',
  'kecamatan',
  'tipe_kost',
  'harga_min',
  'harga_max',
  'fasilitas',
  'hanya_tersedia',
  'sort',
] as const;

function toValidCoord(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

function toLeanMapKost(row: Record<string, unknown>): KostItem | null {
  const lat = toValidCoord(row.latitude);
  const lng = toValidCoord(row.longitude);
  if (
    lat === null ||
    lng === null ||
    (lat === 0 && lng === 0) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  ) {
    return null;
  }

  return {
    id: Number(row.id),
    name: String(row.name || row.nama_kost || 'Kost'),
    nama_kost: String(row.nama_kost || row.name || 'Kost'),
    address: (row.address as string | null) ?? null,
    alamat: (row.alamat as string | null) ?? (row.address as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    kota: (row.kota as string | null) ?? (row.city as string | null) ?? null,
    district: (row.district as string | null) ?? null,
    kecamatan: (row.kecamatan as string | null) ?? (row.district as string | null) ?? null,
    gender_type: (row.gender_type as string | null) ?? null,
    tipe_kost: (row.tipe_kost as string | null) ?? (row.gender_type as string | null) ?? null,
    harga: typeof row.harga === 'number' ? row.harga : toValidCoord(row.harga),
    price: typeof row.price === 'number' ? row.price : toValidCoord(row.price),
    price_min: typeof row.price_min === 'number' ? row.price_min : toValidCoord(row.price_min),
    price_max: typeof row.price_max === 'number' ? row.price_max : toValidCoord(row.price_max),
    latitude: lat,
    longitude: lng,
    thumbnail_url: (row.thumbnail_url as string | null) ?? null,
    rating_avg: typeof row.rating_avg === 'number' ? row.rating_avg : toValidCoord(row.rating_avg),
    rating_count: typeof row.rating_count === 'number' ? row.rating_count : toValidCoord(row.rating_count),
    kamar_tersedia:
      typeof row.kamar_tersedia === 'number' ? row.kamar_tersedia : toValidCoord(row.kamar_tersedia),
    status: (row.status as string | null) ?? null,
    top_facilities: Array.isArray(row.top_facilities)
      ? row.top_facilities.filter((f): f is string => typeof f === 'string').slice(0, 3)
      : undefined,
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const baseParams = new URLSearchParams();

  for (const key of MAP_FORWARDED_PARAMS) {
    const val = searchParams.get(key);
    if (val !== null && val.trim() !== '') {
      baseParams.set(key, val.trim());
    }
  }
  if (!baseParams.has('sort')) baseParams.set('sort', 'TERBARU');

  const apiUrl = getApiBaseUrl();
  const seenIds = new Set<number>();
  const mapPoints: KostItem[] = [];
  let totalAll = 0;

  try {
    let page = 1;
    let hasMore = true;

    while (hasMore && page <= 3) {
      const pageParams = new URLSearchParams(baseParams);
      pageParams.set('page', String(page));
      pageParams.set('page_size', '1000');

      const res = await fetch(`${apiUrl}/api/v1/kost?${pageParams.toString()}`, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        signal: AbortSignal.timeout(12000),
      });

      if (!res.ok) break;
      const json = await res.json();
      const rows = Array.isArray(json?.data) ? (json.data as Record<string, unknown>[]) : [];
      totalAll += rows.length;

      for (const row of rows) {
        const lean = toLeanMapKost(row);
        if (lean && Number.isFinite(lean.id) && !seenIds.has(lean.id)) {
          seenIds.add(lean.id);
          mapPoints.push(lean);
        }
      }

      hasMore = Boolean(json?.pagination?.has_more) && rows.length > 0;
      page += 1;
    }
  } catch {
    // Return partial or empty list gracefully without crashing map UI
  }

  return NextResponse.json(
    {
      data: mapPoints,
      total_all: totalAll,
      total_with_coords: mapPoints.length,
    },
    {
      status: 200,
      headers: {
        'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
      },
    }
  );
}
