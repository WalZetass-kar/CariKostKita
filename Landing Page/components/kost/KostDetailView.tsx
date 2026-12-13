'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  MapPin,
  Heart,
  MessageSquare,
  Calendar,
  Share2,
  Star,
  CheckCircle2,
  Building2,
  DoorOpen,
  Flag,
  Phone,
  BedDouble,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ThumbsUp,
  AlertCircle,
  BellRing,
} from 'lucide-react';
import type { KostItem, KostOwnerSummary, KostRoom, NearbyLandmarkItem, ReviewItem, SurveySlotItem } from '@/lib/types';
import {
  extractFacilityList,
  extractKostImages,
  formatDateId,
  formatRupiah,
  normalizeMediaUrl,
} from '@/lib/slug';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { bffFetch, ApiClientError } from '@/lib/bff-client';
import { KostMap } from '@/components/map/KostMap';
import { LivingCostCalculator } from '@/components/kost/LivingCostCalculator';
import { EnvironmentLandmarksPanel } from '@/components/kost/EnvironmentLandmarksPanel';
import { HeartBurst } from '@/components/kost/HeartBurst';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/Primitives';

export function KostDetailView({
  kost,
  rooms,
  reviews: initialReviews,
  owner,
  portalMode = false,
}: {
  kost: KostItem;
  rooms: KostRoom[];
  reviews: ReviewItem[];
  owner: KostOwnerSummary | null;
  portalMode?: boolean;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const { toast } = useToast();

  const rawImages = extractKostImages(kost);
  const galleryRef = useRef<HTMLDivElement | null>(null);
  const [failedPhotos, setFailedPhotos] = useState<Set<string>>(() => new Set());
  const images = rawImages.filter((url) => {
    const resolved = normalizeMediaUrl(url);
    return typeof resolved === 'string' && resolved.length > 0 && !failedPhotos.has(resolved);
  });
  const [activePhoto, setActivePhoto] = useState(0);
  const safeActivePhoto = images.length > 0 ? Math.min(activePhoto, images.length - 1) : 0;
  const markPhotoFailed = (url?: string | null) => {
    const resolved = normalizeMediaUrl(url);
    if (!resolved) return;
    setFailedPhotos((prev) => {
      if (prev.has(resolved)) return prev;
      const next = new Set(prev);
      next.add(resolved);
      return next;
    });
  };

  useEffect(() => {
    const root = galleryRef.current;
    if (!root) return;
    const scanBroken = () => {
      root.querySelectorAll('img').forEach((imgEl) => {
        if (imgEl.complete && imgEl.naturalWidth === 0) {
          const srcAttr = imgEl.getAttribute('src');
          if (srcAttr) markPhotoFailed(srcAttr);
        }
      });
    };
    scanBroken();
    const timer = window.setTimeout(scanBroken, 450);
    return () => window.clearTimeout(timer);
  }, [images.length, safeActivePhoto]);
  const [favorited, setFavorited] = useState(false);
  const [waitlisted, setWaitlisted] = useState(false);
  const [waitlistBusy, setWaitlistBusy] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [reviews, setReviews] = useState<ReviewItem[]>(initialReviews);
  const [eligibleReview, setEligibleReview] = useState(false);

  const [bookingModal, setBookingModal] = useState(false);
  const [selectedRoomId, setSelectedRoomId] = useState<number | ''>(
    rooms.find((r) => String(r.status).toUpperCase() === 'TERSEDIA')?.id || ''
  );
  const [checkInDate, setCheckInDate] = useState(() => {
    const d = new Date(Date.now() + 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [durationMonths, setDurationMonths] = useState(1);
  const [simMonths, setSimMonths] = useState<1 | 3 | 6 | 12>(1);
  const [bookingNotes, setBookingNotes] = useState('');
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const [surveyModal, setSurveyModal] = useState(false);
  const [surveyDate, setSurveyDate] = useState(() => {
    const d = new Date(Date.now() + 86400000 * 2);
    d.setHours(10, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [surveyNotes, setSurveyNotes] = useState('');
  const [submittingSurvey, setSubmittingSurvey] = useState(false);
  const [surveySlots, setSurveySlots] = useState<SurveySlotItem[]>([]);
  const [selectedSurveySlotId, setSelectedSurveySlotId] = useState<number | ''>('');
  const [loadingSurveySlots, setLoadingSurveySlots] = useState(false);

  const [reviewRating, setReviewRating] = useState(5);
  const [reviewCleanliness, setReviewCleanliness] = useState(5);
  const [reviewSafety, setReviewSafety] = useState(5);
  const [reviewAccuracy, setReviewAccuracy] = useState(5);
  const [reviewResponse, setReviewResponse] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);
  const [reviewSummary, setReviewSummary] = useState<{
    total_reviews: number;
    average_rating: number;
    engine: string;
    pros: string[];
    cons: string[];
    summary_text: string;
  } | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  const loadReviewSummary = async () => {
    setLoadingSummary(true);
    try {
      const res = await fetch(`/api/bff/api/v1/kost/${kost.id}/reviews/summary`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        setReviewSummary(json);
      }
    } catch {
      // ignore optional summary load failure
    } finally {
      setLoadingSummary(false);
    }
  };

  useEffect(() => {
    void loadReviewSummary();
  }, [kost.id]);

  const [reportModal, setReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Informasi tidak sesuai');
  const [reportDesc, setReportDesc] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);
  const [authPromptAction, setAuthPromptAction] = useState<string | null>(null);
  const [nearbyLandmarks, setNearbyLandmarks] = useState<NearbyLandmarkItem[]>([]);
  const handleLandmarksLoaded = useCallback((items: NearbyLandmarkItem[]) => {
    setNearbyLandmarks(items);
  }, []);

  const displayName = kost.name || kost.nama_kost || 'Kost';
  const facilities = extractFacilityList(kost.facilities || kost.fasilitas);
  const displayPrice = kost.harga || kost.price || kost.price_min || 0;
  const maxPrice = kost.price_max && kost.price_max > displayPrice ? kost.price_max : null;
  const availableRoomsCount = rooms.filter(
    (r) => String(r.status || '').toUpperCase() === 'TERSEDIA'
  ).length;
  const hasExplicitZeroKamar =
    kost.kamar_tersedia !== null &&
    kost.kamar_tersedia !== undefined &&
    Number(kost.kamar_tersedia) <= 0;
  const isKostFull =
    String(kost.status || '').toUpperCase() === 'PENUH' ||
    hasExplicitZeroKamar ||
    (rooms.length > 0 && availableRoomsCount === 0);
  const selectedRoomObj = rooms.find((r) => Number(r.id) === Number(selectedRoomId));
  const simUnitPrice = selectedRoomObj?.price && selectedRoomObj.price > 0 ? selectedRoomObj.price : displayPrice;
  const simTotal = simUnitPrice > 0 ? simUnitPrice * simMonths : 0;

  useEffect(() => {
    if (!user) return;
    let active = true;
    async function checkState() {
      try {
        const favRes = await fetch('/api/bff/api/v1/favorites', { credentials: 'same-origin' });
        if (active && favRes.ok) {
          const fJson = await favRes.json().catch(() => ({}));
          const rows = Array.isArray(fJson?.data) ? fJson.data : [];
          const isFav = rows.some((item: Record<string, unknown>) => {
            const nested = item?.kost as Record<string, unknown> | undefined;
            return Number(item?.kost_id ?? nested?.id ?? item?.id) === Number(kost.id);
          });
          setFavorited(isFav);
        }
      } catch {
        // Not favorited
      }
      try {
        const eligRes = await fetch(`/api/bff/api/v1/reviews/${kost.id}/eligibility`, { credentials: 'same-origin' });
        if (active && eligRes.ok) {
          const eJson = await eligRes.json();
          setEligibleReview(Boolean(eJson?.eligible));
        }
        const wlRes = await fetch(`/api/bff/api/v1/waitlists/status/${kost.id}`, {
          credentials: 'same-origin',
        });
        if (active && wlRes.ok) {
          const wlJson = await wlRes.json();
          setWaitlisted(Boolean(wlJson?.is_waiting));
        }
      } catch {
        // Ignore
      }
    }
    void checkState();
    return () => {
      active = false;
    };
  }, [user, kost.id]);

  const requireLoginRedirect = (actionLabel: string) => {
    setAuthPromptAction(actionLabel);
  };

  const handleFavorite = async () => {
    if (!user) return requireLoginRedirect('menyimpan favorit');
    const next = !favorited;
    setFavorited(next);
    if (next) setBurstKey((k) => k + 1);
    try {
      await bffFetch(`/api/bff/api/v1/favorites/${kost.id}`, {
        method: next ? 'POST' : 'DELETE',
      });
      toast({ title: next ? 'Ditambahkan ke favorit' : 'Dihapus dari favorit', kind: 'success' });
    } catch {
      setFavorited(!next);
      toast({ title: 'Gagal mengubah favorit', kind: 'error' });
    }
  };

  const handleToggleWaitlist = async () => {
    if (!user) return requireLoginRedirect('mendaftar daftar tunggu kamar');
    setWaitlistBusy(true);
    try {
      if (waitlisted) {
        await bffFetch(`/api/bff/api/v1/waitlists/${kost.id}`, { method: 'DELETE' });
        setWaitlisted(false);
        toast({ title: 'Keluar dari daftar tunggu', kind: 'success' });
      } else {
        await bffFetch('/api/bff/api/v1/waitlists', {
          method: 'POST',
          body: JSON.stringify({ kost_id: kost.id }),
        });
        setWaitlisted(true);
        toast({
          title: 'Berhasil masuk daftar tunggu',
          description: 'Kami akan mengirim notifikasi & email saat kamar tersedia.',
          kind: 'success',
        });
      }
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal memperbarui daftar tunggu',
        kind: 'error',
      });
    } finally {
      setWaitlistBusy(false);
    }
  };

  const handleStartChat = async () => {
    if (!user) return requireLoginRedirect('menghubungi pemilik');
    try {
      const res = await bffFetch<{ data: { id: number } }>('/api/bff/api/v1/chats', {
        method: 'POST',
        body: JSON.stringify({ kost_id: kost.id }),
      });
      if (res?.data?.id) {
        router.push(`/app/chat/${res.data.id}`);
      }
    } catch (err) {
      const msg = err instanceof ApiClientError ? err.message : 'Gagal membuka percakapan.';
      toast({ title: msg, kind: 'error' });
    }
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: displayName, url: shareUrl }).catch(() => null);
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(shareUrl);
      toast({ title: 'Tautan kost disalin', kind: 'success' });
    }
  };

  const handleSubmitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return requireLoginRedirect('mengajukan pemesanan');
    setSubmittingBooking(true);
    try {
      await bffFetch('/api/bff/api/v1/bookings', {
        method: 'POST',
        body: JSON.stringify({
          kost_id: kost.id,
          room_id: selectedRoomId ? Number(selectedRoomId) : null,
          check_in_date: checkInDate,
          duration_months: Number(durationMonths),
          notes: bookingNotes.trim() || null,
        }),
      });
      setBookingModal(false);
      toast({
        title: 'Pengajuan pemesanan terkirim',
        description: 'Pemilik kost akan meninjau pemesanan Anda dan menerbitkan tagihan.',
        kind: 'success',
      });
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal mengirim booking',
        kind: 'error',
      });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleSubmitSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return requireLoginRedirect('menjadwalkan survei');
    setSubmittingSurvey(true);
    try {
      const payload: Record<string, unknown> = {
        kost_id: kost.id,
        catatan: surveyNotes.trim() || null,
      };
      if (selectedSurveySlotId) payload.slot_id = Number(selectedSurveySlotId);
      else payload.jadwal = new Date(surveyDate).toISOString();
      await bffFetch('/api/bff/api/v1/surveys', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSurveyModal(false);
      toast({
        title: 'Jadwal survei diajukan',
        description: 'Anda dapat memantau konfirmasi di Profil & Kost Saya.',
        kind: 'success',
      });
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal mengajukan survei',
        kind: 'error',
      });
    } finally {
      setSubmittingSurvey(false);
    }
  };

  const openSurveyModal = async () => {
    if (!user) return requireLoginRedirect('menjadwalkan survei');
    setSurveyModal(true);
    setLoadingSurveySlots(true);
    try {
      const response = await fetch(`/api/bff/api/v1/surveys/slots?kost_id=${kost.id}`, {
        credentials: 'same-origin', cache: 'no-store',
      });
      const json = response.ok ? await response.json() : null;
      setSurveySlots(Array.isArray(json?.data) ? json.data : []);
    } catch {
      setSurveySlots([]);
    } finally {
      setLoadingSurveySlots(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return requireLoginRedirect('memberi ulasan');
    setSubmittingReview(true);
    try {
      const res = await bffFetch<{ data: ReviewItem }>(`/api/bff/api/v1/reviews/${kost.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          rating: reviewRating,
          komentar: reviewComment.trim() || null,
          cleanliness_rating: reviewCleanliness,
          safety_rating: reviewSafety,
          accuracy_rating: reviewAccuracy,
          owner_response_rating: reviewResponse,
        }),
      });
      if (res?.data) {
        setReviews((prev) => [res.data, ...prev.filter((r) => r.id !== res.data.id)]);
      }
      setReviewComment('');
      toast({ title: 'Ulasan berhasil disimpan', kind: 'success' });
      void loadReviewSummary();
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal mengirim ulasan',
        kind: 'error',
      });
    } finally {
      setSubmittingReview(false);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return requireLoginRedirect('melaporkan listing');
    setSubmittingReport(true);
    try {
      await bffFetch('/api/bff/api/v1/reports', {
        method: 'POST',
        body: JSON.stringify({
          kost_id: kost.id,
          reason: reportReason,
          description: reportDesc.trim() || reportReason,
        }),
      });
      setReportModal(false);
      setReportDesc('');
      toast({ title: 'Laporan dikirim ke tim moderasi', kind: 'success' });
    } catch (err) {
      toast({
        title: err instanceof ApiClientError ? err.message : 'Gagal mengirim laporan',
        kind: 'error',
      });
    } finally {
      setSubmittingReport(false);
    }
  };

  const waHref = kost.no_whatsapp
    ? `https://wa.me/${kost.no_whatsapp.replace(/^0/, '62').replace(/\D/g, '')}?text=${encodeURIComponent(
        `Halo, saya tertarik dengan ${displayName} di CariKostKita.`
      )}`
    : null;

  return (
    <div className="space-y-8 pb-24 lg:pb-0">
      {/* Breadcrumb + Optional Back Action inside Portal */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#6A5D5A]">
          <Link href={portalMode ? '/app' : '/'} className="hover:text-[#790F13]">
            Beranda
          </Link>
          <span>/</span>
          <Link href={portalMode ? '/app/cari' : '/cari'} className="hover:text-[#790F13]">
            Cari Kost
          </Link>
          <span>/</span>
          <span className="text-[#261B19] truncate">{displayName}</span>
        </nav>
        {portalMode && (
          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 rounded-xl border border-[#D8CEBF] bg-white px-3 py-1.5 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Kembali
          </button>
        )}
      </div>

      {/* Gallery */}
      <div ref={galleryRef}>
      {images.length > 1 ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="relative lg:col-span-8 overflow-hidden rounded-2xl border border-[#E8E0D5] bg-[#F6F2EA] h-[300px] sm:h-[430px]">
            <img
              src={normalizeMediaUrl(images[safeActivePhoto]) || ''}
              alt={`${displayName} foto ${safeActivePhoto + 1}`}
              onError={() => markPhotoFailed(images[safeActivePhoto])}
              className="h-full w-full object-cover"
            />
            <button
              type="button"
              onClick={() => setActivePhoto((safeActivePhoto - 1 + images.length) % images.length)}
              aria-label="Foto sebelumnya"
              className="absolute left-3 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#261B19] shadow-md hover:bg-white transition"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setActivePhoto((safeActivePhoto + 1) % images.length)}
              aria-label="Foto berikutnya"
              className="absolute right-3 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-[#261B19] shadow-md hover:bg-white transition"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-[#261B19]/85 px-3 py-1 text-xs font-bold text-white tabular-nums">
              {safeActivePhoto + 1} / {images.length}
            </span>
          </div>
          <div className="lg:col-span-4 grid grid-cols-4 lg:grid-cols-2 gap-3 content-start">
            {images.slice(0, 6).map((url, idx) => (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setActivePhoto(idx)}
                aria-label={`Pilih foto ${idx + 1}`}
                className={`overflow-hidden rounded-xl border h-20 sm:h-28 bg-[#F6F2EA] transition ${
                  safeActivePhoto === idx ? 'border-2 border-[#790F13]' : 'border-[#E8E0D5] opacity-80 hover:opacity-100'
                }`}
              >
                <img
                  src={normalizeMediaUrl(url) || ''}
                  alt={`${displayName} pratinjau ${idx + 1}`}
                  onError={() => markPhotoFailed(url)}
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      ) : images.length === 1 && normalizeMediaUrl(images[0]) ? (
        <div className="overflow-hidden rounded-2xl border border-[#E8E0D5] bg-[#F6F2EA] h-[300px] sm:h-[420px] w-full">
          <img
            src={normalizeMediaUrl(images[0]) || ''}
            alt={`${displayName} foto utama`}
            onError={() => markPhotoFailed(images[0])}
            className="h-full w-full object-cover"
          />
        </div>
      ) : (
        <div className="flex h-[180px] sm:h-[200px] w-full flex-col items-center justify-center rounded-2xl border border-[#E8E0D5] bg-[#F6F2EA] px-6 text-center text-[#6A5D5A]">
          <Building2 className="h-11 w-11 text-[#790F13]/45 mb-2" />
          <p className="text-sm font-bold text-[#5C4E4B]">Belum ada galeri foto untuk properti ini</p>
          <p className="mt-0.5 text-xs text-[#6A5D5A]">
            Gunakan jadwal survei atau chat pemilik untuk meminta foto kamar terkini.
          </p>
        </div>
      )}
      </div>

      {/* Main Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Content */}
        <div className="lg:col-span-8 space-y-6">
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={kost.gender_type || kost.tipe_kost || 'CAMPUR'} />
              <StatusBadge status={kost.status || 'TERSEDIA'} />
            </div>

            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-[#261B19] tracking-tight">
                  {displayName}
                </h1>
                <p className="mt-2 flex items-start gap-2 text-sm text-[#5C4E4B]">
                  <MapPin className="h-4 w-4 shrink-0 text-[#790F13] mt-0.5" />
                  <span>
                    {kost.address || kost.alamat || [kost.district, kost.city, kost.province].filter(Boolean).join(', ')}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleFavorite}
                  className={`relative overflow-visible inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition ${
                    favorited
                      ? 'border-[#790F13] bg-[#790F13] text-white'
                      : 'border-[#D8CEBF] bg-white text-[#261B19] hover:bg-[#F6F2EA]'
                  }`}
                >
                  <HeartBurst burstKey={burstKey} />
                  <Heart
                    key={`detail-heart-${burstKey}-${favorited ? 1 : 0}`}
                    className={`h-4 w-4 ${favorited ? 'fill-current' : ''} ${burstKey > 0 && favorited ? 'ckk-heart-pop' : ''}`}
                  />
                  {favorited ? 'Tersimpan' : 'Simpan'}
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-3.5 text-xs font-bold text-[#261B19] hover:bg-[#F6F2EA]"
                >
                  <Share2 className="h-4 w-4" />
                  Bagikan
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-[#E8E0D5] pt-4 text-sm">
              <div>
                <p className="text-xs text-[#6A5D5A] font-semibold">Total Kamar</p>
                <p className="font-extrabold text-[#261B19] tabular-nums">{kost.total_kamar ?? '-'} Unit</p>
              </div>
              <div>
                <p className="text-xs text-[#6A5D5A] font-semibold">Kamar Tersedia</p>
                <p className="font-extrabold text-[#790F13] tabular-nums">{kost.kamar_tersedia ?? '-'} Unit</p>
              </div>
              <div>
                <p className="text-xs text-[#6A5D5A] font-semibold">Rating Penghuni</p>
                <p className="inline-flex items-center gap-1 font-extrabold text-[#261B19] tabular-nums">
                  <Star className="h-4 w-4 fill-[#C58B39] text-[#C58B39]" />
                  {Number(kost.rating_avg || 0).toFixed(1)} ({kost.rating_count || reviews.length} ulasan)
                </p>
              </div>
            </div>
          </div>

          {/* Description */}
          <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-3">
            <h2 className="text-lg font-extrabold text-[#261B19]">Deskripsi &amp; Informasi Kost</h2>
            <p className="whitespace-pre-line text-sm leading-relaxed text-[#5C4E4B]">
              {kost.description || kost.deskripsi || 'Pemilik belum menambahkan deskripsi rinci untuk properti ini.'}
            </p>
          </section>

          {/* Facilities */}
          <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-[#261B19]">Fasilitas</h2>
            {facilities.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {facilities.map((fac) => (
                  <div
                    key={fac}
                    className="flex items-center gap-2 rounded-lg bg-[#F6F2EA] px-3.5 py-2.5 text-sm font-semibold text-[#261B19]"
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#790F13]" />
                    <span>{fac}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[#6A5D5A]">Daftar fasilitas belum dilengkapi pemilik.</p>
            )}
          </section>

          {/* Room Inventory (Clickable to preview in Rent Simulator) */}
          <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-[#261B19]">Pilihan Tipe Kamar</h2>
              {rooms.length > 0 && (
                <span className="text-xs font-semibold text-[#6A5D5A]">
                  Pilih tipe kamar untuk simulasi biaya sewa
                </span>
              )}
            </div>
            {rooms.length > 0 ? (
              <div className="divide-y divide-[#E8E0D5] border-t border-b border-[#E8E0D5] -mx-2">
                {rooms.map((rm, idx) => {
                  const isRoomSelected = Number(selectedRoomId) === Number(rm.id);
                  return (
                    <button
                      key={rm.id || idx}
                      type="button"
                      onClick={() => rm.id && setSelectedRoomId(rm.id)}
                      className={`w-full text-left flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 transition ${
                        isRoomSelected ? 'bg-[#FDF2F2]' : 'hover:bg-[#FCFAF5]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-xl transition ${
                            isRoomSelected ? 'bg-[#790F13] text-white' : 'bg-[#FDF2F2] text-[#790F13]'
                          }`}
                        >
                          <BedDouble className="h-5 w-5" />
                        </div>
                        <div>
                          <p className="text-sm font-extrabold text-[#261B19]">
                            {rm.name || `Kamar #${idx + 1}`}
                            {isRoomSelected && (
                              <span className="ml-2 text-xs font-bold text-[#790F13]">
                                · Dipilih
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-[#6A5D5A]">Tipe: {rm.room_type || 'Standar'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={rm.status} />
                        <span className="text-sm font-extrabold text-[#790F13] tabular-nums">
                          {formatRupiah(rm.price)}/bln
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-[#6A5D5A]">Rincian per unit kamar tersedia saat Anda mengajukan booking atau menghubungi pemilik.</p>
            )}

            {isKostFull && (
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E8C589] bg-[#FCF6EC] p-3.5">
                <div className="space-y-0.5">
                  <p className="text-xs font-extrabold text-[#790F13]">
                    Semua kamar sedang terisi penuh
                  </p>
                  <p className="text-xs text-[#5C4E4B]">
                    Daftarkan diri ke Waitlist untuk mendapat notifikasi otomatis saat ada kamar kosong.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={waitlistBusy}
                  onClick={handleToggleWaitlist}
                  className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold transition disabled:opacity-60 ${
                    waitlisted
                      ? 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'bg-[#790F13] text-white hover:bg-[#5F0C0F]'
                  }`}
                >
                  <BellRing className="h-3.5 w-3.5" />
                  {waitlistBusy
                    ? 'Memproses...'
                    : waitlisted
                      ? 'Terdaftar di Waitlist'
                      : 'Masuk Waitlist'}
                </button>
              </div>
            )}
          </section>

          {/* Interactive Map */}
          {(() => {
            const coordLat = Number(kost.latitude);
            const coordLng = Number(kost.longitude);
            const hasValidCoords =
              kost.latitude !== null &&
              kost.latitude !== undefined &&
              kost.longitude !== null &&
              kost.longitude !== undefined &&
              Number.isFinite(coordLat) &&
              Number.isFinite(coordLng) &&
              (coordLat !== 0 || coordLng !== 0);
            if (!hasValidCoords) return null;
            return (
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-[#261B19]">Peta Lokasi</h2>
                  <a
                    href={`https://www.google.com/maps?q=${coordLat},${coordLng}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8CEBF] bg-white px-3 py-1.5 text-xs font-bold text-[#790F13] hover:border-[#790F13] transition"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    Buka di Google Maps
                  </a>
                </div>
                <KostMap
                  kosts={[{ ...kost, latitude: coordLat, longitude: coordLng }]}
                  heightClass="h-[340px]"
                  selectedKostId={kost.id}
                  anchor={{ lat: coordLat, lng: coordLng }}
                  autoFitBounds
                  singleLocationMode
                  detailBasePath={portalMode ? '/app/kost' : '/kost'}
                  landmarks={nearbyLandmarks.slice(0, 12).map((lm) => ({
                    id: lm.landmark_id,
                    name: lm.name,
                    category: lm.category,
                    corridor_info: lm.corridor_info,
                    latitude: lm.latitude,
                    longitude: lm.longitude,
                    distance_km: lm.distance_km,
                  }))}
                />
              </section>
            );
          })()}

          {/* Feature J: Indikator Lingkungan, Halte Trans Metro Pekanbaru & Fasilitas Sekitar */}
          <EnvironmentLandmarksPanel kostId={kost.id} onLandmarksLoaded={handleLandmarksLoaded} />

          {/* Feature E: Rincian Utilitas & Kalkulator Biaya Hidup Kost */}
          <LivingCostCalculator kost={kost} rooms={rooms} selectedRoomId={selectedRoomId} />

          {/* Reviews */}
          <section className="rounded-2xl border border-[#E8E0D5] bg-white p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div><h2 className="text-lg font-extrabold text-[#261B19]">Ulasan Penghuni</h2>
              {reviews[0]?.owner_trust_score != null && <p className="mt-1 text-xs font-bold text-emerald-700">Pemilik {reviews[0].owner_trust_label}: {reviews[0].owner_trust_score}/100 dari {reviews[0].owner_verified_review_count} ulasan terverifikasi</p>}</div>
              <span className="text-xs font-bold text-[#6A5D5A]">{reviews.length} ulasan</span>
            </div>

            {/* Ringkasan Pro-Kontra Ulasan AI (Fitur K) */}
            {!loadingSummary && reviewSummary && (
              <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#790F13] text-[#E8C589]">
                      <Sparkles className="h-3.5 w-3.5" />
                    </span>
                    <p className="text-xs font-extrabold text-[#261B19]">
                      Ringkasan Pro &amp; Kontra Ulasan
                    </p>
                  </div>
                  <span className="rounded-full border border-[#790F13]/20 bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#790F13]">
                    {reviewSummary.engine === 'gemini'
                      ? 'Ringkasan AI'
                      : reviewSummary.total_reviews > 0
                        ? 'Ringkasan Ulasan'
                        : 'Belum Ada Ulasan'}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#5C4E4B] leading-relaxed">
                  {reviewSummary.summary_text}
                </p>
                {reviewSummary.total_reviews > 0 &&
                  (reviewSummary.pros.length > 0 || reviewSummary.cons.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-900">
                          <ThumbsUp className="h-3.5 w-3.5" />
                          Kelebihan (Pro)
                        </p>
                        {reviewSummary.pros.length > 0 ? (
                          <ul className="space-y-1 text-xs text-emerald-900/90 list-disc pl-4">
                            {reviewSummary.pros.map((p, idx) => (
                              <li key={idx}>{p}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-emerald-800/80">Belum ada catatan keunggulan spesifik.</p>
                        )}
                      </div>
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3 space-y-1.5">
                        <p className="flex items-center gap-1.5 text-xs font-extrabold text-amber-900">
                          <AlertCircle className="h-3.5 w-3.5" />
                          Catatan (Kontra)
                        </p>
                        {reviewSummary.cons.length > 0 ? (
                          <ul className="space-y-1 text-xs text-amber-900/90 list-disc pl-4">
                            {reviewSummary.cons.map((c, idx) => (
                              <li key={idx}>{c}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-xs text-amber-800/80">Belum ada keluhan yang tercatat.</p>
                        )}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {user && eligibleReview && (
              <form onSubmit={handleSubmitReview} className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-4 space-y-3">
                <p className="text-xs font-extrabold text-[#261B19]">Tulis Ulasan Penghuni</p>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      aria-label={`Beri nilai ${star} bintang`}
                      onClick={() => setReviewRating(star)}
                      className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[#F6F2EA]"
                    >
                      <Star
                        className={`h-5 w-5 ${
                          star <= reviewRating ? 'fill-[#C58B39] text-[#C58B39]' : 'text-[#D8CEBF]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs text-[#5C4E4B]">
                  {[
                    ['Kebersihan', reviewCleanliness, setReviewCleanliness], ['Keamanan', reviewSafety, setReviewSafety],
                    ['Kesesuaian foto', reviewAccuracy, setReviewAccuracy], ['Respons pemilik', reviewResponse, setReviewResponse],
                  ].map(([label, value, setter]) => <label key={String(label)} className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1.5">{String(label)}<select value={Number(value)} onChange={(e) => (setter as React.Dispatch<React.SetStateAction<number>>)(Number(e.target.value))} className="rounded border border-[#D8CEBF] px-1 py-0.5">{[1,2,3,4,5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>)}
                </div>
                <textarea
                  rows={2}
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Bagikan pengalaman Anda tinggal di kost ini..."
                  className="w-full rounded-xl border border-[#D8CEBF] bg-white p-3 text-sm focus:border-[#790F13] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={submittingReview}
                  className="rounded-xl bg-[#790F13] px-4 py-2 text-xs font-bold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
                >
                  {submittingReview ? 'Menyimpan...' : 'Kirim Ulasan'}
                </button>
              </form>
            )}

            {reviews.length === 0 ? (
              <p className="text-sm text-[#6A5D5A]">Belum ada ulasan untuk kost ini.</p>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <div key={rev.id} className="border-b border-[#E8E0D5] pb-4 last:border-0 last:pb-0">
                    <div className="flex items-center justify-between">
                      <p className="text-sm font-extrabold text-[#261B19]">
                        {rev.nama_user || 'Penghuni'}
                      </p>
                      <span className="text-xs text-[#6A5D5A]">{formatDateId(rev.created_at)}</span>
                    </div>
                    {rev.is_verified_stay && <span className="mt-1 inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-emerald-700">Penghuni Terverifikasi</span>}
                    <div className="mt-1 flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star
                          key={i}
                          className={`h-3.5 w-3.5 ${
                            i < rev.rating ? 'fill-[#C58B39] text-[#C58B39]' : 'text-[#E8E0D5]'
                          }`}
                        />
                      ))}
                    </div>
                    {rev.komentar && (
                      <p className="mt-2 text-sm text-[#5C4E4B] leading-relaxed">{rev.komentar}</p>
                    )}
                    {(rev.cleanliness_rating != null ||
                      rev.safety_rating != null ||
                      rev.accuracy_rating != null ||
                      rev.owner_response_rating != null) && (
                      <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] text-[#5C4E4B]">
                        {rev.cleanliness_rating != null && (
                          <span className="rounded-md bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5">Kebersihan {rev.cleanliness_rating}/5</span>
                        )}
                        {rev.safety_rating != null && (
                          <span className="rounded-md bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5">Keamanan {rev.safety_rating}/5</span>
                        )}
                        {rev.accuracy_rating != null && (
                          <span className="rounded-md bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5">Foto {rev.accuracy_rating}/5</span>
                        )}
                        {rev.owner_response_rating != null && (
                          <span className="rounded-md bg-[#FCFAF5] border border-[#E8E0D5] px-2 py-0.5">Respons {rev.owner_response_rating}/5</span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Sidebar CTA */}
        <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
          <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 shadow-sm space-y-5">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-[#6A5D5A]">Harga Sewa Mulai</p>
              <p className="mt-1 text-2xl font-extrabold text-[#790F13] tabular-nums">
                {formatRupiah(displayPrice)}
                {displayPrice > 0 && <span className="text-sm font-semibold text-[#5C4E4B]"> / bulan</span>}
              </p>
              {maxPrice && (
                <p className="mt-0.5 text-xs font-semibold text-[#5C4E4B] tabular-nums">
                  Rentang tipe kamar s.d. {formatRupiah(maxPrice)} / bln
                </p>
              )}
            </div>

            {simUnitPrice > 0 && (
              <div className="rounded-xl bg-[#F6F2EA]/75 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#5C4E4B]">
                    Simulasi Biaya Sewa
                  </span>
                  {selectedRoomObj?.name && (
                    <span className="text-xs font-bold text-[#790F13] truncate max-w-[140px]">
                      {selectedRoomObj.name}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([1, 3, 6, 12] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setSimMonths(m)}
                      className={`rounded-lg border py-1.5 text-xs font-extrabold transition tabular-nums ${
                        simMonths === m
                          ? 'border-[#790F13] bg-[#790F13] text-white'
                          : 'border-[#E8E0D5] bg-white text-[#5C4E4B] hover:bg-[#F6F2EA]'
                      }`}
                    >
                      {m} Bln
                    </button>
                  ))}
                </div>
                <div className="flex items-baseline justify-between border-t border-[#E8E0D5] pt-2">
                  <span className="text-xs font-semibold text-[#5C4E4B]">
                    Estimasi Sewa ({simMonths} bulan)
                  </span>
                  <span className="text-base font-extrabold text-[#261B19] tabular-nums">
                    {formatRupiah(simTotal)}
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {isKostFull && (
                <div className="rounded-xl border border-[#E8C589] bg-[#FCF6EC] p-3 space-y-2">
                  <p className="text-xs font-extrabold text-[#790F13]">
                    Kamar Saat Ini Penuh
                  </p>
                  <button
                    type="button"
                    disabled={waitlistBusy}
                    onClick={handleToggleWaitlist}
                    className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition disabled:opacity-60 ${
                      waitlisted
                        ? 'border border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                        : 'bg-[#790F13] text-white hover:bg-[#5F0C0F]'
                    }`}
                  >
                    <BellRing className="h-4 w-4" />
                    {waitlistBusy
                      ? 'Memproses...'
                      : waitlisted
                        ? 'Terdaftar di Waitlist (Batalkan)'
                        : 'Kabari Jika Tersedia (Waitlist)'}
                  </button>
                  {waitlisted && (
                    <Link
                      href="/app/waitlist"
                      className="block text-center text-xs font-bold text-[#790F13] underline underline-offset-2 hover:text-[#5F0C0F]"
                    >
                      Lihat daftar tunggu saya →
                    </Link>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (!user) return requireLoginRedirect('memesan kamar');
                  setDurationMonths(simMonths);
                  setBookingModal(true);
                }}
                className={`flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold transition ${
                  isKostFull
                    ? 'border border-[#790F13] bg-white text-[#790F13] hover:bg-[#FDF2F2]'
                    : 'bg-[#790F13] text-white hover:bg-[#5F0C0F]'
                }`}
              >
                <DoorOpen className="h-4 w-4" />
                {isKostFull ? 'Tetap Ajukan Sewa / Tanya Jadwal' : 'Ajukan Sewa / Booking'}
              </button>

              <p className="text-center text-xs font-medium text-[#6A5D5A]">
                Pengajuan gratis, tanpa pembayaran di muka sebelum disetujui pemilik.
              </p>

              <button
                type="button"
                onClick={() => void openSurveyModal()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-4 py-3 text-sm font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition"
              >
                <Calendar className="h-4 w-4" />
                Jadwalkan Survei
              </button>

              <button
                type="button"
                onClick={handleStartChat}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-white px-4 py-2.5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA] transition"
              >
                <MessageSquare className="h-4 w-4 text-[#790F13]" />
                Chat Pemilik Sekarang
              </button>

              {waHref && (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-900 hover:bg-emerald-100 transition"
                >
                  <Phone className="h-4 w-4" />
                  Hubungi WhatsApp Pemilik
                </a>
              )}
            </div>

            {/* Owner Card */}
            {owner && (
              <div className="border-t border-[#E8E0D5] pt-4 flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#790F13] text-sm font-extrabold text-white">
                  {(owner.nama || owner.name || 'P').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#6A5D5A]">Dikelola oleh</p>
                  <p className="text-sm font-extrabold text-[#261B19] truncate">
                    {owner.nama || owner.name || 'Pemilik Kost'}
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => (user ? setReportModal(true) : requireLoginRedirect('melaporkan properti'))}
              className="flex w-full items-center justify-center gap-1.5 pt-2 text-xs font-semibold text-[#6A5D5A] hover:text-red-700"
            >
              <Flag className="h-3.5 w-3.5" />
              Laporkan informasi tidak sesuai
            </button>
          </div>
        </aside>
      </div>

      {/* Booking Modal */}
      <Modal
        open={bookingModal}
        onClose={() => setBookingModal(false)}
        title="Ajukan Booking Kamar"
        subtitle={displayName}
      >
        <form onSubmit={handleSubmitBooking} className="space-y-4">
          {rooms.length > 0 && (
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Pilih Unit Kamar (Opsional)</label>
              <select
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value ? Number(e.target.value) : '')}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm"
              >
                <option value="">Kamar Standar / Dipilihkan Pemilik</option>
                {rooms
                  .filter((r) => String(r.status).toUpperCase() === 'TERSEDIA')
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({formatRupiah(r.price)}/bln)
                    </option>
                  ))}
              </select>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tanggal Masuk</label>
              <input
                type="date"
                required
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Durasi Sewa (Bulan)</label>
              <input
                type="number"
                min={1}
                max={24}
                required
                value={durationMonths}
                onChange={(e) => setDurationMonths(Number(e.target.value))}
                className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="block text-xs font-bold text-[#5C4E4B]">
                Kode Voucher Promo
              </label>
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-extrabold text-amber-800">
                Segera Hadir · Belum Aktif
              </span>
            </div>
            <div className="flex gap-2 opacity-60">
              <input
                type="text"
                disabled
                value=""
                readOnly
                placeholder="Fitur promo belum diaktifkan"
                className="flex-1 rounded-xl border border-[#D8CEBF] bg-[#F6F2EA] px-3 py-2 text-sm uppercase cursor-not-allowed"
              />
              <button
                type="button"
                disabled
                className="rounded-xl border border-[#D8CEBF] bg-[#F6F2EA] px-4 py-2 text-xs font-extrabold text-[#6A5D5A] cursor-not-allowed"
              >
                Cek
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Catatan ke Pemilik</label>
            <textarea
              rows={3}
              value={bookingNotes}
              onChange={(e) => setBookingNotes(e.target.value)}
              placeholder="Contoh: Saya mahasiswa baru UNRI, rencana masuk pagi hari."
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submittingBooking}
            className="w-full rounded-xl bg-[#790F13] py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
          >
            {submittingBooking ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Booking'}
          </button>
        </form>
      </Modal>

      {/* Survey Modal */}
      <Modal
        open={surveyModal}
        onClose={() => setSurveyModal(false)}
        title="Jadwalkan Survei Lokasi"
        subtitle={displayName}
      >
        <form onSubmit={handleSubmitSurvey} className="space-y-4">
          {loadingSurveySlots ? (
            <p className="text-xs text-[#6A5D5A]">Memuat slot survei tersedia...</p>
          ) : surveySlots.length > 0 ? (
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-2">Pilih Slot Tersedia</label>
              <div className="space-y-2">
                {surveySlots.map((slot) => (
                  <label key={slot.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm hover:border-[#790F13]">
                    <input type="radio" name="survey-slot" required value={slot.id} checked={Number(selectedSurveySlotId) === slot.id} onChange={() => setSelectedSurveySlotId(slot.id)} />
                    <span className="font-semibold text-[#261B19]">{formatDateId(slot.starts_at, true)} - {new Date(slot.ends_at).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>
                  </label>
                ))}
              </div>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Tanggal &amp; Jam Survei</label>
              <input type="datetime-local" required value={surveyDate} onChange={(e) => setSurveyDate(e.target.value)} className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm" />
              <p className="mt-1.5 text-xs text-[#6A5D5A]">Pemilik belum menyediakan slot. Permintaan Anda tetap dapat dikonfirmasi seperti alur sebelumnya.</p>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Catatan Tambahan</label>
            <textarea
              rows={3}
              value={surveyNotes}
              onChange={(e) => setSurveyNotes(e.target.value)}
              placeholder="Contoh: Ingin melihat kamar dengan kamar mandi dalam."
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submittingSurvey}
            className="w-full rounded-xl bg-[#790F13] py-3 text-sm font-extrabold text-white hover:bg-[#5F0C0F] disabled:opacity-50"
          >
            {submittingSurvey ? 'Menjadwalkan...' : 'Kirim Permintaan Survei'}
          </button>
        </form>
      </Modal>

      {/* Report Modal */}
      <Modal
        open={reportModal}
        onClose={() => setReportModal(false)}
        title="Laporkan Listing Kost"
        subtitle="Bantu menjaga keakuratan informasi di CariKostKita"
      >
        <form onSubmit={handleReport} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Alasan Laporan</label>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-3 py-2.5 text-sm"
            >
              <option value="Informasi tidak sesuai">Informasi harga / fasilitas tidak sesuai</option>
              <option value="Alamat atau lokasi palsu">Alamat atau titik peta tidak akurat</option>
              <option value="Indikasi penipuan">Indikasi penipuan</option>
              <option value="Konten tidak pantas">Foto atau deskripsi tidak pantas</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#5C4E4B] mb-1">Detail Penjelasan</label>
            <textarea
              required
              rows={3}
              value={reportDesc}
              onChange={(e) => setReportDesc(e.target.value)}
              placeholder="Jelaskan ketidaksesuaian yang Anda temukan..."
              className="w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] p-3 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submittingReport}
            className="w-full min-h-[44px] rounded-xl bg-red-700 py-3 text-sm font-extrabold text-white hover:bg-red-800 disabled:opacity-50"
          >
            {submittingReport ? 'Mengirim Laporan...' : 'Kirim Laporan'}
          </button>
        </form>
      </Modal>

      {/* Sticky Mobile Bottom Conversion Bar */}
      <div className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#E8E0D5] bg-white/95 backdrop-blur-md px-4 py-2.5 shadow-lg">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2.5">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#6A5D5A]">Mulai</p>
            <p className="text-sm font-extrabold text-[#790F13] tabular-nums truncate">
              {formatRupiah(displayPrice)}
              {displayPrice > 0 && <span className="text-xs font-semibold text-[#6A5D5A]">/bln</span>}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleStartChat}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-3.5 text-xs font-bold text-[#261B19]"
            >
              <MessageSquare className="h-4 w-4 text-[#790F13]" />
              <span>Chat</span>
            </button>
            {isKostFull ? (
              <button
                type="button"
                disabled={waitlistBusy}
                onClick={handleToggleWaitlist}
                className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition disabled:opacity-60 ${
                  waitlisted
                    ? 'border border-emerald-300 bg-emerald-50 text-emerald-900'
                    : 'bg-[#790F13] text-white'
                }`}
              >
                <BellRing className="h-4 w-4" />
                <span>{waitlistBusy ? '...' : waitlisted ? 'Di Waitlist' : 'Masuk Waitlist'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (!user) return requireLoginRedirect('memesan kamar');
                  setDurationMonths(simMonths);
                  setBookingModal(true);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white"
              >
                <DoorOpen className="h-4 w-4" />
                <span>Ajukan Sewa</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Contextual Login Prompt Modal */}
      <Modal
        open={Boolean(authPromptAction)}
        onClose={() => setAuthPromptAction(null)}
        title={`Masuk untuk ${authPromptAction || 'melanjutkan'}`}
        subtitle="Gratis — akun dibutuhkan agar Anda dapat mengirim pesan, menyimpan favorit, dan memantau status pengajuan."
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E8E0D5] bg-[#FCFAF5] p-3.5 text-xs text-[#5C4E4B] leading-relaxed">
            Pengajuan sewa atau survei bersifat koordinasi langsung dengan pemilik tanpa kewajiban pembayaran di muka sebelum disetujui.
          </div>
          <div className="flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setAuthPromptAction(null)}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8CEBF] px-4 text-xs font-bold text-[#5C4E4B]"
            >
              Nanti Saja
            </button>
            <button
              type="button"
              onClick={() => {
                const next = typeof window !== 'undefined' ? window.location.pathname : '/cari';
                setAuthPromptAction(null);
                router.push(`/login?next=${encodeURIComponent(next)}`);
              }}
              className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
            >
              Masuk Sekarang
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
