'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Search,
  Map as MapIcon,
  LayoutGrid,
  SlidersHorizontal,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
  MapPin,
  Building2,
  ExternalLink,
  Scale,
  Sparkles,
} from 'lucide-react';
import type { AreaLandmarkItem, KostItem } from '@/lib/types';
import {
  buildKostSlug,
  calculateHaversineKm,
  formatDistanceLabel,
  formatRupiah,
  normalizeMediaUrl,
} from '@/lib/slug';
import { PEKANBARU_CAMPUSES } from '@/lib/landing-catalog';
import { KostCard } from './KostCard';
import { CompareKostModal } from './CompareKostModal';
import { KostMap } from '@/components/map/KostMap';
import { CardSkeleton, EmptyState, LoadingSpinner, StatusBadge } from '@/components/ui/Primitives';
import { useAuth, useToast } from '@/components/providers/AppProviders';

const COMMON_FACILITIES = [
  'WiFi',
  'AC',
  'Kamar Mandi Dalam',
  'Kasur',
  'Lemari',
  'Parkir Motor',
  'Parkir Mobil',
  'CCTV',
  'Dapur',
];

const PEKANBARU_AREA_PRESETS = [
  'Panam',
  'Binawidya',
  'Tuah Madani',
  'Marpoyan Damai',
  'Sukajadi',
  'Bukit Raya',
  'Rumbai',
  'Sail',
];

