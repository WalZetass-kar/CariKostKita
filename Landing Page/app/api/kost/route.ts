import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export const dynamic = 'force-dynamic';

const FORWARDED_PARAMS = [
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
  'page',
  'page_size',
] as const;

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const queryParams = new URLSearchParams();

  for (const key of FORWARDED_PARAMS) {
    const val = searchParams.get(key);
    if (val !== null && val.trim() !== '') {
      queryParams.set(key, val.trim());
    }
  }

  if (!queryParams.has('page_size')) queryParams.set('page_size', '12');
  if (!queryParams.has('sort')) queryParams.set('sort', 'TERBARU');

  const queryString = queryParams.toString();
  const primaryApiUrl = getApiBaseUrl();

  try {
    const res = await fetch(`${primaryApiUrl}/api/v1/kost?${queryString}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (res.ok) {
      const json = await res.json();
      return NextResponse.json(json, {
        status: 200,
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      });
    }
  } catch {
    // Graceful empty fallback if backend unreachable
  }

  return NextResponse.json(
    { data: [], pagination: { page: 1, page_size: Number(queryParams.get('page_size') || 12), has_more: false } },
    { status: 200 }
  );
}
