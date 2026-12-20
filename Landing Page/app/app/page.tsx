'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { Heart, MessageSquare, CalendarCheck, Bell, ArrowRight, MapPin, LocateFixed, Users, FileText, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '@/components/providers/AppProviders';
import { SearchWidget } from '@/components/kost/SearchWidget';
import { KostCard } from '@/components/kost/KostCard';
import { StoryFeedSection } from '@/components/stories/StoryFeedSection';
import { PortalWelcomeBanner } from '@/components/layout/PortalWelcomeBanner';
import { CardSkeleton, StatCard, StatGridSkeleton } from '@/components/ui/Primitives';
import { calculateHaversineKm } from '@/lib/slug';
import type { BookingItem, KostItem, LeaseContractItem, NotificationItem, SurveyItem } from '@/lib/types';

const DEFAULT_ANCHOR = { lat: 0.5071, lng: 101.4478, isUserGps: false };

export default function AppHomePage() {
  const { user } = useAuth();
  const [recommended, setRecommended] = useState<KostItem[]>([]);
  const [mapCandidates, setMapCandidates] = useState<KostItem[]>([]);
  const [latest, setLatest] = useState<KostItem[]>([]);
  const [userAnchor, setUserAnchor] = useState(DEFAULT_ANCHOR);
  const [locating, setLocating] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());
  const [bookingsCount, setBookingsCount] = useState(0);
  const [surveysCount, setSurveysCount] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [recentNotifs, setRecentNotifs] = useState<NotificationItem[]>([]);
  const [alertContracts, setAlertContracts] = useState<LeaseContractItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingStats, setLoadingStats] = useState(true);
  const nearestScrollRef = useRef<HTMLDivElement | null>(null);

  const scrollNearestBy = (delta: number) => {
    nearestScrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const detectLocation = useCallback((silent = false) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    if (!silent) setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserAnchor({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          isUserGps: true,
        });
        if (!silent) setLocating(false);
      },
      () => {
        if (!silent) setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 180000 }
    );
  }, []);

  useEffect(() => {
    detectLocation(true);
  }, [detectLocation]);

  useEffect(() => {
    let active = true;

    async function loadFastCards() {
      try {
        const [smartRes, latestRes] = await Promise.all([
          fetch('/api/bff/api/v1/kost/smart-match?limit=6', { cache: 'no-store' }).catch(() => null),
          fetch('/api/kost?page=1&page_size=12&sort=TERBARU', { cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;

        const latestJson = latestRes && latestRes.ok ? await latestRes.json() : { data: [] };
        const latestList = Array.isArray(latestJson?.data) ? (latestJson.data as KostItem[]) : [];
        setLatest(latestList);
        setMapCandidates((prev) => (prev.length > 0 ? prev : latestList));

        const smartJson = smartRes && smartRes.ok ? await smartRes.json() : { data: [] };
        const smartList = Array.isArray(smartJson?.data) ? (smartJson.data as KostItem[]) : [];
        setRecommended(smartList.length > 0 ? smartList : latestList.slice(0, 6));
      } finally {
        if (active) setLoading(false);
      }
    }

    async function loadMapCandidates() {
      try {
        const nearestRes = await fetch('/api/kost/map', { cache: 'no-store' }).catch(() => null);
        if (!active || !nearestRes || !nearestRes.ok) return;
        const nearestJson = await nearestRes.json();
        const nearestList = Array.isArray(nearestJson?.data) ? (nearestJson.data as KostItem[]) : [];
        if (nearestList.length > 0) setMapCandidates(nearestList);
      } catch {
        // Keep latestList fallback when map endpoint fails
      }
    }

    async function loadStats() {
      try {
        const [favRes, bookRes, survRes, notifRes, contractRes] = await Promise.all([
          fetch('/api/bff/api/v1/favorites', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/bookings?scope=seeker&page_size=20', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/surveys?scope=seeker&page_size=20', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/notifications?page_size=5', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
          fetch('/api/bff/api/v1/contracts?scope=seeker&page_size=20', { credentials: 'same-origin', cache: 'no-store' }).catch(() => null),
        ]);
        if (!active) return;

        if (favRes && favRes.ok) {
          const favJson = await favRes.json();
          const fList = Array.isArray(favJson?.data) ? favJson.data : [];
          setFavoriteIds(new Set(fList.map((r: { kost_id?: number }) => Number(r.kost_id)).filter(Boolean)));
        }

        if (bookRes && bookRes.ok) {
          const bJson = await bookRes.json();
          const bList = Array.isArray(bJson?.data) ? (bJson.data as BookingItem[]) : [];
          setBookingsCount(bList.length);
        }

        if (survRes && survRes.ok) {
          const sJson = await survRes.json();
          const sList = Array.isArray(sJson?.data) ? (sJson.data as SurveyItem[]) : [];
          setSurveysCount(sList.length);
        }

        if (notifRes && notifRes.ok) {
          const nJson = await notifRes.json();
          const nList = Array.isArray(nJson?.data) ? (nJson.data as NotificationItem[]) : [];
          setRecentNotifs(nList);
          setUnreadNotif(nList.filter((n) => !n.is_read).length);
        }

        if (contractRes && contractRes.ok) {
          const cJson = await contractRes.json();
          const cList = Array.isArray(cJson?.data) ? (cJson.data as LeaseContractItem[]) : [];
          setAlertContracts(
            cList.filter(
              (c) =>
                c.status === 'MENUNGGU_TTD_PENGHUNI' ||
                c.status === 'MENUNGGU_PERPANJANGAN' ||
                c.due_stage === 'H-7' ||
                c.due_stage === 'H-3' ||
                c.due_stage === 'LEWAT'
            )
          );
        }
      } finally {
        if (active) setLoadingStats(false);
      }
    }

    void loadFastCards();
    void loadMapCandidates();
    void loadStats();
    return () => {
      active = false;
    };
  }, []);

  const nearestTenKosts = useMemo(() => {
    const source = mapCandidates.length > 0 ? mapCandidates : latest;
    return source
      .map((kost) => {
        const lat = Number(kost.latitude);
        const lng = Number(kost.longitude);
        const hasCoord =
          kost.latitude !== null &&
          kost.latitude !== undefined &&
          kost.longitude !== null &&
          kost.longitude !== undefined &&
          Number.isFinite(lat) &&
          Number.isFinite(lng) &&
          (lat !== 0 || lng !== 0);
        const distanceKm = hasCoord
          ? calculateHaversineKm(userAnchor.lat, userAnchor.lng, lat, lng)
          : Number.POSITIVE_INFINITY;
        return { kost, distanceKm };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 10);
  }, [mapCandidates, latest, userAnchor.lat, userAnchor.lng]);

  const popularAreas = Array.from(
    new Set(
      [...recommended, ...latest]
        .map((k) => k.district || k.city)
        .filter((v): v is string => Boolean(v && v.trim()))
    )
  ).slice(0, 6);

  return (
    <div className="space-y-8">
      <div>
        <PortalWelcomeBanner
          eyebrow="Portal Pencari Kost"
          title={`Selamat datang, ${user?.nama || 'Pencari Kost'}!`}
          subtitle={
            userAnchor.isUserGps
              ? 'GPS aktif — menampilkan rekomendasi kost terdekat dari posisi Anda sekarang.'
              : 'Temukan kost ideal, pantau favorit, dan kelola jadwal survei serta pemesanan dalam satu tempat.'
          }
          variant="seeker"
          hasAttachedWidget
        />
        <div className="relative z-20 -mt-7 sm:-mt-8 mx-2 sm:mx-5">
          <SearchWidget targetPath="/app/cari" variant="wide" />
        </div>
      </div>

      {!loadingStats && alertContracts.length > 0 && (
        <section className="rounded-2xl border border-[#E8C589] bg-[#FCFAF5] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
              <FileText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold text-[#261B19]">
                {alertContracts[0].status === 'MENUNGGU_TTD_PENGHUNI'
                  ? `Kontrak ${alertContracts[0].contract_number} menunggu tanda tangan Anda`
                  : `Jatuh tempo kontrak ${alertContracts[0].contract_number} (${alertContracts[0].due_stage || 'Segera'})`}
              </p>
              <p className="text-xs text-[#5C4E4B] mt-0.5">
                {alertContracts.length} kontrak sewa membutuhkan tanda tangan digital atau konfirmasi perpanjangan.
              </p>
            </div>
          </div>
          <Link
            href="/app/kontrak"
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#790F13] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#5E0A0D]"
          >
            Buka Kontrak Saya
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      {/* KPI Summary */}
      {loadingStats ? (
        <StatGridSkeleton count={4} />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="Kost Favorit"
            value={favoriteIds.size}
            icon={<Heart className="h-5 w-5" />}
            tone="brand"
          />
          <StatCard
            label="Pengajuan Sewa"
            value={bookingsCount}
            icon={<CalendarCheck className="h-5 w-5" />}
          />
          <StatCard
            label="Jadwal Survei"
            value={surveysCount}
            icon={<MessageSquare className="h-5 w-5" />}
          />
          <StatCard
            label="Notifikasi Baru"
            value={unreadNotif}
            icon={<Bell className="h-5 w-5" />}
            tone={unreadNotif > 0 ? 'warning' : 'default'}
          />
        </div>
      )}

      {/* Popular Areas from Live Listings */}
      {popularAreas.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#5C4E4B] mr-1">
            <MapPin className="h-3.5 w-3.5 text-[#790F13]" />
            Area Aktif:
          </span>
          {popularAreas.map((area) => (
            <Link
              key={area}
              href={`/app/cari?q=${encodeURIComponent(area)}`}
              className="rounded-full border border-[#E8E0D5] bg-white px-3.5 py-1.5 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
            >
              {area}
            </Link>
          ))}
        </div>
      )}

      {/* Quick Roommate Promo Card */}
      <Link
        href="/app/roommate"
        className="group flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-[#E8E0D5] bg-white p-5 shadow-sm hover:border-[#790F13] transition"
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F2] border border-[#F0CECE] text-[#790F13]">
            <Users className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-extrabold text-[#261B19] group-hover:text-[#790F13] transition">
              Cari Teman Sekamar (Roommate)
            </h2>
            <p className="text-xs text-[#5C4E4B] mt-0.5">
              Patungan hemat biaya sewa hingga 50% dengan sesama mahasiswa atau pekerja di Pekanbaru.
            </p>
          </div>
        </div>
        <span className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white group-hover:bg-[#5F0C0F] transition">
          Buka Roommate
          <ArrowRight className="h-4 w-4" />
        </span>
      </Link>

      {/* 10 Kost Terdekat dari Lokasi User (Scroll Ke Samping) */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-extrabold text-[#261B19]">
              10 Kost Terdekat {userAnchor.isUserGps ? 'dari Lokasi Anda' : 'di Sekitar Pekanbaru'}
            </h2>
            <p className="text-xs text-[#5C4E4B]">
              {userAnchor.isUserGps
                ? 'Geser ke samping untuk melihat urutan kost terdekat dari GPS Anda.'
                : 'Geser ke samping untuk melihat kost terdekat dari pusat Kota Pekanbaru.'}
            </p>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden sm:flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => scrollNearestBy(-320)}
                aria-label="Geser kost terdekat ke kiri"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => scrollNearestBy(320)}
                aria-label="Geser kost terdekat ke kanan"
                className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#D8CEBF] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => detectLocation(false)}
              disabled={locating}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] disabled:opacity-50 transition"
            >
              <LocateFixed className={`h-3.5 w-3.5 text-[#790F13] ${locating ? 'animate-pulse' : ''}`} />
              <span>{locating ? 'Mendeteksi...' : userAnchor.isUserGps ? 'Perbarui GPS' : 'Pakai Lokasi Saya'}</span>
            </button>
            <Link
              href="/app/cari"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#790F13] hover:underline whitespace-nowrap"
            >
              Lihat selengkapnya
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
        {loading ? (
          <CardSkeleton count={4} />
        ) : (
          <div
            ref={nearestScrollRef}
            className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory scroll-smooth"
          >
            {nearestTenKosts.map(({ kost, distanceKm }) => (
              <KostCard
                key={`near-${kost.id}`}
                kost={kost}
                distanceKm={distanceKm}
                detailBasePath="/app/kost"
                className="w-[272px] sm:w-[296px] shrink-0 snap-start"
                initialFavorited={favoriteIds.has(kost.id)}
                onFavoriteChanged={(id, fav) => {
                  setFavoriteIds((prev) => {
                    const next = new Set(prev);
                    if (fav) next.add(id);
                    else next.delete(id);
                    return next;
                  });
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Cerita Anak Kost (Postingan Komunitas tepat di bawah 10 Kost Terdekat) */}
      <StoryFeedSection mode="home" />

      {/* Recommended */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-extrabold text-[#261B19]">Rekomendasi Kost Untuk Anda</h2>
          <Link
            href="/app/cari"
            className="inline-flex items-center gap-1 text-xs font-extrabold text-[#790F13] hover:underline"
          >
            Lihat lainnya
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {loading ? (
          <CardSkeleton count={3} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {recommended.slice(0, 6).map((kost) => (
              <KostCard
                key={kost.id}
                kost={kost}
                detailBasePath="/app/kost"
                initialFavorited={favoriteIds.has(kost.id)}
                onFavoriteChanged={(id, fav) => {
                  setFavoriteIds((prev) => {
                    const next = new Set(prev);
                    if (fav) next.add(id);
                    else next.delete(id);
                    return next;
                  });
                }}
              />
            ))}
          </div>
        )}
      </section>

      {/* Latest + Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-[#261B19]">Listing Kost Terbaru</h2>
            <Link
              href="/app/cari"
              className="inline-flex items-center gap-1 text-xs font-extrabold text-[#790F13] hover:underline"
            >
              Lihat selengkapnya
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {loading ? (
            <CardSkeleton count={2} />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              {latest.slice(0, 4).map((kost) => (
                <KostCard
                  key={`latest-${kost.id}`}
                  kost={kost}
                  detailBasePath="/app/kost"
                  initialFavorited={favoriteIds.has(kost.id)}
                />
              ))}
            </div>
          )}
        </section>

        <aside className="lg:col-span-4 rounded-2xl border border-[#E8E0D5] bg-white p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-[#261B19]">Notifikasi Terbaru</h2>
            <Link href="/app/notifikasi" className="text-xs font-bold text-[#790F13] hover:underline">
              Semua
            </Link>
          </div>
          {recentNotifs.length === 0 ? (
            <p className="text-xs text-[#6A5D5A]">Belum ada notifikasi baru.</p>
          ) : (
            <div className="space-y-3">
              {recentNotifs.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-xl border p-3 ${
                    n.is_read ? 'border-[#E8E0D5] bg-[#FCFAF5]' : 'border-[#F0CECE] bg-[#FDF2F2]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-[#261B19]">{n.title}</p>
                  <p className="mt-0.5 text-xs text-[#5C4E4B] line-clamp-2">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
