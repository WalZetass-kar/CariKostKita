import { NextRequest, NextResponse } from 'next/server';

export interface WilayahOption {
  id: string;
  name: string;
}

type Level = 'provinces' | 'regencies' | 'districts' | 'villages';

const VALID_LEVELS = new Set<Level>(['provinces', 'regencies', 'districts', 'villages']);
const EMSIFA_BASE = 'https://www.emsifa.com/api-wilayah-indonesia/api';
const CACHE_TTL_MS = 1000 * 60 * 60 * 24;

const memoryCache = new Map<string, { expiresAt: number; data: WilayahOption[] }>();

const ACRONYMS = new Set(['DKI', 'DI', 'II', 'III', 'IV', 'VI', 'VII', 'VIII']);

const FALLBACK_PROVINCES: WilayahOption[] = [
  { id: '11', name: 'Aceh' },
  { id: '12', name: 'Sumatera Utara' },
  { id: '13', name: 'Sumatera Barat' },
  { id: '14', name: 'Riau' },
  { id: '15', name: 'Jambi' },
  { id: '16', name: 'Sumatera Selatan' },
  { id: '17', name: 'Bengkulu' },
  { id: '18', name: 'Lampung' },
  { id: '19', name: 'Kepulauan Bangka Belitung' },
  { id: '21', name: 'Kepulauan Riau' },
  { id: '31', name: 'DKI Jakarta' },
  { id: '32', name: 'Jawa Barat' },
  { id: '33', name: 'Jawa Tengah' },
  { id: '34', name: 'DI Yogyakarta' },
  { id: '35', name: 'Jawa Timur' },
  { id: '36', name: 'Banten' },
  { id: '51', name: 'Bali' },
  { id: '61', name: 'Kalimantan Barat' },
  { id: '63', name: 'Kalimantan Selatan' },
  { id: '64', name: 'Kalimantan Timur' },
  { id: '73', name: 'Sulawesi Selatan' },
];

const FALLBACK_RIAU_REGENCIES: WilayahOption[] = [
  { id: '1471', name: 'Kota Pekanbaru' },
  { id: '1473', name: 'Kota Dumai' },
  { id: '1406', name: 'Kabupaten Kampar' },
  { id: '1405', name: 'Kabupaten Siak' },
  { id: '1404', name: 'Kabupaten Pelalawan' },
  { id: '1408', name: 'Kabupaten Bengkalis' },
];

const FALLBACK_PEKANBARU_DISTRICTS: WilayahOption[] = [
  { id: '1471010', name: 'Tampan' },
  { id: '1471012', name: 'Tuah Madani' },
  { id: '1471013', name: 'Binawidya' },
  { id: '1471011', name: 'Payung Sekaki' },
  { id: '1471020', name: 'Bukit Raya' },
  { id: '1471021', name: 'Marpoyan Damai' },
  { id: '1471022', name: 'Tenayan Raya' },
  { id: '1471023', name: 'Kulim' },
  { id: '1471030', name: 'Limapuluh' },
  { id: '1471040', name: 'Sail' },
  { id: '1471050', name: 'Pekanbaru Kota' },
  { id: '1471060', name: 'Sukajadi' },
  { id: '1471070', name: 'Senapelan' },
  { id: '1471080', name: 'Rumbai' },
  { id: '1471081', name: 'Rumbai Barat' },
  { id: '1471082', name: 'Rumbai Timur' },
];

/** Collapse spaced single letters (e.g. "KABUPATEN S I A K") and convert Kemendagri UPPERCASE to Title Case. */
function formatWilayahName(raw: string): string {
  const collapsed = raw.trim().replace(/\b([A-Z])(?:\s+([A-Z])){2,}\b/g, (match) =>
    match.replace(/\s+/g, '')
  );

  return collapsed
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const upper = word.toUpperCase();
      if (ACRONYMS.has(upper)) return upper;
      return upper.charAt(0) + upper.slice(1).toLowerCase();
    })
    .join(' ');
}

function getFallback(level: Level, parentId: string): WilayahOption[] | null {
  if (level === 'provinces') return FALLBACK_PROVINCES;
  if (level === 'regencies' && parentId === '14') return FALLBACK_RIAU_REGENCIES;
  if (level === 'districts' && parentId === '1471') return FALLBACK_PEKANBARU_DISTRICTS;
  return null;
}

export async function GET(req: NextRequest) {
  const level = req.nextUrl.searchParams.get('level') as Level | null;
  const parentId = (req.nextUrl.searchParams.get('parentId') || '').trim();

  if (!level || !VALID_LEVELS.has(level)) {
    return NextResponse.json({ error: 'Parameter level tidak valid.' }, { status: 400 });
  }

  if (level !== 'provinces' && !/^\d{1,12}$/.test(parentId)) {
    return NextResponse.json({ error: 'Parameter parentId tidak valid.' }, { status: 400 });
  }

  const cacheKey = level === 'provinces' ? 'provinces' : `${level}:${parentId}`;
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json(
      { data: cached.data, source: 'cache' },
      { headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' } }
    );
  }

  const upstreamUrl =
    level === 'provinces' ? `${EMSIFA_BASE}/provinces.json` : `${EMSIFA_BASE}/${level}/${parentId}.json`;

  try {
    const res = await fetch(upstreamUrl, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'Mozilla/5.0 (compatible; CariKostKita/1.0)',
      },
      signal: AbortSignal.timeout(7000),
      next: { revalidate: 86400 },
    });

    if (!res.ok) {
      throw new Error(`Upstream status ${res.status}`);
    }

    const rawList = (await res.json()) as Array<{ id?: string | number; name?: string }>;
    const normalized: WilayahOption[] = Array.isArray(rawList)
      ? rawList
          .filter((item) => item && item.id && item.name)
          .map((item) => ({
            id: String(item.id),
            name: formatWilayahName(String(item.name)),
          }))
      : [];

    if (normalized.length > 0) {
      memoryCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, data: normalized });
      return NextResponse.json(
        { data: normalized, source: 'emsifa' },
        { headers: { 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' } }
      );
    }
  } catch {
    const fallback = getFallback(level, parentId);
    if (fallback) {
      return NextResponse.json({ data: fallback, source: 'fallback' });
    }
    return NextResponse.json(
      { data: [], source: 'unavailable', error: 'Daftar wilayah sementara tidak dapat dimuat.' },
      { status: 502 }
    );
  }

  return NextResponse.json({ data: [], source: 'empty' });
}
