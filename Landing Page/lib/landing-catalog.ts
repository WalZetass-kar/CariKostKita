import { getApiBaseUrl } from './api-config';
import { calculateHaversineKm } from './slug';
import type { KostItem } from './types';

export interface CampusPopularKost extends KostItem {
  distanceKm: number | null;
}

export interface CampusPopularSummary {
  id: 'UNRI' | 'UIN' | 'UIR' | 'PCR' | 'UMRI' | 'UNILAK' | 'LP3I';
  shortName: string;
  fullName: string;
  areaLabel: string;
  logoUrl: string;
  lat: number;
  lng: number;
  href: string;
  count: number;
  minPrice: number | null;
  sampleKosts: CampusPopularKost[];
}

export const PEKANBARU_CAMPUSES: Array<{
  id: 'UNRI' | 'UIN' | 'UIR' | 'PCR' | 'UMRI' | 'UNILAK' | 'LP3I';
  shortName: string;
  fullName: string;
  areaLabel: string;
  logoUrl: string;
  lat: number;
  lng: number;
  keywords: string[];
  href: string;
}> = [
  {
    id: 'UNRI',
    shortName: 'UNRI',
    fullName: 'Universitas Riau (UNRI)',
    areaLabel: 'Panam • Bina Widya',
    logoUrl: '/campuses/unri.png',
    lat: 0.4791,
    lng: 101.3789,
    keywords: ['unri', 'binawidya', 'bina widya', 'panam', 'tampan', 'soebrantas', 'tuah karya'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.4791&lng=101.3789&kampus=UNRI&sort=TERDEKAT',
  },
  {
    id: 'UIN',
    shortName: 'UIN Suska',
    fullName: 'UIN Suska Riau',
    areaLabel: 'Panam • HR Soebrantas',
    logoUrl: '/campuses/uin-suska.png',
    lat: 0.4578,
    lng: 101.3655,
    keywords: ['uin', 'suska', 'soebrantas', 'panam', 'tuah madani', 'simarindun', 'garuda sakti'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.4578&lng=101.3655&kampus=UIN&sort=TERDEKAT',
  },
  {
    id: 'UIR',
    shortName: 'UIR',
    fullName: 'Universitas Islam Riau (UIR)',
    areaLabel: 'Marpoyan • Kaharuddin Nasution',
    logoUrl: '/campuses/uir.png',
    lat: 0.4431,
    lng: 101.4552,
    keywords: ['uir', 'marpoyan', 'kaharuddin', 'nasution', 'bukit raya', 'simangunsong', 'kartama'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.4431&lng=101.4552&kampus=UIR&sort=TERDEKAT',
  },
  {
    id: 'PCR',
    shortName: 'PCR',
    fullName: 'Politeknik Caltex Riau (PCR)',
    areaLabel: 'Rumbai • Umban Sari',
    logoUrl: '/campuses/pcr.png',
    lat: 0.5705,
    lng: 101.4256,
    keywords: ['pcr', 'caltex', 'umban sari', 'rumbai', 'patimura'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.5705&lng=101.4256&kampus=PCR&sort=TERDEKAT',
  },
  {
    id: 'UMRI',
    shortName: 'UMRI',
    fullName: 'Univ. Muhammadiyah Riau (UMRI)',
    areaLabel: 'Tuanku Tambusai • Tampan',
    logoUrl: '/campuses/umri.png',
    lat: 0.4979,
    lng: 101.4044,
    keywords: ['umri', 'tuanku tambusai', 'nangka', 'payung sekaki', 'labuh baru', 'delima'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.4979&lng=101.4044&kampus=UMRI&sort=TERDEKAT',
  },
  {
    id: 'UNILAK',
    shortName: 'Unilak',
    fullName: 'Univ. Lancang Kuning (Unilak)',
    areaLabel: 'Rumbai • Yos Sudarso',
    logoUrl: '/campuses/unilak.png',
    lat: 0.5762,
    lng: 101.4342,
    keywords: ['unilak', 'lancang kuning', 'yos sudarso', 'rumbai', 'umban sari'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.5762&lng=101.4342&kampus=UNILAK&sort=TERDEKAT',
  },
  {
    id: 'LP3I',
    shortName: 'LP3I Pekanbaru',
    fullName: 'Politeknik LP3I Pekanbaru',
    areaLabel: 'Bukit Raya • Jl. Taman Sari',
    logoUrl: '/campuses/lp3i.png',
    lat: 0.491,
    lng: 101.4562,
    keywords: ['lp3i', 'taman sari', 'tangkerang', 'tengkerang', 'bukit raya', 'sudirman'],
    href: '/cari?kota=Kota+Pekanbaru&lat=0.491&lng=101.4562&kampus=LP3I&sort=TERDEKAT',
  },
];

export interface CategorySummary {
  key: 'PUTRA' | 'PUTRI' | 'CAMPUR';
  label: string;
  description: string;
  count: number;
  minPrice: number | null;
  href: string;
}

export interface PopularLocationSummary {
  name: string;
  subtitle: string;
  scope: 'district' | 'city';
  count: number;
  minPrice: number | null;
  href: string;
}

export interface LandingCatalogStats {
  totalKosts: number;
  totalWithCoords: number;
  totalPekanbaru: number;
  totalCities: number;
  totalPekanbaruDistricts: number;
}

export interface LandingCatalogSummary {
  featuredKosts: KostItem[];
  stats: LandingCatalogStats;
  categorySummaries: CategorySummary[];
  popularLocations: PopularLocationSummary[];
  campusPopulars: CampusPopularSummary[];
}

const CACHE_TTL_MS = 60_000;
let cachedSummary: { expiresAt: number; data: LandingCatalogSummary } | null = null;
let inflightSummary: Promise<LandingCatalogSummary> | null = null;

function toPositiveNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function hasValidCoords(row: Record<string, unknown>): boolean {
  const lat = Number(row.latitude);
  const lng = Number(row.longitude);
  return (
    row.latitude !== null &&
    row.latitude !== undefined &&
    row.longitude !== null &&
    row.longitude !== undefined &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    (lat !== 0 || lng !== 0) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function hasRealPhoto(row: Record<string, unknown>): boolean {
  if (typeof row.thumbnail_url === 'string' && row.thumbnail_url.trim().length > 0) {
    return true;
  }
  return (
    Array.isArray(row.image_urls) &&
    row.image_urls.some((u) => typeof u === 'string' && u.trim().length > 0)
  );
}

function toLandingKostItem(row: Record<string, unknown>): KostItem {
  const topFac = Array.isArray(row.top_facilities)
    ? row.top_facilities.filter((f): f is string => typeof f === 'string').slice(0, 3)
    : undefined;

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
    harga: toPositiveNumber(row.harga),
    price: toPositiveNumber(row.price),
    price_min: toPositiveNumber(row.price_min),
    price_max: toPositiveNumber(row.price_max),
    latitude: row.latitude !== null && row.latitude !== undefined ? Number(row.latitude) : null,
    longitude: row.longitude !== null && row.longitude !== undefined ? Number(row.longitude) : null,
    thumbnail_url:
      typeof row.thumbnail_url === 'string' && row.thumbnail_url.trim()
        ? row.thumbnail_url.trim()
        : null,
    image_urls: Array.isArray(row.image_urls)
      ? row.image_urls.filter((u): u is string => typeof u === 'string' && u.trim().length > 0)
      : null,
    rating_avg: row.rating_avg !== null && row.rating_avg !== undefined ? Number(row.rating_avg) : null,
    rating_count:
      row.rating_count !== null && row.rating_count !== undefined ? Number(row.rating_count) : null,
    kamar_tersedia:
      row.kamar_tersedia !== null && row.kamar_tersedia !== undefined
        ? Number(row.kamar_tersedia)
        : null,
    status: (row.status as string | null) ?? null,
    verification_status: (row.verification_status as string | null) ?? null,
    top_facilities: topFac,
  };
}

function emptyCatalogSummary(): LandingCatalogSummary {
  return {
    featuredKosts: [],
    stats: {
      totalKosts: 0,
      totalWithCoords: 0,
      totalPekanbaru: 0,
      totalCities: 0,
      totalPekanbaruDistricts: 0,
    },
    categorySummaries: [
      {
        key: 'PUTRA',
        label: 'Kost Putra',
        description: 'Hunian khusus mahasiswa dan karyawan pria dekat kawasan kampus serta perkantoran.',
        count: 0,
        minPrice: null,
        href: '/cari?tipe_kost=PUTRA',
      },
      {
        key: 'PUTRI',
        label: 'Kost Putri',
        description: 'Hunian khusus mahasiswi dan karyawati dengan prioritas keamanan serta privasi.',
        count: 0,
        minPrice: null,
        href: '/cari?tipe_kost=PUTRI',
      },
      {
        key: 'CAMPUR',
        label: 'Kost Campur',
        description: 'Unit campuran dengan tata ruang terpisah atau rumah sewa tahunan untuk fleksibilitas lebih tinggi.',
        count: 0,
        minPrice: null,
        href: '/cari?tipe_kost=CAMPUR',
      },
    ],
    popularLocations: [],
    campusPopulars: PEKANBARU_CAMPUSES.map((c) => ({
      id: c.id,
      shortName: c.shortName,
      fullName: c.fullName,
      areaLabel: c.areaLabel,
      logoUrl: c.logoUrl,
      lat: c.lat,
      lng: c.lng,
      href: c.href,
      count: 0,
      minPrice: null,
      sampleKosts: [],
    })),
  };
}

async function fetchAndSummarizeCatalog(): Promise<LandingCatalogSummary> {
  const apiUrl = getApiBaseUrl();
  const seenIds = new Set<number>();
  const allRows: Record<string, unknown>[] = [];

  try {
    let page = 1;
    let hasMore = true;

    while (hasMore && page <= 3) {
      const res = await fetch(`${apiUrl}/api/v1/kost?page=${page}&page_size=1000&sort=TERBARU`, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(6500),
      });
      if (!res.ok) break;
      const json = await res.json();
      const rows = Array.isArray(json?.data) ? (json.data as Record<string, unknown>[]) : [];
      for (const r of rows) {
        const id = Number(r.id);
        if (Number.isFinite(id) && !seenIds.has(id)) {
          seenIds.add(id);
          allRows.push(r);
        }
      }
      hasMore = Boolean(json?.pagination?.has_more) && rows.length > 0;
      page += 1;
    }
  } catch {
    return emptyCatalogSummary();
  }

  if (allRows.length === 0) {
    return emptyCatalogSummary();
  }

  // Counters & buckets
  let totalWithCoords = 0;
  let totalPekanbaru = 0;

  const cityBuckets = new Map<string, { label: string; count: number; minPrice: number | null }>();
  const pkuDistrictBuckets = new Map<string, { label: string; count: number; minPrice: number | null }>();
  const catBuckets: Record<'PUTRA' | 'PUTRI' | 'CAMPUR', { count: number; minPrice: number | null }> = {
    PUTRA: { count: 0, minPrice: null },
    PUTRI: { count: 0, minPrice: null },
    CAMPUR: { count: 0, minPrice: null },
  };

  for (const row of allRows) {
    if (hasValidCoords(row)) totalWithCoords += 1;

    const price =
      toPositiveNumber(row.harga) ??
      toPositiveNumber(row.price_min) ??
      toPositiveNumber(row.price);

    const cityRaw = String(row.city || row.kota || '').trim();
    const districtRaw = String(row.district || row.kecamatan || '').trim();
    const isPekanbaru = cityRaw.toLowerCase().includes('pekanbaru');

    if (isPekanbaru) {
      totalPekanbaru += 1;
      if (districtRaw && !districtRaw.toLowerCase().includes('pekanbaru (riau)')) {
        const dKey = districtRaw.toLowerCase();
        const prev = pkuDistrictBuckets.get(dKey);
        const nextMin =
          price === null
            ? prev?.minPrice ?? null
            : prev?.minPrice === null || prev?.minPrice === undefined
              ? price
              : Math.min(prev.minPrice, price);
        pkuDistrictBuckets.set(dKey, {
          label: prev?.label || districtRaw,
          count: (prev?.count || 0) + 1,
          minPrice: nextMin,
        });
      }
    }

    if (cityRaw) {
      const cKey = cityRaw.toLowerCase();
      const prev = cityBuckets.get(cKey);
      const nextMin =
        price === null
          ? prev?.minPrice ?? null
          : prev?.minPrice === null || prev?.minPrice === undefined
            ? price
            : Math.min(prev.minPrice, price);
      cityBuckets.set(cKey, {
        label: prev?.label || cityRaw,
        count: (prev?.count || 0) + 1,
        minPrice: nextMin,
      });
    }

    const rawType = String(row.gender_type || row.tipe_kost || 'CAMPUR').trim().toUpperCase();
    const catKey: 'PUTRA' | 'PUTRI' | 'CAMPUR' =
      rawType === 'PUTRA' || rawType === 'PUTRI' ? rawType : 'CAMPUR';
    catBuckets[catKey].count += 1;
    if (price !== null) {
      const currentMin = catBuckets[catKey].minPrice;
      catBuckets[catKey].minPrice = currentMin === null ? price : Math.min(currentMin, price);
    }
  }

  // Prioritize real uploaded photos first, then Pekanbaru, then newest
  const rankedForFeatured = [...allRows].sort((a, b) => {
    const photoDiff = Number(hasRealPhoto(b)) - Number(hasRealPhoto(a));
    if (photoDiff !== 0) return photoDiff;

    const aPku = String(a.city || a.kota || '').toLowerCase().includes('pekanbaru') ? 1 : 0;
    const bPku = String(b.city || b.kota || '').toLowerCase().includes('pekanbaru') ? 1 : 0;
    if (bPku !== aPku) return bPku - aPku;

    return Number(b.id) - Number(a.id);
  });

  const featuredKosts = rankedForFeatured.slice(0, 10).map(toLandingKostItem);

  const pkuTopDistricts: PopularLocationSummary[] = [...pkuDistrictBuckets.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map((d) => ({
      name: d.label,
      subtitle: 'Kota Pekanbaru',
      scope: 'district',
      count: d.count,
      minPrice: d.minPrice,
      href: `/cari?kecamatan=${encodeURIComponent(d.label)}&kota=${encodeURIComponent('Kota Pekanbaru')}`,
    }));

  const otherTopCities: PopularLocationSummary[] = [...cityBuckets.values()]
    .filter((c) => !c.label.toLowerCase().includes('pekanbaru'))
    .sort((a, b) => b.count - a.count)
    .slice(0, 2)
    .map((c) => ({
      name: c.label,
      subtitle: 'Ekspansi Regional Sumatra',
      scope: 'city',
      count: c.count,
      minPrice: c.minPrice,
      href: `/cari?kota=${encodeURIComponent(c.label)}`,
    }));

  const categorySummaries: CategorySummary[] = [
    {
      key: 'PUTRA',
      label: 'Kost Putra',
      description: 'Hunian khusus mahasiswa dan pekerja pria di kawasan kampus serta pusat kota.',
      count: catBuckets.PUTRA.count,
      minPrice: catBuckets.PUTRA.minPrice,
      href: '/cari?tipe_kost=PUTRA',
    },
    {
      key: 'PUTRI',
      label: 'Kost Putri',
      description: 'Pilihan aman khusus mahasiswi dan karyawati dengan kontrol akses penghuni.',
      count: catBuckets.PUTRI.count,
      minPrice: catBuckets.PUTRI.minPrice,
      href: '/cari?tipe_kost=PUTRI',
    },
    {
      key: 'CAMPUR',
      label: 'Kost Campur',
      description: 'Unit campuran hingga rumah kontrakan tahunan untuk fleksibilitas tinggal.',
      count: catBuckets.CAMPUR.count,
      minPrice: catBuckets.CAMPUR.minPrice,
      href: '/cari?tipe_kost=CAMPUR',
    },
  ];

  const campusPopulars: CampusPopularSummary[] = PEKANBARU_CAMPUSES.map((campus) => {
    const matched: Array<{ row: Record<string, unknown>; dist: number | null; price: number | null }> = [];
    for (const row of allRows) {
      const price =
        toPositiveNumber(row.harga) ??
        toPositiveNumber(row.price_min) ??
        toPositiveNumber(row.price);
      const hasCoord = hasValidCoords(row);
      const dist = hasCoord
        ? calculateHaversineKm(campus.lat, campus.lng, Number(row.latitude), Number(row.longitude))
        : null;
      const haystack = `${row.name || ''} ${row.address || ''} ${row.district || ''} ${row.city || ''}`.toLowerCase();
      const matchesKeyword = campus.keywords.some((kw) => haystack.includes(kw));

      if ((dist !== null && dist <= 6.5) || matchesKeyword) {
        matched.push({ row, dist, price });
      }
    }

    matched.sort((a, b) => {
      const photoDiff = Number(hasRealPhoto(b.row)) - Number(hasRealPhoto(a.row));
      if (photoDiff !== 0) return photoDiff;
      const dA = a.dist ?? 99;
      const dB = b.dist ?? 99;
      if (Math.abs(dA - dB) > 0.25) return dA - dB;
      return Number(b.row.rating_avg || 0) - Number(a.row.rating_avg || 0);
    });

    const minPrice = matched.reduce<number | null>((acc, item) => {
      if (item.price === null) return acc;
      return acc === null ? item.price : Math.min(acc, item.price);
    }, null);

    return {
      id: campus.id,
      shortName: campus.shortName,
      fullName: campus.fullName,
      areaLabel: campus.areaLabel,
      logoUrl: campus.logoUrl,
      lat: campus.lat,
      lng: campus.lng,
      href: campus.href,
      count: matched.length,
      minPrice,
      sampleKosts: matched.slice(0, 3).map((item) => ({
        ...toLandingKostItem(item.row),
        distanceKm: item.dist !== null ? Number(item.dist.toFixed(1)) : null,
      })),
    };
  });

  return {
    featuredKosts,
    stats: {
      totalKosts: allRows.length,
      totalWithCoords,
      totalPekanbaru,
      totalCities: cityBuckets.size,
      totalPekanbaruDistricts: pkuDistrictBuckets.size,
    },
    categorySummaries,
    popularLocations: [...pkuTopDistricts, ...otherTopCities],
    campusPopulars,
  };
}

export async function loadLandingCatalogSummary(): Promise<LandingCatalogSummary> {
  const now = Date.now();
  if (cachedSummary && cachedSummary.expiresAt > now) {
    return cachedSummary.data;
  }

  if (!inflightSummary) {
    inflightSummary = fetchAndSummarizeCatalog()
      .then((result) => {
        if (result.stats.totalKosts > 0) {
          cachedSummary = {
            data: result,
            expiresAt: Date.now() + CACHE_TTL_MS,
          };
        }
        return result;
      })
      .finally(() => {
        inflightSummary = null;
      });
  }

  return inflightSummary;
}
