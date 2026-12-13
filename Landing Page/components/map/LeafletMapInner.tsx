'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Building2,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Search,
  X,
} from 'lucide-react';
import type { KostItem } from '@/lib/types';
import {
  buildKostSlug,
  calculateHaversineKm,
  formatDistanceLabel,
  formatRupiah,
  normalizeMediaUrl,
} from '@/lib/slug';
import { StatusBadge } from '@/components/ui/Primitives';

const PEKANBARU_CENTER: [number, number] = [0.5071, 101.4478];
const MAX_RENDERED_VIEWPORT_PINS = 320;
const MAX_RENDERED_MOBILE_PINS = 120;

function isMobileViewport(): boolean {
  return typeof window !== 'undefined' && window.innerWidth < 768;
}

const DEFAULT_PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="36" viewBox="0 0 24 24">' +
  '<circle cx="12" cy="9" r="3" fill="#FFFFFF"/>' +
  '<path fill="#6D0808" stroke="#FFFFFF" stroke-width="1.2" stroke-linejoin="round" d="M12,2C8.13,2 5,5.13 5,9c0,5.25 7,13 7,13s7,-7.75 7,-13c0,-3.87 -3.13,-7 -7,-7zm0,9.5c-1.38,0 -2.5,-1.12 -2.5,-2.5s1.12,-2.5 2.5,-2.5 2.5,1.12 2.5,2.5 -1.12,2.5 -2.5,2.5z"/>' +
  '</svg>';

const ACTIVE_PIN_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="42" height="46" viewBox="0 0 24 24">' +
  '<path fill="#8E1A14" stroke="#FFFFFF" stroke-width="1.2" stroke-linejoin="round" d="M12,2C8.13,2 5,5.13 5,9c0,5.25 7,13 7,13s7,-7.75 7,-13c0,-3.87 -3.13,-7 -7,-7z"/>' +
  '<circle cx="12" cy="9" r="3.1" fill="#E0B15A"/>' +
  '<circle cx="12" cy="9" r="1.2" fill="#FFFFFF"/>' +
  '</svg>';

let cachedDefaultPinIcon: L.DivIcon | null = null;
let cachedActivePinIcon: L.DivIcon | null = null;

function getPinIcon(active: boolean): L.DivIcon {
  if (active) {
    if (!cachedActivePinIcon) {
      cachedActivePinIcon = L.divIcon({
        className: 'ckk-map-pin ckk-map-pin--active',
        html: ACTIVE_PIN_SVG,
        iconSize: [42, 46],
        iconAnchor: [21, 44],
      });
    }
    return cachedActivePinIcon;
  }
  if (!cachedDefaultPinIcon) {
    cachedDefaultPinIcon = L.divIcon({
      className: 'ckk-map-pin',
      html: DEFAULT_PIN_SVG,
      iconSize: [32, 36],
      iconAnchor: [16, 34],
    });
  }
  return cachedDefaultPinIcon;
}

export interface MapLandmarkPin {
  id: number;
  name: string;
  category: string;
  corridor_info?: string | null;
  latitude: number;
  longitude: number;
  distance_km?: number;
}

export interface LeafletCatalogMapProps {
  kosts: KostItem[];
  heightClass?: string;
  selectedKostId?: number | null;
  onSelectKost?: (kost: KostItem | null) => void;
  anchor?: { lat: number; lng: number };
  onAnchorChange?: (lat: number, lng: number) => void;
  autoFitBounds?: boolean;
  totalAllCount?: number;
  detailBasePath?: string;
  singleLocationMode?: boolean;
  landmarks?: MapLandmarkPin[];
}