function MapSideKostCard({
  kost,
  distanceKm,
  selected,
  onFocusMap,
  detailBasePath = '/kost',
}: {
  kost: KostItem;
  distanceKm: number;
  selected: boolean;
  onFocusMap: () => void;
  detailBasePath?: string;
}) {
  const [imgErr, setImgErr] = useState(false);
  const coverUrl = !imgErr ? normalizeMediaUrl(kost.thumbnail_url) : null;
  const slug = buildKostSlug(kost);
  const title = kost.name || kost.nama_kost || 'Kost';
  const loc =
    [kost.district || kost.kecamatan, kost.city || kost.kota].filter(Boolean).join(', ') ||
    kost.address ||
    kost.alamat ||
    'Indonesia';
  const price = kost.harga || kost.price || kost.price_min || 0;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onFocusMap}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onFocusMap();
        }
      }}
      className={`rounded-2xl border p-3 transition cursor-pointer ${
        selected
          ? 'border-[#790F13] bg-[#FDF2F2]/70 ring-2 ring-[#790F13]/15 shadow-sm'
          : 'border-[#E8E0D5] bg-white hover:border-[#C5B9A8] hover:shadow-sm'
      }`}
    >
      <div className="flex items-start gap-3">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#F6F2EA]">
          {coverUrl ? (
            <img
              src={coverUrl}
              alt={title}
              onError={() => setImgErr(true)}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[#790F13]/50">
              <Building2 className="h-6 w-6" />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <StatusBadge status={kost.gender_type || kost.tipe_kost || 'CAMPUR'} />
            {distanceKm >= 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#F6F2EA] px-2 py-0.5 text-[10px] font-bold text-[#5C4E4B] tabular-nums">
                <MapPin className="h-3 w-3 text-[#790F13]" />
                {formatDistanceLabel(distanceKm)}
              </span>
            )}
          </div>

          <h3 className="text-sm font-extrabold text-[#261B19] line-clamp-1">{title}</h3>
          <p className="text-xs text-[#5C4E4B] line-clamp-1">{loc}</p>

          <div className="flex items-center justify-between gap-2 pt-1">
            <p className="text-xs font-extrabold text-[#790F13] tabular-nums">
              {formatRupiah(price)} <span className="font-semibold text-[#6A5D5A]">/ bln</span>
            </p>
            <Link
              href={`${detailBasePath}/${slug}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#D8CEBF] bg-white px-3 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition shrink-0"
            >
              Detail
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export function KostSearchWorkspace({
  basePath = '/cari',
  title = 'Cari Kost',
  subtitle = 'Filter lokasi, rentang harga, tipe hunian, dan fasilitas sesuai kebutuhan Anda.',
}: {
  basePath?: string;
  title?: string;
  subtitle?: string;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const detailBasePath = basePath.startsWith('/app') ? '/app/kost' : '/kost';
  const mapPanelRef = useRef<HTMLDivElement | null>(null);

  const initialLat = Number(searchParams.get('lat'));
  const initialLng = Number(searchParams.get('lng'));
  const hasInitialCoords =
    Number.isFinite(initialLat) &&
    Number.isFinite(initialLng) &&
    (initialLat !== 0 || initialLng !== 0);

  const [q, setQ] = useState(searchParams.get('q') || '');
  const [kota, setKota] = useState(searchParams.get('kota') || '');
  const [kecamatan, setKecamatan] = useState(searchParams.get('kecamatan') || '');
  const [tipeKost, setTipeKost] = useState(searchParams.get('tipe_kost') || 'ALL');
  const [hargaMin, setHargaMin] = useState(searchParams.get('harga_min') || '');
  const [hargaMax, setHargaMax] = useState(searchParams.get('harga_max') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || (hasInitialCoords ? 'TERDEKAT' : 'TERBARU'));
  const [kampusCode, setKampusCode] = useState(searchParams.get('kampus') || '');
  const [hanyaTersedia, setHanyaTersedia] = useState(searchParams.get('hanya_tersedia') === 'true');
  const [selectedFacilities, setSelectedFacilities] = useState<string[]>(() => {
    const raw = searchParams.get('fasilitas') || '';
    return raw ? raw.split(',').map((s) => s.trim()).filter(Boolean) : [];
  });
  const [page, setPage] = useState<number>(() => Math.max(1, Number(searchParams.get('page') || 1)));
  const [viewMode, setViewMode] = useState<'grid' | 'map'>(() =>
    searchParams.get('view') === 'map' ? 'map' : 'grid'
  );
  const [showFilters, setShowFilters] = useState(false);
  const [showTmpLayer, setShowTmpLayer] = useState(false);
  const [onlyNearTmp, setOnlyNearTmp] = useState(false);
  const [tmpLandmarks, setTmpLandmarks] = useState<AreaLandmarkItem[]>([]);
  const [loadingTmpLayer, setLoadingTmpLayer] = useState(false);

  const ensureTmpLandmarksLoaded = useCallback(async () => {
    if (tmpLandmarks.length > 0) return tmpLandmarks;
    setLoadingTmpLayer(true);
    try {
      const res = await fetch('/api/bff/api/v1/landmarks?category=HALTE_TMP&limit=50', {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        const rows = Array.isArray(json?.data) ? (json.data as AreaLandmarkItem[]) : [];
        setTmpLandmarks(rows);
        return rows;
      }
    } catch {
      // Ignore optional map layer load error
    } finally {
      setLoadingTmpLayer(false);
    }
    return [] as AreaLandmarkItem[];
  }, [tmpLandmarks]);

  const toggleTmpLayer = useCallback(async () => {
    const next = !showTmpLayer;
    setShowTmpLayer(next);
    if (!next) setOnlyNearTmp(false);
    if (next) {
      await ensureTmpLandmarksLoaded();
    }
  }, [showTmpLayer, ensureTmpLandmarksLoaded]);

  const toggleOnlyNearTmp = useCallback(async () => {
    const next = !onlyNearTmp;
    setOnlyNearTmp(next);
    if (next) {
      setShowTmpLayer(true);
      await ensureTmpLandmarksLoaded();
    }
  }, [onlyNearTmp, ensureTmpLandmarksLoaded]);

  // Draft state inside Filter Modal (so X / backdrop cancels without mutating live filters)
  const [draftTipeKost, setDraftTipeKost] = useState(tipeKost);
  const [draftKota, setDraftKota] = useState(kota);
  const [draftKecamatan, setDraftKecamatan] = useState(kecamatan);
  const [draftHargaMin, setDraftHargaMin] = useState(hargaMin);
  const [draftHargaMax, setDraftHargaMax] = useState(hargaMax);
  const [draftHanyaTersedia, setDraftHanyaTersedia] = useState(hanyaTersedia);
  const [draftFacilities, setDraftFacilities] = useState<string[]>(selectedFacilities);

  // Public Compare mode
  const [compareMode, setCompareMode] = useState(false);
  const [compareList, setCompareList] = useState<KostItem[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);

  const [items, setItems] = useState<KostItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());

  const [mapItems, setMapItems] = useState<KostItem[]>([]);
  const [mapTotalAll, setMapTotalAll] = useState<number | undefined>(undefined);
  const [mapLoading, setMapLoading] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [selectedMapKostId, setSelectedMapKostId] = useState<number | null>(null);
  const [mapAnchor, setMapAnchor] = useState<{ lat: number; lng: number }>(() =>
    hasInitialCoords ? { lat: initialLat, lng: initialLng } : { lat: 0.5071, lng: 101.4478 }
  );
  const [hasCustomAnchor, setHasCustomAnchor] = useState(hasInitialCoords);

  const fetchFavorites = useCallback(async () => {
    if (!user) {
      setFavoriteIds(new Set());
      return;
    }
    try {
      const res = await fetch('/api/bff/api/v1/favorites', { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const ids = new Set<number>(
          (Array.isArray(json?.data) ? json.data : [])
            .map((row: { kost_id?: number }) => Number(row.kost_id))
            .filter(Boolean)
        );
        setFavoriteIds(ids);
      }
    } catch {
      // Ignore optional favorite highlight
    }
  }, [user]);

  useEffect(() => {
    if (!showFilters) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowFilters(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showFilters]);

  useEffect(() => {
    void fetchFavorites();
  }, [fetchFavorites]);

  const buildQueryString = useCallback(
    (overridePage?: number, overrideView?: 'grid' | 'map', includePageSize = true) => {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (kota.trim()) params.set('kota', kota.trim());
      if (kecamatan.trim()) params.set('kecamatan', kecamatan.trim());
      if (tipeKost && tipeKost !== 'ALL') params.set('tipe_kost', tipeKost);
      if (hargaMin.trim()) params.set('harga_min', hargaMin.trim());
      if (hargaMax.trim()) params.set('harga_max', hargaMax.trim());
      if (selectedFacilities.length > 0) params.set('fasilitas', selectedFacilities.join(','));
      if (hanyaTersedia) params.set('hanya_tersedia', 'true');
      const resolvedSort = sort === 'TERDEKAT' && includePageSize ? 'TERBARU' : sort;
      if (resolvedSort) params.set('sort', resolvedSort);
      if (!includePageSize && (overrideView ?? viewMode) === 'map') params.set('view', 'map');
      if (!includePageSize && kampusCode) params.set('kampus', kampusCode);
      if (!includePageSize && hasCustomAnchor) {
        params.set('lat', mapAnchor.lat.toFixed(4));
        params.set('lng', mapAnchor.lng.toFixed(4));
      }
      const nextPage = overridePage ?? page;
      if (includePageSize || nextPage > 1) params.set('page', String(nextPage));
      if (includePageSize) {
        params.set('page_size', sort === 'TERDEKAT' && hasCustomAnchor ? '60' : '12');
      }
      return params.toString();
    },
    [
      q,
      kota,
      kecamatan,
      tipeKost,
      hargaMin,
      hargaMax,
      selectedFacilities,
      hanyaTersedia,
      sort,
      page,
      viewMode,
      kampusCode,
      hasCustomAnchor,
      mapAnchor.lat,
      mapAnchor.lng,
    ]
  );

  const buildMapQueryString = useCallback(() => {
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (kota.trim()) params.set('kota', kota.trim());
    if (kecamatan.trim()) params.set('kecamatan', kecamatan.trim());
    if (tipeKost && tipeKost !== 'ALL') params.set('tipe_kost', tipeKost);
    if (hargaMin.trim()) params.set('harga_min', hargaMin.trim());
    if (hargaMax.trim()) params.set('harga_max', hargaMax.trim());
    if (selectedFacilities.length > 0) params.set('fasilitas', selectedFacilities.join(','));
    if (hanyaTersedia) params.set('hanya_tersedia', 'true');
    if (sort && sort !== 'TERDEKAT') params.set('sort', sort);
    return params.toString();
  }, [q, kota, kecamatan, tipeKost, hargaMin, hargaMax, selectedFacilities, hanyaTersedia, sort]);

  const loadKosts = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    try {
      const qs = buildQueryString();
      const res = await fetch(`/api/kost?${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        setItems(Array.isArray(json?.data) ? json.data : []);
        setHasMore(Boolean(json?.pagination?.has_more));
      } else {
        setItems([]);
        setHasMore(false);
        setFetchError('Gagal memuat daftar kost dari server. Periksa koneksi Anda lalu coba lagi.');
      }
    } catch {
      setItems([]);
      setHasMore(false);
      setFetchError('Tidak dapat terhubung ke server pencarian kost.');
    } finally {
      setLoading(false);
    }
  }, [buildQueryString]);

  const loadMapKosts = useCallback(async () => {
    setMapLoading(true);
    setMapError(null);
    try {
      const qs = buildMapQueryString();
      const res = await fetch(`/api/kost/map?${qs}`, { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        const nextList = Array.isArray(json?.data) ? (json.data as KostItem[]) : [];
        setMapItems(nextList);
        setMapTotalAll(typeof json?.total_all === 'number' ? json.total_all : undefined);
        setSelectedMapKostId((prev) =>
          prev && nextList.some((item) => item.id === prev) ? prev : null
        );
      } else {
        setMapItems([]);
        setMapError('Gagal memuat titik peta kost dari server.');
      }
    } catch {
      setMapItems([]);
      setMapError('Koneksi ke layanan peta sedang bermasalah.');
    } finally {
      setMapLoading(false);
    }
  }, [buildMapQueryString]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadKosts();
    }, 220);
    return () => clearTimeout(timer);
  }, [loadKosts]);

  useEffect(() => {
    if (viewMode !== 'map') return;
    const timer = setTimeout(() => {
      void loadMapKosts();
    }, 220);
    return () => clearTimeout(timer);
  }, [viewMode, loadMapKosts]);

  // Keep browser URL synchronized with active query/filter/view state
  useEffect(() => {
    const urlQs = buildQueryString(page, viewMode, false);
    const nextHref = urlQs ? `${basePath}?${urlQs}` : basePath;
    router.replace(nextHref, { scroll: false });
  }, [basePath, buildQueryString, page, router, viewMode]);

  const activeCampusMeta = useMemo(
    () => PEKANBARU_CAMPUSES.find((c) => c.id === kampusCode) || null,
    [kampusCode]
  );

  const displayedGridItems = useMemo(() => {
    const mapped = items.map((kost) => {
      const lat = Number(kost.latitude);
      const lng = Number(kost.longitude);
      const dist =
        hasCustomAnchor && Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
          ? calculateHaversineKm(mapAnchor.lat, mapAnchor.lng, lat, lng)
          : null;
      return { kost, distanceKm: dist };
    });
    if (sort === 'TERDEKAT' && hasCustomAnchor) {
      mapped.sort((a, b) => {
        if (a.distanceKm === null && b.distanceKm === null) return 0;
        if (a.distanceKm === null) return 1;
        if (b.distanceKm === null) return -1;
        return a.distanceKm - b.distanceKm;
      });
    }
    return mapped;
  }, [items, hasCustomAnchor, mapAnchor.lat, mapAnchor.lng, sort]);

  const sortedMapItems = useMemo(() => {
    const filteredSource =
      onlyNearTmp && tmpLandmarks.length > 0
        ? mapItems.filter((kost) => {
            const lat = Number(kost.latitude);
            const lng = Number(kost.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) {
              return false;
            }
            return tmpLandmarks.some(
              (lm) => calculateHaversineKm(lat, lng, Number(lm.latitude), Number(lm.longitude)) <= 1.5
            );
          })
        : mapItems;

    const withDist = filteredSource.map((kost) => {
      const lat = Number(kost.latitude);
      const lng = Number(kost.longitude);
      const dist =
        Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)
          ? calculateHaversineKm(mapAnchor.lat, mapAnchor.lng, lat, lng)
          : -1;
      return { kost, distanceKm: dist };
    });
    withDist.sort((a, b) => {
      if (a.distanceKm < 0 && b.distanceKm < 0) return 0;
      if (a.distanceKm < 0) return 1;
      if (b.distanceKm < 0) return -1;
      return a.distanceKm - b.distanceKm;
    });
    return withDist;
  }, [mapItems, mapAnchor.lat, mapAnchor.lng, onlyNearTmp, tmpLandmarks]);

  const openFilterModal = () => {
    setDraftTipeKost(tipeKost);
    setDraftKota(kota);
    setDraftKecamatan(kecamatan);
    setDraftHargaMin(hargaMin);
    setDraftHargaMax(hargaMax);
    setDraftHanyaTersedia(hanyaTersedia);
    setDraftFacilities(selectedFacilities);
    setShowFilters(true);
  };

  const applyDraftFilters = () => {
    setPage(1);
    setTipeKost(draftTipeKost);
    setKota(draftKota);
    setKecamatan(draftKecamatan);
    setHargaMin(draftHargaMin);
    setHargaMax(draftHargaMax);
    setHanyaTersedia(draftHanyaTersedia);
    setSelectedFacilities(draftFacilities);
    setShowFilters(false);
  };

  const toggleDraftFacility = (fac: string) => {
    setDraftFacilities((prev) =>
      prev.includes(fac) ? prev.filter((item) => item !== fac) : [...prev, fac]
    );
  };

  const handleToggleCompare = (kost: KostItem) => {
    setCompareList((prev) => {
      const exists = prev.some((k) => Number(k.id) === Number(kost.id));
      if (exists) return prev.filter((k) => Number(k.id) !== Number(kost.id));
      if (prev.length >= 4) {
        toast({ title: 'Maksimal 4 kost untuk dibandingkan sekaligus', kind: 'info' });
        return prev;
      }
      return [...prev, kost];
    });
  };

  const syncUrlAndReload = (nextPage = 1) => {
    setPage(nextPage);
    const qs = buildQueryString(nextPage, viewMode, false);
    router.replace(qs ? `${basePath}?${qs}` : basePath, { scroll: false });
  };

  const toggleFacility = (fac: string) => {
    setPage(1);
    setSelectedFacilities((prev) =>
      prev.includes(fac) ? prev.filter((item) => item !== fac) : [...prev, fac]
    );
  };

  const resetAll = () => {
    setQ('');
    setKota('');
    setKecamatan('');
    setTipeKost('ALL');
    setHargaMin('');
    setHargaMax('');
    setSelectedFacilities([]);
    setHanyaTersedia(false);
    setKampusCode('');
    setHasCustomAnchor(false);
    setMapAnchor({ lat: 0.5071, lng: 101.4478 });
    setSort('TERBARU');
    setPage(1);
    router.replace(basePath, { scroll: false });
  };

  const activeFilterCount =
    [
      q.trim(),
      kota.trim(),
      kecamatan.trim(),
      tipeKost !== 'ALL',
      hargaMin.trim(),
      hargaMax.trim(),
      hanyaTersedia,
    ].filter(Boolean).length + selectedFacilities.length;

  const filterChips: { key: string; label: string; onClear: () => void }[] = [];
  if (q.trim()) {
    filterChips.push({
      key: 'q',
      label: `Kata kunci: "${q.trim()}"`,
      onClear: () => {
        setPage(1);
        setQ('');
      },
    });
  }
  if (tipeKost !== 'ALL') {
    filterChips.push({
      key: 'tipe',
      label: `Tipe: ${tipeKost}`,
      onClear: () => {
        setPage(1);
        setTipeKost('ALL');
      },
    });
  }
  if (kota.trim()) {
    filterChips.push({
      key: 'kota',
      label: `Kota: ${kota.trim()}`,
      onClear: () => {
        setPage(1);
        setKota('');
      },
    });
  }
  if (kecamatan.trim()) {
    filterChips.push({
      key: 'kecamatan',
      label: `Area: ${kecamatan.trim()}`,
      onClear: () => {
        setPage(1);
        setKecamatan('');
      },
    });
  }
  if (hargaMin.trim() || hargaMax.trim()) {
    filterChips.push({
      key: 'harga',
      label: `Harga: ${hargaMin.trim() || '0'} – ${hargaMax.trim() || '∞'}`,
      onClear: () => {
        setPage(1);
        setHargaMin('');
        setHargaMax('');
      },
    });
  }
  if (hanyaTersedia) {
    filterChips.push({
      key: 'tersedia',
      label: 'Hanya Kamar Tersedia',
      onClear: () => {
        setPage(1);
        setHanyaTersedia(false);
      },
    });
  }
  for (const fac of selectedFacilities) {
    filterChips.push({
      key: `fac-${fac}`,
      label: fac,
      onClear: () => toggleFacility(fac),
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-[#5C4E4B]">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openFilterModal}
            className={`inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold transition ${
              activeFilterCount > 0
                ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                : 'border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13]'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4 text-[#790F13]" />
            <span>Filter</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#790F13] px-1.5 text-xs font-extrabold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setCompareMode((v) => !v);
              if (compareMode) setCompareList([]);
            }}
            className={`inline-flex h-11 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
              compareMode
                ? 'border-[#790F13] bg-[#790F13] text-white'
                : 'border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13]'
            }`}
          >
            <Scale className="h-4 w-4" />
            <span>{compareMode ? 'Selesai Bandingkan' : 'Bandingkan'}</span>
          </button>

          <Link
            href={basePath.startsWith('/app') ? '/app/rekomendasi' : '/rekomendasi'}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#E8C589] bg-[#FCFAF5] px-3.5 text-xs font-extrabold text-[#790F13] hover:bg-[#E8C589]/30 transition"
          >
            <Sparkles className="h-4 w-4" />
            <span>Rekomendasi Cerdas</span>
          </Link>

          <Link
            href="/app/asisten"
            className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#790F13]/30 bg-[#FDF2F2] px-3.5 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
          >
            <Sparkles className="h-4 w-4" />
            <span>Asisten AI</span>
          </Link>

          <div className="inline-flex h-11 items-center rounded-xl border border-[#E8E0D5] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                viewMode === 'grid' ? 'bg-[#790F13] text-white' : 'text-[#5C4E4B]'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Daftar
            </button>
            <button
              type="button"
              onClick={() => setViewMode('map')}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-bold transition ${
                viewMode === 'map' ? 'bg-[#790F13] text-white' : 'text-[#5C4E4B]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" />
              Peta
            </button>
          </div>
        </div>
      </div>

      {/* Top Quick Bar */}
      <div className="rounded-2xl border border-[#E8E0D5] bg-white p-3.5 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#790F13]" />
          <input
            type="text"
            value={q}
            onChange={(e) => {
              setPage(1);
              setQ(e.target.value);
            }}
            placeholder="Cari nama kost, alamat, kecamatan, atau kampus terdekat..."
            className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-10 pr-4 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
          />
        </div>

        <div className="relative sm:w-52">
          <select
            value={sort}
            onChange={(e) => {
              setPage(1);
              setSort(e.target.value);
            }}
            aria-label="Urutkan hasil"
            className="h-11 w-full appearance-none rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] pl-3.5 pr-10 text-sm font-semibold text-[#261B19] focus:border-[#790F13] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#790F13]/15 transition"
          >
            <option value="TERBARU">Terbaru</option>
            <option value="TERMURAH">Harga Termurah</option>
            <option value="TERMAHAL">Harga Termahal</option>
            <option value="RATING">Rating Tertinggi</option>
            {hasCustomAnchor && <option value="TERDEKAT">Terdekat ke Titik</option>}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#5C4E4B]" />
        </div>

        <button
          type="button"
          onClick={() => syncUrlAndReload(1)}
          className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-[#790F13] px-5 text-sm font-extrabold text-white hover:bg-[#5F0C0F] transition whitespace-nowrap"
        >
          Terapkan
        </button>
      </div>

      {/* Filter Popup Modal */}
      {showFilters && (
        <div
          className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-black/45 p-0 sm:p-4 backdrop-blur-[2px]"
          onClick={() => setShowFilters(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="filter-popup-title"
        >
          <div
            className="w-full sm:max-w-lg max-h-[85dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#E8E0D5] bg-white shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E8E0D5] px-5 py-4 shrink-0">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-[#790F13]" />
                <h2 id="filter-popup-title" className="text-base font-extrabold text-[#261B19]">
                  Filter Pencarian Kost
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                aria-label="Tutup popup filter"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-[#5C4E4B] hover:bg-[#F6F2EA]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain p-5 space-y-5">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-[#5C4E4B]">Tipe Hunian</label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {['ALL', 'PUTRA', 'PUTRI', 'CAMPUR'].map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDraftTipeKost(t)}
                      className={`min-h-[44px] rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        draftTipeKost === t
                          ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                          : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:bg-[#F6F2EA]'
                      }`}
                    >
                      {t === 'ALL' ? 'Semua' : t}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="filter-kota" className="text-xs font-bold text-[#5C4E4B]">
                    Kota / Kabupaten
                  </label>
                  <input
                    id="filter-kota"
                    type="text"
                    value={draftKota}
                    onChange={(e) => setDraftKota(e.target.value)}
                    placeholder="Contoh: Kota Pekanbaru"
                    className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="filter-kecamatan" className="text-xs font-bold text-[#5C4E4B]">
                    Kecamatan / Area
                  </label>
                  <input
                    id="filter-kecamatan"
                    type="text"
                    value={draftKecamatan}
                    onChange={(e) => setDraftKecamatan(e.target.value)}
                    placeholder="Contoh: Binawidya, Marpoyan"
                    className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm text-[#261B19] placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-bold text-[#5C4E4B]">Area Cepat Pekanbaru</p>
                <div className="flex flex-wrap gap-1.5">
                  {PEKANBARU_AREA_PRESETS.map((area) => {
                    const selected = draftKecamatan.toLowerCase() === area.toLowerCase();
                    return (
                      <button
                        key={area}
                        type="button"
                        onClick={() => {
                          setDraftKota('Kota Pekanbaru');
                          setDraftKecamatan(selected ? '' : area);
                        }}
                        className={`min-h-[38px] rounded-lg border px-2.5 text-xs font-bold transition ${
                          selected
                            ? 'border-[#790F13] bg-[#790F13] text-white'
                            : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:border-[#790F13]'
                        }`}
                      >
                        {area}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-bold text-[#5C4E4B]">Rentang Harga / Bulan (Rp)</span>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    aria-label="Harga minimum"
                    type="number"
                    min={0}
                    step={50000}
                    value={draftHargaMin}
                    onChange={(e) => setDraftHargaMin(e.target.value)}
                    placeholder="Min"
                    className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm tabular-nums placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none"
                  />
                  <input
                    aria-label="Harga maksimum"
                    type="number"
                    min={0}
                    step={50000}
                    value={draftHargaMax}
                    onChange={(e) => setDraftHargaMax(e.target.value)}
                    placeholder="Max"
                    className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 text-sm tabular-nums placeholder:text-[#6A5D5A] focus:border-[#790F13] focus:outline-none"
                  />
                </div>
              </div>

              <label className="flex min-h-[44px] items-center gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={draftHanyaTersedia}
                  onChange={(e) => setDraftHanyaTersedia(e.target.checked)}
                  className="h-4 w-4 accent-[#790F13] rounded"
                />
                <span className="text-xs font-bold text-[#261B19]">Hanya tampilkan kamar tersedia</span>
              </label>

              <div className="space-y-2 border-t border-[#E8E0D5] pt-4">
                <p className="text-xs font-bold text-[#5C4E4B]">Fasilitas Wajib</p>
                <div className="flex flex-wrap gap-1.5">
                  {COMMON_FACILITIES.map((fac) => {
                    const active = draftFacilities.includes(fac);
                    return (
                      <button
                        key={fac}
                        type="button"
                        onClick={() => toggleDraftFacility(fac)}
                        className={`min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                          active
                            ? 'border-[#790F13] bg-[#790F13] text-white'
                            : 'border-[#E8E0D5] bg-[#FCFAF5] text-[#5C4E4B] hover:bg-[#F6F2EA]'
                        }`}
                      >
                        {fac}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-[#E8E0D5] bg-[#FCFAF5] px-5 py-3.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  resetAll();
                  setShowFilters(false);
                }}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-bold text-[#5C4E4B] hover:text-[#790F13] transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={applyDraftFilters}
                className="inline-flex h-11 flex-1 sm:flex-initial items-center justify-center rounded-xl bg-[#790F13] px-6 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                Terapkan Filter
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Results Panel (Full Width) */}
      <section className="space-y-5">
          {(filterChips.length > 0 || activeCampusMeta) && (
            <div className="flex flex-wrap items-center gap-2">
              {activeCampusMeta && (
                <button
                  type="button"
                  onClick={() => {
                    setKampusCode('');
                    setHasCustomAnchor(false);
                    setMapAnchor({ lat: 0.5071, lng: 101.4478 });
                    if (sort === 'TERDEKAT') setSort('TERBARU');
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#790F13] bg-[#790F13] px-3 text-xs font-bold text-white hover:bg-[#5F0C0F] transition"
                >
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Dekat {activeCampusMeta.shortName}</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
              {filterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onClear}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#F0CECE] bg-[#FDF2F2] px-3 text-xs font-bold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
                >
                  <span>{chip.label}</span>
                  <X className="h-3.5 w-3.5" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetAll}
                className="min-h-[38px] text-xs font-bold text-[#5C4E4B] hover:text-[#790F13] px-2.5"
              >
                Hapus Semua
              </button>
            </div>
          )}

          {viewMode === 'map' ? (
            mapLoading ? (
              <LoadingSpinner label="Memuat semua pin kost pada peta..." />
            ) : mapError ? (
              <div
                role="alert"
                className="rounded-2xl border border-[#F0CECE] bg-[#FDF2F2] p-6 text-center space-y-3"
              >
                <p className="text-sm font-extrabold text-[#790F13]">{mapError}</p>
                <button
                  type="button"
                  onClick={() => void loadMapKosts()}
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
                >
                  Muat Ulang Peta
                </button>
              </div>
            ) : sortedMapItems.length === 0 ? (
              <EmptyState
                title="Tidak ada titik kost yang cocok dengan filter"
                description="Coba ubah kata kunci lokasi, longgarkan rentang harga, atau reset filter fasilitas."
                action={
                  <button
                    type="button"
                    onClick={resetAll}
                    className="rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5F0C0F]"
                  >
                    Reset Semua Filter
                  </button>
                }
              />
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#5C4E4B]">
                  <span>
                    Menampilkan <strong className="text-[#261B19]">{sortedMapItems.length}</strong> kost
                    berkoordinat aktif (diurutkan terdekat dari titik peta)
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleTmpLayer()}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                        showTmpLayer
                          ? 'border-teal-700 bg-teal-700 text-white'
                          : 'border-[#E8C589] bg-[#FCF6EC] text-[#790F13] hover:bg-[#FDF2F2]'
                      }`}
                    >
                      {loadingTmpLayer
                        ? 'Memuat Halte TMP...'
                        : showTmpLayer
                          ? `Halte Trans Metro Aktif (${tmpLandmarks.length})`
                          : 'Tampilkan Halte Trans Metro'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleOnlyNearTmp()}
                      className={`rounded-xl border px-3 py-1.5 text-xs font-extrabold transition ${
                        onlyNearTmp
                          ? 'border-[#790F13] bg-[#790F13] text-white'
                          : 'border-[#D8CEBF] bg-white text-[#5C4E4B] hover:border-[#790F13] hover:text-[#790F13]'
                      }`}
                    >
                      {onlyNearTmp ? 'Filter: Dekat Halte TMP (<= 1,5 km)' : 'Dekat Halte TMP (<= 1,5 km)'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('grid')}
                      className="font-bold text-[#790F13] hover:underline"
                    >
                      Kembali ke tampilan daftar
                    </button>
                  </div>
                </div>
                <div ref={mapPanelRef} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  <div className="xl:col-span-7">
                    <KostMap
                      kosts={sortedMapItems.map((m) => m.kost)}
                      heightClass="h-[460px] sm:h-[520px] xl:h-[620px]"
                      selectedKostId={selectedMapKostId}
                      onSelectKost={(k) => setSelectedMapKostId(k ? k.id : null)}
                      anchor={mapAnchor}
                      onAnchorChange={(lat, lng) => {
                        setMapAnchor({ lat, lng });
                        setHasCustomAnchor(true);
                      }}
                      autoFitBounds={Boolean(q.trim() || kota.trim() || kecamatan.trim())}
                      totalAllCount={mapTotalAll}
                      detailBasePath={detailBasePath}
                      landmarks={
                        showTmpLayer
                          ? tmpLandmarks.map((lm) => ({
                              id: lm.id,
                              name: lm.name,
                              category: lm.category,
                              corridor_info: lm.corridor_info,
                              latitude: lm.latitude,
                              longitude: lm.longitude,
                            }))
                          : []
                      }
                    />
                  </div>
                  <div className="xl:col-span-5 space-y-3 xl:max-h-[620px] xl:overflow-y-auto xl:pr-1">
                    {sortedMapItems.slice(0, 60).map(({ kost, distanceKm }) => (
                      <MapSideKostCard
                        key={kost.id}
                        kost={kost}
                        distanceKm={distanceKm}
                        selected={selectedMapKostId === kost.id}
                        onFocusMap={() => {
                          setSelectedMapKostId(kost.id);
                          if (typeof window !== 'undefined' && window.innerWidth < 1280) {
                            mapPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                          }
                        }}
                        detailBasePath={detailBasePath}
                      />
                    ))}
                    {sortedMapItems.length > 60 && (
                      <p className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] px-3 py-2 text-center text-xs font-semibold text-[#5C4E4B]">
                        Menampilkan 60 kost terdekat di panel daftar. Semua {sortedMapItems.length}{' '}
                        pin tetap dapat diklik langsung di peta.
                      </p>
                    )}
                  </div>
                </div>
              </div>
            )
          ) : loading ? (
            <CardSkeleton count={6} />
          ) : fetchError ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#F0CECE] bg-[#FDF2F2] p-6 text-center space-y-3"
            >
              <p className="text-sm font-extrabold text-[#790F13]">{fetchError}</p>
              <button
                type="button"
                onClick={() => void loadKosts()}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                Muat Ulang
              </button>
            </div>
          ) : items.length === 0 ? (
            <EmptyState
              title="Tidak ada kost yang cocok dengan filter"
              description="Coba ubah kata kunci lokasi, longgarkan rentang harga, atau reset filter fasilitas."
              action={
                <button
                  type="button"
                  onClick={resetAll}
                  className="rounded-xl bg-[#790F13] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#5F0C0F]"
                >
                  Reset Semua Filter
                </button>
              }
            />
          ) : (
            <>
              <h2 className="sr-only">Hasil Pencarian Kost</h2>
              <div className="flex items-center justify-between text-xs font-semibold text-[#5C4E4B]">
                <span>Menampilkan {items.length} kost (Halaman {page})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {displayedGridItems.map(({ kost, distanceKm }) => (
                  <KostCard
                    key={kost.id}
                    kost={kost}
                    distanceKm={distanceKm}
                    distanceBadgeText={
                      distanceKm !== null && activeCampusMeta
                        ? `${distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m` : `${distanceKm.toFixed(1)} km`} dari ${activeCampusMeta.shortName}`
                        : null
                    }
                    initialFavorited={favoriteIds.has(kost.id)}
                    detailBasePath={detailBasePath}
                    compareSelectable={compareMode}
                    compareSelected={compareList.some((c) => Number(c.id) === Number(kost.id))}
                    onToggleCompare={handleToggleCompare}
                  />
                ))}
              </div>
            </>
          )}

          {/* Pagination */}
          {viewMode === 'grid' && !loading && items.length > 0 && (
            <div className="flex items-center justify-center gap-3 pt-4">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => syncUrlAndReload(Math.max(1, page - 1))}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-bold text-[#261B19] disabled:opacity-40 hover:bg-[#F6F2EA]"
              >
                <ChevronLeft className="h-4 w-4" />
                Sebelumnya
              </button>
              <span className="inline-flex min-h-[44px] items-center rounded-xl bg-[#F6F2EA] px-4 text-xs font-extrabold text-[#261B19] tabular-nums">
                Halaman {page}
              </span>
              <button
                type="button"
                disabled={!hasMore}
                onClick={() => syncUrlAndReload(page + 1)}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-bold text-[#261B19] disabled:opacity-40 hover:bg-[#F6F2EA]"
              >
                Berikutnya
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </section>

        {/* Floating Public Compare Bar */}
        {compareList.length > 0 && (
          <div className="fixed inset-x-0 bottom-20 lg:bottom-6 z-40 px-4 pointer-events-none">
            <div className="mx-auto max-w-2xl rounded-2xl border border-[#790F13]/30 bg-[#3A090B] text-white p-3.5 shadow-2xl flex flex-wrap items-center justify-between gap-3 pointer-events-auto">
              <div className="flex items-center gap-2.5 min-w-0">
                <Scale className="h-5 w-5 text-[#E8C589] shrink-0" />
                <div className="min-w-0">
                  <p className="text-xs font-extrabold truncate">
                    {compareList.length} dari 4 kost dipilih untuk dibandingkan
                  </p>
                  <p className="text-xs text-[#E8E0D5]/80 truncate">
                    {compareList.length < 2
                      ? 'Pilih minimal 1 kost lagi untuk melihat perbandingan.'
                      : 'Siap membandingkan harga, fasilitas, dan lokasi.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCompareList([])}
                  className="inline-flex min-h-[44px] items-center rounded-xl border border-white/25 px-3 text-xs font-bold text-white hover:bg-white/10"
                >
                  Reset
                </button>
                <button
                  type="button"
                  disabled={compareList.length < 2}
                  onClick={() => setCompareOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#E8C589] px-4 text-xs font-extrabold text-[#261B19] hover:bg-white disabled:opacity-45"
                >
                  <Scale className="h-4 w-4" />
                  Bandingkan Sekarang
                </button>
              </div>
            </div>
          </div>
        )}

        <CompareKostModal
          open={compareOpen}
          onClose={() => setCompareOpen(false)}
          selectedKosts={compareList}
          detailBasePath={detailBasePath}
        />
    </div>
  );
}