export function LeafletCatalogMap({
  kosts,
  heightClass = 'h-[460px]',
  selectedKostId = null,
  onSelectKost,
  anchor = { lat: PEKANBARU_CENTER[0], lng: PEKANBARU_CENTER[1] },
  onAnchorChange,
  autoFitBounds = false,
  totalAllCount,
  detailBasePath = '/kost',
  singleLocationMode = false,
  landmarks = [],
}: LeafletCatalogMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const pinLayerRef = useRef<L.LayerGroup | null>(null);
  const landmarkLayerRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<Map<number, L.Marker>>(new Map());
  const programmaticMoveRef = useRef(false);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const validPoints = useMemo(
    () =>
      kosts.filter((k) => {
        const lat = Number(k.latitude);
        const lng = Number(k.longitude);
        return (
          k.latitude !== null &&
          k.latitude !== undefined &&
          k.longitude !== null &&
          k.longitude !== undefined &&
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          (lat !== 0 || lng !== 0) &&
          Math.abs(lat) <= 90 &&
          Math.abs(lng) <= 180
        );
      }),
    [kosts]
  );

  const [internalSelectedKost, setInternalSelectedKost] = useState<KostItem | null>(null);
  const [showSearchAreaBtn, setShowSearchAreaBtn] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationHint, setLocationHint] = useState<string | null>(null);
  const [viewportStats, setViewportStats] = useState({ inView: 0, rendered: 0 });
  const [previewImgError, setPreviewImgError] = useState(false);

  const validPointsRef = useRef(validPoints);
  validPointsRef.current = validPoints;

  const anchorRef = useRef(anchor);
  anchorRef.current = anchor;

  const activeKost = useMemo(() => {
    if (selectedKostId !== null && selectedKostId !== undefined) {
      return validPoints.find((k) => k.id === selectedKostId) || null;
    }
    return internalSelectedKost;
  }, [internalSelectedKost, selectedKostId, validPoints]);

  const activeId = activeKost?.id ?? null;
  const activeIdRef = useRef<number | null>(activeId);
  activeIdRef.current = activeId;

  const onSelectKostRef = useRef(onSelectKost);
  onSelectKostRef.current = onSelectKost;

  const onAnchorChangeRef = useRef(onAnchorChange);
  onAnchorChangeRef.current = onAnchorChange;

  const markProgrammaticMove = (ms = 450) => {
    programmaticMoveRef.current = true;
    if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current);
    programmaticTimerRef.current = setTimeout(() => {
      programmaticMoveRef.current = false;
    }, ms);
  };

  const syncViewportPins = useRef<() => void>(() => {});
  syncViewportPins.current = () => {
    const map = mapRef.current;
    const layer = pinLayerRef.current;
    if (!map || !layer) return;

    const bounds = map.getBounds().pad(0.25);
    const center = map.getCenter();
    const currentPoints = validPointsRef.current;
    const currentSelectedId = activeIdRef.current;

    const inView: KostItem[] = [];
    for (const k of currentPoints) {
      const lat = Number(k.latitude);
      const lng = Number(k.longitude);
      if (bounds.contains([lat, lng]) || k.id === currentSelectedId) {
        inView.push(k);
      }
    }

    const pinCap = isMobileViewport() ? MAX_RENDERED_MOBILE_PINS : MAX_RENDERED_VIEWPORT_PINS;
    let renderList = inView;
    if (inView.length > pinCap) {
      const sorted = [...inView].sort((a, b) => {
        if (a.id === currentSelectedId) return -1;
        if (b.id === currentSelectedId) return 1;
        const da =
          (Number(a.latitude) - center.lat) ** 2 + (Number(a.longitude) - center.lng) ** 2;
        const db =
          (Number(b.latitude) - center.lat) ** 2 + (Number(b.longitude) - center.lng) ** 2;
        return da - db;
      });
      renderList = sorted.slice(0, pinCap);
    }

    layer.clearLayers();
    markersByIdRef.current.clear();

    for (const kost of renderList) {
      const lat = Number(kost.latitude);
      const lng = Number(kost.longitude);
      const isSelected = kost.id === currentSelectedId;
      const marker = L.marker([lat, lng], {
        icon: getPinIcon(isSelected),
        zIndexOffset: isSelected ? 1000 : 0,
        title: kost.name || kost.nama_kost || 'Kost',
      });

      marker.on('click', () => {
        setPreviewImgError(false);
        setInternalSelectedKost(kost);
        onSelectKostRef.current?.(kost);
        markProgrammaticMove(450);
        map.panTo([lat, lng], { animate: true });
      });

      marker.addTo(layer);
      markersByIdRef.current.set(kost.id, marker);
    }

    setViewportStats({ inView: inView.length, rendered: renderList.length });
  };

  // Initialize Leaflet map instance once on mount
  useEffect(() => {
    if (!containerRef.current) return;
    const mobile = isMobileViewport();
    const initialZoom = validPointsRef.current.length === 1 ? 16 : 13;

    const map = L.map(containerRef.current, {
      center: [anchorRef.current.lat, anchorRef.current.lng],
      zoom: initialZoom,
      scrollWheelZoom: !mobile,
      zoomControl: true,
      preferCanvas: true,
      fadeAnimation: !mobile,
      zoomAnimation: !mobile,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      updateWhenIdle: mobile,
      updateWhenZooming: !mobile,
      keepBuffer: mobile ? 1 : 2,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    const lmLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    pinLayerRef.current = layer;
    landmarkLayerRef.current = lmLayer;

    const handleMoveOrZoom = () => {
      syncViewportPins.current();
      if (!programmaticMoveRef.current) {
        const c = map.getCenter();
        const movedKm = calculateHaversineKm(
          anchorRef.current.lat,
          anchorRef.current.lng,
          c.lat,
          c.lng
        );
        setShowSearchAreaBtn(movedKm > 0.5);
      }
    };

    map.on('moveend', handleMoveOrZoom);
    map.on('zoomend', handleMoveOrZoom);

    syncViewportPins.current();

    return () => {
      if (programmaticTimerRef.current) clearTimeout(programmaticTimerRef.current);
      map.off('moveend', handleMoveOrZoom);
      map.off('zoomend', handleMoveOrZoom);
      map.remove();
      mapRef.current = null;
      pinLayerRef.current = null;
      landmarkLayerRef.current = null;
      markersByIdRef.current.clear();
    };
  }, []);

  // Refresh pins + optional bounds when dataset or search autoFit changes
  const datasetSignature = useMemo(
    () => `${validPoints.length}:${validPoints[0]?.id ?? ''}:${validPoints[validPoints.length - 1]?.id ?? ''}`,
    [validPoints]
  );

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (validPoints.length > 0 && autoFitBounds) {
      const bounds = L.latLngBounds(
        validPoints.map((k) => [Number(k.latitude), Number(k.longitude)] as [number, number])
      );
      markProgrammaticMove(600);
      if (validPoints.length === 1) {
        map.setView(bounds.getCenter(), 15, { animate: true });
      } else {
        map.fitBounds(bounds, { padding: [36, 36], maxZoom: 15 });
      }
    }

    syncViewportPins.current();
  }, [datasetSignature, autoFitBounds, validPoints]);

  // Update active marker and pan smoothly when parent selection changes
  useEffect(() => {
    setPreviewImgError(false);
    const map = mapRef.current;
    if (!map) return;

    if (activeKost) {
      const lat = Number(activeKost.latitude);
      const lng = Number(activeKost.longitude);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        markProgrammaticMove(500);
        map.setView([lat, lng], Math.max(map.getZoom(), 14), { animate: true });
      }
    }
    syncViewportPins.current();
  }, [activeId, activeKost]);

  // Feature J: render optional Pekanbaru landmark & Trans Metro Pekanbaru stop overlays
  useEffect(() => {
    const lmLayer = landmarkLayerRef.current;
    if (!lmLayer) return;
    lmLayer.clearLayers();
    if (!landmarks || landmarks.length === 0) return;

    const escapeHtml = (raw: string) =>
      raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    for (const lm of landmarks) {
      const lat = Number(lm.latitude);
      const lng = Number(lm.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) continue;

      const isTmp = lm.category === 'HALTE_TMP';
      const fill = isTmp ? '#0F766E' : lm.category === 'KAMPUS' ? '#B45309' : '#1D4ED8';
      const badgeText = isTmp ? 'TMP' : lm.category === 'KAMPUS' ? 'K' : 'F';
      const icon = L.divIcon({
        className: 'ckk-landmark-pin',
        html: `<div style="display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:9999px;background:${fill};color:#FFFFFF;font-size:9px;font-weight:800;border:2px solid #FFFFFF;box-shadow:0 2px 6px rgba(0,0,0,0.28);">${badgeText}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });

      const marker = L.marker([lat, lng], {
        icon,
        zIndexOffset: isTmp ? 500 : 250,
        title: lm.name,
      });

      const lines = [`<strong>${escapeHtml(lm.name)}</strong>`];
      if (lm.corridor_info) {
        lines.push(`<div style="font-size:11px;color:#0F766E;margin-top:2px;">${escapeHtml(lm.corridor_info)}</div>`);
      }
      if (lm.distance_km !== undefined && Number.isFinite(lm.distance_km)) {
        lines.push(`<div style="font-size:11px;color:#5C4E4B;margin-top:2px;">Jarak: ${escapeHtml(formatDistanceLabel(lm.distance_km))}</div>`);
      }
      marker.bindPopup(lines.join(''));
      marker.addTo(lmLayer);
    }
  }, [landmarks]);

  const handleSearchThisArea = () => {
    const map = mapRef.current;
    if (!map) return;
    const c = map.getCenter();
    setShowSearchAreaBtn(false);
    onAnchorChangeRef.current?.(c.lat, c.lng);
  };

  const handleCenterPekanbaru = () => {
    const map = mapRef.current;
    if (!map) return;
    markProgrammaticMove(500);
    setShowSearchAreaBtn(false);
    map.setView(PEKANBARU_CENTER, 13, { animate: true });
    onAnchorChangeRef.current?.(PEKANBARU_CENTER[0], PEKANBARU_CENTER[1]);
  };

  const handleLocateMe = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLocationHint('Browser Anda tidak mendukung deteksi lokasi.');
      return;
    }
    setLocating(true);
    setLocationHint(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const map = mapRef.current;
        if (map) {
          markProgrammaticMove(600);
          map.setView([lat, lng], 15, { animate: true });
        }
        setShowSearchAreaBtn(false);
        onAnchorChangeRef.current?.(lat, lng);
      },
      () => {
        setLocating(false);
        setLocationHint('Izin lokasi browser tidak aktif atau gagal terdeteksi.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const activeThumb = activeKost && !previewImgError ? normalizeMediaUrl(activeKost.thumbnail_url) : null;
  const activeDistKm =
    activeKost && activeKost.latitude !== null && activeKost.longitude !== null
      ? calculateHaversineKm(
          anchor.lat,
          anchor.lng,
          Number(activeKost.latitude),
          Number(activeKost.longitude)
        )
      : -1;

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#E8E0D5] bg-white shadow-sm">
      <div className={`relative w-full ${heightClass}`}>
        <div ref={containerRef} className="h-full w-full z-0" />

        {/* Empty State Overlay when filter returns 0 coordinates */}
        {validPoints.length === 0 && (
          <div className="absolute inset-0 z-[450] flex items-center justify-center bg-[#FCFAF5]/95 p-6 text-center backdrop-blur-sm">
            <div className="max-w-sm space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF2F2] text-[#790F13]">
                <MapPin className="h-5 w-5" />
              </div>
              <p className="text-sm font-extrabold text-[#261B19]">Koordinat Peta Belum Tersedia</p>
              <p className="text-xs text-[#5C4E4B]">
                Daftar kost pada filter saat ini belum mencantumkan titik koordinat peta.
              </p>
            </div>
          </div>
        )}

        {/* Top-Center "Urutkan dari area ini" Pill */}
        {!singleLocationMode && showSearchAreaBtn && validPoints.length > 0 && (
          <div className="pointer-events-none absolute top-3 inset-x-0 z-[450] flex justify-center px-4">
            <button
              type="button"
              onClick={handleSearchThisArea}
              className="pointer-events-auto inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-[#D8CEBF] bg-white/95 px-4 text-xs font-extrabold text-[#790F13] shadow-md backdrop-blur-sm hover:bg-[#FDF2F2] transition"
            >
              <Search className="h-3.5 w-3.5" />
              Urutkan dari area ini
            </button>
          </div>
        )}

        {/* Top-Right Map Quick Controls */}
        {!singleLocationMode && (
          <div className="absolute right-3 top-3 z-[450] flex flex-col gap-2">
            <button
              type="button"
              onClick={handleLocateMe}
              disabled={locating}
              title="Pusatkan ke lokasi saya"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white/95 px-3 text-xs font-bold text-[#261B19] shadow-sm backdrop-blur-sm hover:bg-[#F6F2EA] disabled:opacity-60 transition"
            >
              <LocateFixed className={`h-4 w-4 text-[#790F13] ${locating ? 'animate-pulse' : ''}`} />
              <span>{locating ? 'Mencari...' : 'Lokasi Saya'}</span>
            </button>
            <button
              type="button"
              onClick={handleCenterPekanbaru}
              title="Fokus peta ke Pekanbaru"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E8E0D5] bg-white/95 px-3 text-xs font-bold text-[#261B19] shadow-sm backdrop-blur-sm hover:bg-[#F6F2EA] transition"
            >
              <Compass className="h-4 w-4 text-[#790F13]" />
              <span>Pekanbaru</span>
            </button>
          </div>
        )}

        {/* Location Error Notice */}
        {locationHint && (
          <div className="absolute right-3 top-24 z-[450] max-w-[230px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-semibold text-amber-950 shadow-sm flex items-start gap-2">
            <span className="flex-1">{locationHint}</span>
            <button
              type="button"
              onClick={() => setLocationHint(null)}
              aria-label="Tutup pemberitahuan lokasi"
              className="text-amber-800 hover:text-amber-950"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Android-Style Floating Kost Preview Card */}
        {!singleLocationMode && activeKost && (
          <div className="pointer-events-none absolute inset-x-3 bottom-3 z-[500] flex justify-center">
            <div className="pointer-events-auto w-full max-w-md rounded-2xl border border-[#E8E0D5] bg-white/95 p-3 shadow-xl backdrop-blur-md">
              <div className="flex items-start gap-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#E8E0D5] bg-[#F6F2EA]">
                  {activeThumb ? (
                    <img
                      src={activeThumb}
                      alt={activeKost.name || activeKost.nama_kost || 'Kost'}
                      onError={() => setPreviewImgError(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[#790F13]/50">
                      <Building2 className="h-6 w-6" />
                    </div>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge status={activeKost.gender_type || activeKost.tipe_kost || 'CAMPUR'} />
                      {activeDistKm >= 0 && (
                        <span className="rounded-full bg-[#F6F2EA] px-2 py-0.5 text-[10px] font-bold text-[#5C4E4B] tabular-nums">
                          {formatDistanceLabel(activeDistKm)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setInternalSelectedKost(null);
                        onSelectKostRef.current?.(null);
                      }}
                      aria-label="Tutup pratinjau kost"
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#6A5D5A] hover:bg-[#F6F2EA] hover:text-[#261B19]"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="text-sm font-extrabold text-[#261B19] line-clamp-1">
                    {activeKost.name || activeKost.nama_kost || 'Kost'}
                  </p>
                  <p className="text-xs text-[#5C4E4B] line-clamp-1">
                    {[activeKost.district || activeKost.kecamatan, activeKost.city || activeKost.kota]
                      .filter(Boolean)
                      .join(', ') ||
                      activeKost.address ||
                      activeKost.alamat ||
                      'Indonesia'}
                  </p>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <p className="text-xs font-extrabold text-[#790F13] tabular-nums">
                      {formatRupiah(activeKost.harga || activeKost.price || activeKost.price_min)}{' '}
                      <span className="font-semibold text-[#6A5D5A]">/ bln</span>
                    </p>
                    <Link
                      href={`${detailBasePath}/${buildKostSlug(activeKost)}`}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-lg bg-[#790F13] px-3.5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition shrink-0"
                    >
                      Lihat Detail
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Footer Pin Status Bar */}
      <div className="border-t border-[#E8E0D5] bg-[#FCFAF5] px-4 py-2 text-xs text-[#5C4E4B] flex flex-wrap items-center justify-between gap-2">
        <span>
          {viewportStats.inView > viewportStats.rendered ? (
            <>
              Menampilkan <strong>{viewportStats.rendered}</strong> dari{' '}
              <strong>{viewportStats.inView}</strong> pin di layar — perbesar peta untuk semua titik
            </>
          ) : (
            <>
              <strong>{validPoints.length}</strong> kost aktif berkoordinat ({viewportStats.rendered}{' '}
              pin tampil di area peta
              {typeof totalAllCount === 'number' && totalAllCount > validPoints.length
                ? ` · ${totalAllCount} total properti`
                : ''}
              )
            </>
          )}
        </span>
        <span className="font-semibold text-[#790F13]">Pin CariKostKita · OpenStreetMap</span>
      </div>
    </div>
  );
}

export function LeafletLocationPicker({
  latitude,
  longitude,
  onChange,
}: {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number, lng: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;
    const center: [number, number] =
      latitude !== null && longitude !== null && Number.isFinite(latitude) && Number.isFinite(longitude)
        ? [latitude, longitude]
        : PEKANBARU_CENTER;

    const map = L.map(containerRef.current, {
      center,
      zoom: latitude !== null ? 15 : 12,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    if (latitude !== null && longitude !== null) {
      markerRef.current = L.marker([latitude, longitude], {
        icon: getPinIcon(true),
      }).addTo(map);
    }

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      if (markerRef.current) {
        markerRef.current.setLatLng([lat, lng]);
      } else {
        markerRef.current = L.marker([lat, lng], {
          icon: getPinIcon(true),
        }).addTo(map);
      }
      onChange(Number(lat.toFixed(6)), Number(lng.toFixed(6)));
    });

    return () => {
      map.remove();
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="overflow-hidden rounded-2xl border border-[#E8E0D5] bg-white">
      <div ref={containerRef} className="h-72 w-full z-0" />
      <div className="border-t border-[#E8E0D5] bg-[#FCFAF5] px-4 py-2 text-xs text-[#5C4E4B]">
        Klik titik mana pun pada peta untuk menetapkan koordinat lokasi kost secara presisi.
      </div>
    </div>
  );
}
