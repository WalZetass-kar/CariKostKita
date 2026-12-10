'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'motion/react';
import { SearchWidget } from '../components/kost/SearchWidget';
import { KostCard } from '../components/kost/KostCard';
import { PublicNavbar } from '../components/layout/PublicNavbar';
import { PublicFooter } from '../components/layout/PublicFooter';
import {
  EditorialReveal,
  HorizontalScrollStory,
  HorizontalSnapRail,
  ParallaxLayer,
  ScrollProgressBar,
  type StoryChapter,
} from '../components/landing/MotionPrimitives';
import { LandingMotionRuntime } from '../components/landing/LandingMotionRuntime';
import { RoughEmphasis, splitHeadlineEmphasis } from '../components/ui/RoughEmphasis';
import { LottieIllustration } from '../components/ui/LottieIllustration';
import { useAuth } from '../components/providers/AppProviders';
import {
  PEKANBARU_CAMPUSES,
  type CampusPopularSummary,
  type CategorySummary,
  type LandingCatalogSummary,
  type PopularLocationSummary,
} from '../lib/landing-catalog';
import { MaroonCtaGeometricAccent } from './section-patterns';
import { HousingSilhouetteBackdrop } from '../components/layout/HousingSilhouetteBackdrop';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import {
  faBuilding,
  faDownload,
  faSearch,
  faLocationDot,
  faShieldHalved,
  faBolt,
  faLock,
  faCompass,
  faCheck,
  faBars,
  faXmark,
  faChevronDown,
  faChevronUp,
  faEnvelope,
  faMapPin,
  faRotateRight,
} from '@fortawesome/free-solid-svg-icons';
import {
  faAndroid,
  faWhatsapp,
  faGithub,
  faInstagram,
  faFacebook,
  faTiktok,
} from '@fortawesome/free-brands-svg-icons';
import { config } from '@fortawesome/fontawesome-svg-core';
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core';
import {
  subscribeLandingRealtime,
  type RealtimeStatus,
  type SettingsUpdatedPayload,
} from '../lib/landing-realtime';
import {
  defaultConfig,
  resolveSettings,
  type AppConfigState,
} from '../lib/landing-config';

config.autoAddCss = false;

const rawApiUrl =
  process.env.NEXT_PUBLIC_CARIKOSTKITA_API_URL ||
  process.env.CARIKOSTKITA_API_URL ||
  'https://api.carikostkita.my.id';

const publicApiUrl = (
  rawApiUrl.includes('carikostkitafastapi.vercel.app')
    ? 'https://api.carikostkita.my.id'
    : rawApiUrl
).replace(/\/+$/, '');

const ICON_MAP: Record<string, IconDefinition> = {
  shield: faShieldHalved,
  bolt: faBolt,
  lock: faLock,
  search: faSearch,
  location: faLocationDot,
  'location-dot': faLocationDot,
  compass: faCompass,
  building: faBuilding,
  download: faDownload,
  mappin: faMapPin,
  check: faCheck,
  whatsapp: faWhatsapp as unknown as IconDefinition,
};

function resolveFaIcon(name?: string, fallback: IconDefinition = faCheck): IconDefinition {
  if (!name) return fallback;
  const clean = name.toLowerCase().replace(/^(fa-|icon-)/, '');
  return ICON_MAP[clean] || fallback;
}

function popupSignatureOf(cfg: {
  popupTitle: string;
  popupContent: string;
  popupImageUrl: string;
  popupButtonLabel: string;
  popupButtonUrl: string;
}): string {
  return [
    cfg.popupTitle || '',
    cfg.popupContent || '',
    cfg.popupImageUrl || '',
    cfg.popupButtonLabel || '',
    cfg.popupButtonUrl || '',
  ].join('|');
}

function dismissPopupSignature(cfg: {
  popupTitle: string;
  popupContent: string;
  popupImageUrl: string;
  popupButtonLabel: string;
  popupButtonUrl: string;
}): void {
  try {
    sessionStorage.setItem('ckk_popup_dismissed_sig', popupSignatureOf(cfg));
  } catch {
    // Ignore storage unavailability
  }
}

async function safeParseResponse(res: Response | null | undefined) {
  if (!res || !res.ok) return null;
  try {
    const text = await res.text();
    if (!text || !text.trim()) return null;
    return JSON.parse(text);
  } catch {
    return null;
  }
}

interface KostListing {
  id: number | string;
  name?: string;
  nama_kost?: string;
  district?: string | null;
  kecamatan?: string | null;
  city?: string | null;
  kota?: string | null;
  address?: string | null;
  alamat?: string | null;
  tipe_kost?: string | null;
  gender_type?: string | null;
  price?: number | null;
  harga?: number | null;
  price_min?: number | null;
  top_facilities?: string[];
  facilities?: unknown;
  thumbnail_url?: string | null;
  image_urls?: string[] | null;
  verification_status?: string | null;
}

const DEFAULT_FALLBACK_CATEGORIES: CategorySummary[] = [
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
    description: 'Pilihan aman khusus mahasiswi dan karyawati dengan prioritas privasi penghuni.',
    count: 0,
    minPrice: null,
    href: '/cari?tipe_kost=PUTRI',
  },
  {
    key: 'CAMPUR',
    label: 'Kost Campur',
    description: 'Unit campuran hingga rumah kontrakan tahunan untuk fleksibilitas tinggal.',
    count: 0,
    minPrice: null,
    href: '/cari?tipe_kost=CAMPUR',
  },
];

const STORY_CHAPTERS: StoryChapter[] = [
  {
    step: '01',
    tag: 'Peta & Radius Kampus',
    title: 'Telusuri Lokasi Strategis di Seluruh Pekanbaru',
    summary:
      'Cari hunian berdasarkan kedekatan ke kampus UNRI Panam, UIR Marpoyan, UIN Suska, atau pusat kota melalui peta interaktif dan sortir jarak otomatis.',
    highlights: [
      'Filter kecamatan dan kata kunci area langsung di peta',
      'Pin koordinat GPS akurat dengan kartu pratinjau instan',
      'Pengurutan kost terdekat dari titik tengah peta aktif',
    ],
    mockup: '/mockup-app-peta.webp',
    mockupAlt: 'Layar Peta Interaktif Kost Pekanbaru CariKostKita',
    href: '/cari?view=map',
    ctaLabel: 'Buka Peta Kost Interaktif',
  },
  {
    step: '02',
    tag: 'Transparansi Harga',
    title: 'Bandingkan Biaya Sewa & Fasilitas Kamar Sebelum Survei',
    summary:
      'Setiap halaman detail mencantumkan rentang tarif kamar, rincian fasilitas utama, dan simulasi estimasi pembayaran per bulan maupun per semester.',
    highlights: [
      'Filter khusus kost Putra, Putri, atau Campur',
      'Rentang harga min hingga max dalam satu bilah pencarian',
      'Status ketersediaan kamar dan kelengkapan fasilitas kamar',
    ],
    mockup: '/mockup-app-bandingkan.webp',
    mockupAlt: 'Layar Bandingkan Harga & Fasilitas Kost CariKostKita',
    href: '/cari',
    ctaLabel: 'Bandingkan Kost di Katalog',
  },
  {
    step: '03',
    tag: 'Web & Android Tersinkron',
    title: 'Satu Akun untuk Portal CariKost, Chat, dan Aplikasi Android',
    summary:
      'Daftar favorit, riwayat percakapan real-time dengan pemilik, pengajuan survei lokasi, dan tagihan sewa tersimpan dalam backend yang sama.',
    highlights: [
      'Masuk dengan Email atau Google Sign-In',
      'Chat langsung antara pencari dan pemilik properti',
      'Pantau jadwal survei dan tagihan dalam satu dashboard',
    ],
    mockup: '/mockup-app-chat.webp',
    mockupAlt: 'Layar Chat Langsung Pemilik & Pencari CariKostKita',
    href: '/login',
    ctaLabel: 'Masuk ke Akun',
  },
  {
    step: '04',
    tag: 'Tanpa Perantara',
    title: 'Terhubung Langsung ke Pemilik Sah Properti',
    summary:
      'Ajukan jadwal survei lokasi atau hubungi pengelola kost lewat ruang chat CariKostKita dan WhatsApp resmi tanpa potongan komisi perantara.',
    highlights: [
      'Kontak langsung milik pemilik atau pengelola resmi',
      'Simulasi total biaya masuk sebelum mengajukan booking',
      'Dukungan pengajuan akun Pemilik Kost gratis di platform',
    ],
    mockup: '/mockup-app-profil.webp',
    mockupAlt: 'Layar Profil & Akun Pemilik Kost CariKostKita',
    href: '/cara-kerja',
    ctaLabel: 'Pelajari Alur Penggunaan',
  },
];

export default function LandingClient({
  initialSettings,
  initialAds = [],
  initialCatalog,
  initialKosts = [],
}: {
  initialSettings?: Record<string, any> | null;
  initialAds?: any[];
  initialCatalog?: LandingCatalogSummary | null;
  initialKosts?: KostListing[];
}) {
  const reducedMotion = useReducedMotion();
  const { user: authUser } = useAuth();
  const [appConfig, setAppConfig] = useState<AppConfigState>(() =>
    resolveSettings(initialSettings, defaultConfig)
  );
  const [, setRealtimeStatus] = useState<RealtimeStatus>('CONNECTING');
  const [, setSettingsRevision] = useState(0);
  const appliedRevisionRef = useRef(0);
  const appliedContentRef = useRef<string>('');

  // UI state
  const [showModal, setShowModal] = useState(false);
  const [showPopupModal, setShowPopupModal] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<Set<number>>(new Set());

  // Featured Kost state (seeded from SSR catalog summary)
  const seededKosts = useMemo<KostListing[]>(() => {
    if (initialCatalog?.featuredKosts && initialCatalog.featuredKosts.length > 0) {
      return initialCatalog.featuredKosts;
    }
    return initialKosts || [];
  }, [initialCatalog, initialKosts]);

  const [kosts, setKosts] = useState<KostListing[]>(seededKosts);
  const [loadingKosts, setLoadingKosts] = useState(seededKosts.length === 0);
  const [kostsError, setKostsError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'PUTRA' | 'PUTRI' | 'CAMPUR'>('ALL');
  const skipInitialAllFetchRef = useRef(seededKosts.length > 0);

  // FAQ state
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [ads, setAds] = useState<any[]>(initialAds || []);

  const catalogStats = initialCatalog?.stats || {
    totalKosts: 0,
    totalWithCoords: 0,
    totalPekanbaru: 0,
    totalCities: 0,
    totalPekanbaruDistricts: 0,
  };
  const categorySummaries =
    initialCatalog?.categorySummaries && initialCatalog.categorySummaries.length > 0
      ? initialCatalog.categorySummaries
      : DEFAULT_FALLBACK_CATEGORIES;
  const popularLocations: PopularLocationSummary[] = initialCatalog?.popularLocations || [];
  const campusPopulars: CampusPopularSummary[] = initialCatalog?.campusPopulars || [];
  const [selectedCampusId, setSelectedCampusId] = useState<string>(
    () => campusPopulars[0]?.id || 'UNRI'
  );
  const activeCampus = useMemo(
    () => campusPopulars.find((c) => c.id === selectedCampusId) || campusPopulars[0] || null,
    [campusPopulars, selectedCampusId]
  );

  const activePopupAd = useMemo(() => {
    return (ads || []).find(
      (a) =>
        (String(a.ad_type || '').toLowerCase() === 'pop-up' ||
          String(a.ad_type || '').toLowerCase() === 'popup' ||
          String(a.position || '').toLowerCase().includes('buka')) &&
        a.is_active !== false
    );
  }, [ads]);

  const activePopupAdRef = useRef<any>(null);
  activePopupAdRef.current = activePopupAd;

  useEffect(() => {
    if (activePopupAd) {
      try {
        const sig = `ckk_ad_popup_${activePopupAd.id}_${activePopupAd.title}`;
        const dismissed = sessionStorage.getItem('ckk_ad_popup_dismissed');
        if (dismissed !== sig) {
          setShowPopupModal(true);
        }
      } catch {
        setShowPopupModal(true);
      }
    }
  }, [activePopupAd]);

  const handleClosePopup = useCallback(() => {
    setShowPopupModal(false);
    if (activePopupAd) {
      try {
        sessionStorage.setItem(
          'ckk_ad_popup_dismissed',
          `ckk_ad_popup_${activePopupAd.id}_${activePopupAd.title}`
        );
      } catch {
        // Ignore storage unavailability
      }
    }
    dismissPopupSignature(appConfig);
  }, [activePopupAd, appConfig]);

  // Fetch featured kosts from API
  const fetchKosts = useCallback(
    async (filter: 'ALL' | 'PUTRA' | 'PUTRI' | 'CAMPUR') => {
      if (filter === 'ALL' && seededKosts.length > 0) {
        setKosts(seededKosts);
        setLoadingKosts(false);
        setKostsError(null);
        return;
      }
      setLoadingKosts(true);
      setKostsError(null);
      try {
        const filterParam = filter === 'ALL' ? '' : `&tipe_kost=${filter}`;
        const res = await fetch(`/api/kost?page_size=12${filterParam}`, { cache: 'no-store' });
        if (!res.ok) {
          throw new Error('Server katalog mengembalikan respons tidak valid.');
        }
        const json = await res.json();
        const rawList: KostListing[] = Array.isArray(json?.data) ? json.data : [];
        const sorted = [...rawList].sort((a, b) => {
          const aHasImg = Boolean(
            (a.thumbnail_url && a.thumbnail_url.trim()) ||
              (Array.isArray(a.image_urls) && a.image_urls.length > 0)
          );
          const bHasImg = Boolean(
            (b.thumbnail_url && b.thumbnail_url.trim()) ||
              (Array.isArray(b.image_urls) && b.image_urls.length > 0)
          );
          return Number(bHasImg) - Number(aHasImg);
        });
        setKosts(sorted.slice(0, 10));
      } catch {
        setKostsError('Gagal memuat daftar kost dari server. Periksa koneksi Anda dan coba muat ulang.');
      } finally {
        setLoadingKosts(false);
      }
    },
    [seededKosts]
  );

  useEffect(() => {
    if (!authUser) {
      setFavoriteIds(new Set());
      return;
    }
    let active = true;
    fetch('/api/bff/api/v1/favorites', { credentials: 'same-origin', cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        const ids = new Set<number>(
          (Array.isArray(json?.data) ? json.data : [])
            .map((row: { kost_id?: number }) => Number(row.kost_id))
            .filter(Boolean)
        );
        setFavoriteIds(ids);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authUser]);

  // Fetch ads from API
  const fetchAds = useCallback(async () => {
    try {
      const res = await fetch('/api/ads', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data) && json.data.length > 0) {
          setAds(json.data);
        } else {
          setAds([]);
        }
      }
    } catch {
      // Optional ads refresh failure does not block page
    }
  }, []);

  useEffect(() => {
    if (skipInitialAllFetchRef.current && activeFilter === 'ALL') {
      skipInitialAllFetchRef.current = false;
    } else {
      void fetchKosts(activeFilter);
    }
  }, [activeFilter, fetchKosts]);

  // Fetch CMS configuration
  const fetchConfig = useCallback(async (reason = 'init') => {
    try {
      const [fullResult, proxyResult] = await Promise.allSettled([
        fetch(publicApiUrl + '/api/v1/public/settings', { cache: 'no-store' }),
        fetch('/api/settings', { cache: 'no-store' }),
      ]);
      const [fullJson, proxyJson] = await Promise.all([
        fullResult.status === 'fulfilled' ? safeParseResponse(fullResult.value) : Promise.resolve(null),
        proxyResult.status === 'fulfilled' ? safeParseResponse(proxyResult.value) : Promise.resolve(null),
      ]);

      const full = {
        ...(fullJson?.data || {}),
        ...(proxyJson?.data || {}),
      };

      const incomingRevision = Number(full.revision ?? 0) || 0;
      if (incomingRevision > 0) {
        appliedRevisionRef.current = incomingRevision;
        setSettingsRevision(incomingRevision);
      }

      const isFalse = (val: any) => val === false || val === 'false' || val === 0 || val === '0';
      const isTrue = (val: any) => val === true || val === 'true' || val === 1 || val === '1';

      const popupActiveResolved =
        isFalse(full.popupActive) || isFalse(full.popup_active)
          ? false
          : isTrue(full.popupActive) || isTrue(full.popup_active)
            ? true
            : false;

      const nextPopupTitle = full.popupTitle ?? full.popup_title ?? '';
      const nextPopupContent = full.popupContent ?? full.popup_content ?? '';
      const nextPopupImage = full.popupImageUrl ?? full.popup_image_url ?? '';
      const nextPopupLabel = full.popupButtonLabel ?? full.popup_button_label ?? '';
      const nextPopupUrl = full.popupButtonUrl ?? full.popup_button_url ?? '';
      const popupSignature = [
        nextPopupTitle,
        nextPopupContent,
        nextPopupImage,
        nextPopupLabel,
        nextPopupUrl,
      ].join('|');

      if (popupActiveResolved) {
        try {
          const dismissedSig = sessionStorage.getItem('ckk_popup_dismissed_sig');
          if (dismissedSig !== popupSignature) {
            setShowPopupModal(true);
          }
        } catch {
          setShowPopupModal(true);
        }
      } else if (!activePopupAdRef.current) {
        setShowPopupModal(false);
      }

      setAppConfig((current) => {
        const next = resolveSettings(full, current);
        const signature = JSON.stringify(next);
        if (reason !== 'init' && signature === appliedContentRef.current) {
          return current;
        }
        appliedContentRef.current = signature;
        return next;
      });
    } catch {
      // Retain SSR initial settings on transient refresh failure
    }
  }, []);

  useEffect(() => {
    void fetchConfig('init');
  }, [fetchConfig]);

  // Dynamic browser tab favicon updater from Admin-Gue
  useEffect(() => {
    if (appConfig.faviconUrl && typeof document !== 'undefined') {
      const link =
        (document.querySelector("link[rel*='icon']") as HTMLLinkElement) ||
        document.createElement('link');
      link.type = 'image/x-icon';
      link.rel = 'shortcut icon';
      link.href = appConfig.faviconUrl;
      document.getElementsByTagName('head')[0]?.appendChild(link);
    }
  }, [appConfig.faviconUrl]);

  // Realtime subscription
  useEffect(() => {
    let unsubscribe: (() => void) | null = null;
    let cancelled = false;

    subscribeLandingRealtime({
      onSettingsUpdated: (payload: SettingsUpdatedPayload) => {
        const incoming = Number(payload?.revision ?? 0) || 0;
        if (incoming > 0 && incoming <= appliedRevisionRef.current) return;
        void fetchConfig('realtime');
      },
      onAdsChanged: () => {
        void fetchAds();
      },
      onStatusChange: (status: RealtimeStatus) => {
        if (!cancelled) setRealtimeStatus(status);
      },
    }).then((unsub) => {
      if (cancelled) {
        if (unsub) unsub();
      } else {
        unsubscribe = unsub;
      }
    });

    return () => {
      cancelled = true;
      if (unsubscribe) unsubscribe();
    };
  }, [fetchConfig, fetchAds]);

  // Periodic poll + focus refresh
  useEffect(() => {
    const onFocus = () => {
      void fetchConfig('focus');
      void fetchAds();
    };
    window.addEventListener('focus', onFocus);
    const interval = setInterval(() => {
      void fetchConfig('poll');
      void fetchAds();
    }, 15000);

    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(interval);
    };
  }, [fetchConfig, fetchAds]);

  // Escape key listener for modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showModal) setShowModal(false);
        else if (showPopupModal) handleClosePopup();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showModal, showPopupModal, handleClosePopup]);

  const apk = appConfig.apk || '/releases/CariKostKita-v1.0-release.apk';
  const waNumber = appConfig.waNumber || '6285272160879';
  const waHelpUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    `Halo Admin ${appConfig.appName}, saya ingin bertanya mengenai pencarian kost di ${appConfig.targetCity}.`
  )}`;
  const waOwnerUrl = `https://wa.me/${waNumber}?text=${encodeURIComponent(
    `Halo Admin ${appConfig.appName}, saya pemilik properti di ${appConfig.targetCity} ingin mendaftarkan unit kost saya.`
  )}`;

  const handleDownloadClick = () => {
    setShowModal(true);
  };

  const formatPrice = (priceVal?: number | null) => {
    if (!priceVal || priceVal <= 0) return 'Hubungi Pemilik';
    return `Rp ${Number(priceVal).toLocaleString('id-ID')}`;
  };

  const activeBannerHeadline = activePopupAd?.title || appConfig.popupTitle || '';
  const activeBannerCopy = activePopupAd?.description || appConfig.popupContent || '';
  const activeBannerHref = activePopupAd?.target_url || appConfig.popupButtonUrl || '';
  const showAnnouncementStrip =
    showPopupModal &&
    (Boolean(activePopupAd) ||
      (appConfig.popupActive && Boolean(activeBannerHeadline || activeBannerCopy)));

  return (
    <div
      className="min-h-screen flex flex-col bg-[#FCFAF5] text-[#261B19]"
      style={
        {
          '--brand': appConfig.brandColor || '#790F13',
          overflowX: 'clip',
        } as React.CSSProperties
      }
    >
      <ScrollProgressBar />
      <LandingMotionRuntime />

      <PublicNavbar
        variant="floating"
        onOpenApkGuide={() => setShowModal(true)}
        apkHref={apk}
        brandName={appConfig.appName || 'CariKostKita'}
        logoUrl={appConfig.logoUrl || '/icon.png'}
      />

      {/* Non-blocking Announcement Strip (Replaces blocking modal popup on arrival) */}
      {showAnnouncementStrip ? (
        <aside
          role="region"
          aria-label="Pengumuman CariKostKita"
          className="bg-[#3A090B] text-white text-xs sm:text-sm py-2.5 px-4 lg:pt-24 border-b border-white/15 relative z-40"
        >
          <div className="shell flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span className="rounded-md bg-[#E8C589] px-2 py-0.5 text-xs font-extrabold text-[#261B19] shrink-0">
                {activePopupAd ? 'Promo' : 'Info'}
              </span>
              <p className="font-semibold truncate">
                {activeBannerHeadline || activeBannerCopy}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {activeBannerHref && (
                <a
                  href={activeBannerHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center rounded-lg bg-white px-3 text-xs font-extrabold text-[#790F13] hover:bg-[#FDF2F2]"
                >
                  {activePopupAd ? 'Lihat Promo' : appConfig.popupButtonLabel || 'Buka Tautan'}
                </a>
              )}
              <button
                type="button"
                onClick={handleClosePopup}
                aria-label="Tutup pengumuman"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-[#E8C589] hover:bg-white/10"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>
          </div>
        </aside>
      ) : appConfig.bannerActive && appConfig.bannerText ? (
        <aside
          role="region"
          aria-label="Pengumuman Penting"
          className="bg-[var(--brand)] text-white text-xs sm:text-sm font-semibold pt-20 pb-2.5 lg:pt-24 px-4 text-center flex items-center justify-center gap-2 z-40 relative"
        >
          <span>{appConfig.bannerText}</span>
          {appConfig.bannerLink && (
            <a href={appConfig.bannerLink} className="underline hover:opacity-90 ml-1 font-bold">
              Lihat Selengkapnya
            </a>
          )}
        </aside>
      ) : null}

      {/* Section 1: Focused Editorial Hero */}
      <section className="hero-section hero-section--merged">
        <ParallaxLayer speed={0.22} maxOffsetPx={72} className="hero-city-bg" />

        <div className="shell relative z-10 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 xl:gap-10 items-center pt-24 pb-14 sm:pt-28 sm:pb-16 lg:py-16">
            {/* Editorial Copy + Search Form + 4 Static Campus Chips */}
            <div className="lg:col-span-7 xl:col-span-6 space-y-5 text-center lg:text-left">
              <h1 className="hero-title ckk-hero-entry ckk-hero-entry--title">
                {(() => {
                  const headlineText =
                    appConfig.heroHeadline &&
                    appConfig.heroHeadline !== 'Temukan Kost Nyaman & Terpercaya di Pekanbaru'
                      ? appConfig.heroHeadline
                      : 'Temukan Tempat Tinggal yang Terasa Seperti Rumah.';
                  const { prefix, focus } = splitHeadlineEmphasis(headlineText);
                  if (!focus) return headlineText;
                  return (
                    <>
                      {prefix}{' '}
                      <RoughEmphasis
                        className={`text-[#FDF2DC] ${focus.length <= 16 ? 'whitespace-nowrap' : ''}`}
                      >
                        {focus}
                      </RoughEmphasis>
                    </>
                  );
                })()}
              </h1>

              <p className="hero-subtitle ckk-hero-entry ckk-hero-entry--subtitle mx-auto lg:mx-0">
                {appConfig.heroSubheadline && !appConfig.heroSubheadline.startsWith('CariKostKita hadir')
                  ? appConfig.heroSubheadline
                  : 'Jelajahi pilihan kost di Pekanbaru dan sekitarnya dengan foto asli pemilik, harga bulanan yang jelas, serta peta interaktif.'}
              </p>

              <div className="ckk-hero-entry ckk-hero-entry--search pt-1 text-left">
                <SearchWidget variant="hero" />
              </div>

              <div className="ckk-hero-entry ckk-hero-entry--actions flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <Link href="/cari" className="btn-white">
                  <FontAwesomeIcon icon={faSearch} />
                  <span>Jelajahi Katalog Kost</span>
                </Link>

                <a
                  href={apk}
                  className="btn-hero-outline"
                  onClick={handleDownloadClick}
                  download
                >
                  <FontAwesomeIcon icon={faDownload} />
                  <span>Download Aplikasi APK</span>
                </a>
              </div>

              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-2 text-xs font-semibold text-[#F8E5E5]">
                <span className="inline-flex items-center gap-1.5">
                  <FontAwesomeIcon icon={faAndroid} className="text-[#E8C589]" />
                  <span>Android {appConfig.versionName || 'v1.0'}</span>
                </span>
                <span aria-hidden="true">|</span>
                <span>{appConfig.apkSize || '8.3 MB'}</span>
                <span aria-hidden="true">|</span>
                <span>{appConfig.minAndroid || 'Android 8.0+'}</span>
                <span aria-hidden="true">|</span>
                <button
                  type="button"
                  onClick={() => setShowModal(true)}
                  className="min-h-[44px] inline-flex items-center text-[#E8C589] font-bold underline hover:text-white transition"
                >
                  Panduan Pasang APK
                </button>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-extrabold uppercase tracking-wider text-[#E8C589] text-center lg:text-left">
                  Akses Cepat Dekat Kampus:
                </span>
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2">
                  {PEKANBARU_CAMPUSES.map((campus) => (
                    <Link
                      key={campus.id}
                      href={campus.href}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-white/25 bg-[#3A090B]/80 px-3.5 text-xs font-bold text-white hover:border-[#E8C589] hover:bg-white hover:text-[#790F13] transition"
                    >
                      <img
                        src={campus.logoUrl}
                        alt=""
                        className="h-5 w-5 rounded-full bg-white object-contain p-0.5"
                      />
                      <span>{campus.shortName}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Balanced 3-Phone Parallax Fan Showcase */}
            <div className="lg:col-span-5 xl:col-span-6 flex flex-col items-center justify-center">
              <motion.div
                className="ckk-hero-mockup-card relative flex items-center justify-center w-full max-w-[344px] sm:max-w-[460px] lg:max-w-[400px] xl:max-w-[500px] mx-auto pt-4 pb-2"
                whileHover={reducedMotion ? undefined : { y: -8, scale: 1.015 }}
                transition={{ type: 'spring', stiffness: 260, damping: 22 }}
              >
                {/* Left Flank Screen: Pilihan Kost Putra */}
                <ParallaxLayer
                  speed={-0.16}
                  maxOffsetPx={34}
                  className="absolute left-2 sm:left-0 top-7 sm:top-9 w-[126px] sm:w-[168px] lg:w-[146px] xl:w-[188px] z-[1]"
                >
                  <div className="-rotate-[6deg] origin-center transition-transform duration-300">
                    <Image
                      src="/mockup-app-peta.webp"
                      alt="Tampilan Peta Interaktif Kost CariKostKita"
                      width={188}
                      height={384}
                      priority
                      className="w-full h-auto block"
                      style={{ width: '100%', height: 'auto', filter: 'drop-shadow(0 18px 34px rgba(0, 0, 0, 0.38))' }}
                      unoptimized
                    />
                  </div>
                </ParallaxLayer>

                {/* Right Flank Screen: Pencarian Kost */}
                <ParallaxLayer
                  speed={-0.22}
                  maxOffsetPx={40}
                  className="absolute right-2 sm:right-0 top-7 sm:top-9 w-[126px] sm:w-[168px] lg:w-[146px] xl:w-[188px] z-[1]"
                >
                  <div className="rotate-[6deg] origin-center transition-transform duration-300">
                    <Image
                      src="/mockup-app-cari.webp"
                      alt="Tampilan Pencarian Kost CariKostKita"
                      width={188}
                      height={384}
                      priority
                      className="w-full h-auto block"
                      style={{ width: '100%', height: 'auto', filter: 'drop-shadow(0 18px 34px rgba(0, 0, 0, 0.38))' }}
                      unoptimized
                    />
                  </div>
                </ParallaxLayer>

                {/* Center Flagship Screen: Beranda Utama Android */}
                <ParallaxLayer
                  speed={-0.08}
                  maxOffsetPx={26}
                  className="relative z-[2] w-[172px] sm:w-[222px] lg:w-[206px] xl:w-[238px]"
                >
                  <div className="hero-phone-frame ckk-hero-phone-settle">
                    <Image
                      src="/mockup-app-beranda.webp"
                      alt="Tampilan Beranda Aplikasi CariKostKita"
                      width={238}
                      height={486}
                      priority
                      unoptimized
                      style={{ width: '100%', height: 'auto' }}
                    />
                  </div>
                </ParallaxLayer>
              </motion.div>
            </div>
          </div>
        </div>
      </section>

      {/* Promotional Ads / Sponsored Banners */}
      {ads.length > 0 && (
        <section className="py-6 bg-[#F6F2EA] border-b border-[#E8E0D5]" aria-label="Iklan dan Promosi">
          <div className="shell">
            <div className="space-y-4">
              {ads.map((ad, idx) => (
                <div
                  key={ad.id || idx}
                  className="relative overflow-hidden rounded-2xl bg-[#790F13] text-white flex flex-col md:flex-row items-center justify-between p-5 md:p-6 gap-6"
                >
                  <HousingSilhouetteBackdrop tone="dark" compact />
                  <div className="flex-1 space-y-2 text-center md:text-left z-10">
                    <span className="inline-block px-2.5 py-1 rounded-md text-xs font-extrabold uppercase tracking-wide bg-[#E8C589] text-[#261B19]">
                      Promosi Pilihan
                    </span>
                    <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                      {ad.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#F8E5E5] line-clamp-2 max-w-xl">
                      {ad.description ||
                        'Penawaran informasi kost pilihan dari mitra resmi CariKostKita.'}
                    </p>
                    {ad.target_url && (
                      <div className="pt-2">
                        <a
                          href={ad.target_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center justify-center bg-white hover:bg-[#FCFAF5] text-[#790F13] px-4 py-2 rounded-xl text-xs sm:text-sm font-extrabold transition"
                        >
                          Lihat Promo Selengkapnya
                        </a>
                      </div>
                    )}
                  </div>
                  {ad.image_url && (
                    <div className="w-full md:w-80 h-44 rounded-xl overflow-hidden shrink-0 border border-white/25 z-10 bg-[#3A090B]">
                      <img
                        src={ad.image_url}
                        alt={ad.title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Section 2: Featured Kost: Horizontal Editorial Rail */}
      <section id="akomodasi" className="section section--white scroll-mt-[70px] border-b border-[#E8E0D5]">
        <div className="shell">
          <EditorialReveal>
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
              <div className="max-w-2xl">
                <h2 className="section-title text-[#261B19]">Koleksi Kost Unggulan</h2>
                <p className="section-description">
                  Listing aktif langsung dari server CariKostKita, memprioritaskan unit yang telah melampirkan dokumentasi foto properti dari pemilik.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="filter-tabs" role="tablist" aria-label="Filter tipe hunian">
                  {(
                    [
                      { key: 'ALL', label: 'Semua' },
                      { key: 'PUTRA', label: 'Putra' },
                      { key: 'PUTRI', label: 'Putri' },
                      { key: 'CAMPUR', label: 'Campur' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={activeFilter === tab.key}
                      className={`filter-tab ${activeFilter === tab.key ? 'active' : ''}`}
                      onClick={() => setActiveFilter(tab.key)}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <Link
                  href="/cari"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-extrabold text-[#790F13] hover:border-[#790F13] hover:bg-[#FDF2F2] transition whitespace-nowrap"
                >
                  Lihat Semua Katalog
                </Link>
              </div>
            </div>
          </EditorialReveal>

          {loadingKosts ? (
            <div>
              <p className="mb-4 text-xs font-bold text-[#6A5D5A]" role="status">
                Memuat daftar kost...
              </p>
              <div className="flex overflow-x-auto gap-5 pb-3 ckk-hide-scrollbar">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="kost-card w-[82vw] sm:w-[310px] lg:w-[330px] shrink-0 animate-pulse"
                  >
                    <div className="kost-card-image-wrap bg-[#E8E0D5]" />
                    <div className="kost-card-body">
                      <div className="h-4 bg-[#E8E0D5] rounded w-1/3 mb-3" />
                      <div className="h-6 bg-[#E8E0D5] rounded w-4/5 mb-4" />
                      <div className="h-6 bg-[#E8E0D5] rounded w-1/2 mt-auto" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : kostsError ? (
            <div
              role="alert"
              className="rounded-2xl border border-[#F0CECE] bg-[#FDF2F2] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <h3 className="text-base font-extrabold text-[#790F13]">Katalog Gagal Dimuat</h3>
                <p className="mt-1 text-sm text-[#5C4E4B]">{kostsError}</p>
              </div>
              <button
                type="button"
                onClick={() => void fetchKosts(activeFilter)}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#790F13] px-5 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition"
              >
                <FontAwesomeIcon icon={faRotateRight} />
                <span>Muat Ulang Daftar</span>
              </button>
            </div>
          ) : kosts.length > 0 ? (
            <HorizontalSnapRail
              ariaLabel="Kost Unggulan"
              itemCount={kosts.length}
              resetKey={activeFilter}
              headerRight={
                <span className="text-xs font-bold text-[#6A5D5A] tabular-nums shrink-0">
                  {kosts.length} listing tampil
                </span>
              }
            >
              {kosts.map((item) => (
                <div
                  key={item.id}
                  className="w-[82vw] sm:w-[310px] lg:w-[330px] shrink-0 snap-start"
                >
                  <KostCard
                    kost={item as any}
                    initialFavorited={favoriteIds.has(Number(item.id))}
                    detailBasePath="/kost"
                    className="h-full"
                  />
                </div>
              ))}
            </HorizontalSnapRail>
          ) : (
            <div className="text-center py-12 bg-[#FCFAF5] rounded-2xl border border-[#E8E0D5] px-4">
              <LottieIllustration name="search" size={92} className="mb-2" />
              <h3 className="text-lg font-bold text-[#261B19] mb-1">
                Tidak ada kost ditemukan untuk kategori ini
              </h3>
              <p className="text-sm text-[#5C4E4B] mb-5">
                Belum ada listing pada filter tipe yang dipilih. Reset ke semua kategori untuk melihat seluruh daftar.
              </p>
              <button
                type="button"
                className="btn-secondary text-sm"
                onClick={() => setActiveFilter('ALL')}
              >
                Tampilkan Semua Kost
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Section 3 & 4: Popular Campus Kost (Pekanbaru) + Popular Locations + Categories */}
      <section id="lokasi" className="section scroll-mt-[70px] bg-[#FCFAF5]">
        <div className="shell space-y-16">
          {/* Kost Populer Dekat Kampus Pekanbaru */}
          {campusPopulars.length > 0 && (
            <div id="kampus" className="scroll-mt-[76px] space-y-7">
              <EditorialReveal>
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                  <div className="max-w-2xl">
                    <h2 className="section-title text-[#261B19]">Kost Populer Dekat Kampus</h2>
                    <p className="section-description">
                      Pilih kampus tujuan Anda di Pekanbaru untuk melihat kost terdekat lengkap dengan jarak dan harga sewa mulai per bulan.
                    </p>
                  </div>
                  <Link
                    href={activeCampus?.href || '/cari?kota=Kota+Pekanbaru'}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5F0C0F] transition whitespace-nowrap shadow-sm"
                  >
                    Lihat Semua Dekat {activeCampus?.shortName || 'Kampus'}
                  </Link>
                </div>
              </EditorialReveal>

              {/* Campus Selector Cards with Logos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {campusPopulars.map((campus) => {
                  const selected = activeCampus?.id === campus.id;
                  return (
                    <button
                      key={campus.id}
                      type="button"
                      onClick={() => setSelectedCampusId(campus.id)}
                      className={`text-left rounded-2xl border p-4 flex items-center gap-3.5 transition ${
                        selected
                          ? 'border-[#790F13] bg-[#FDF2F2] ring-2 ring-[#790F13]/15 shadow-sm'
                          : 'border-[#E8E0D5] bg-white hover:border-[#C5B9A8] hover:shadow-sm'
                      }`}
                    >
                      <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white p-1.5 shadow-sm">
                        <img
                          src={campus.logoUrl}
                          alt={`Logo ${campus.fullName}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-extrabold truncate ${
                            selected ? 'text-[#790F13]' : 'text-[#261B19]'
                          }`}
                        >
                          {campus.fullName}
                        </p>
                        <p className="text-xs font-semibold text-[#6A5D5A] truncate mt-0.5">
                          {campus.areaLabel}
                        </p>
                        {campus.minPrice !== null && (
                          <div className="mt-1.5 text-xs font-bold text-[#790F13] tabular-nums">
                            Mulai {formatPrice(campus.minPrice)}/bln
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Active Campus Popular Kost Cards */}
              {activeCampus && (
                activeCampus.sampleKosts.length > 0 ? (
                <div className="rounded-3xl border border-[#E8E0D5] bg-white p-5 sm:p-6 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8E0D5] pb-3.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white p-1">
                        <img
                          src={activeCampus.logoUrl}
                          alt={`Logo ${activeCampus.fullName}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-base font-extrabold text-[#261B19] truncate">
                          Rekomendasi Dekat {activeCampus.fullName}
                        </h3>
                        <p className="text-xs text-[#6A5D5A] truncate">
                          {activeCampus.areaLabel}
                        </p>
                      </div>
                    </div>
                    <Link
                      href={activeCampus.href}
                      className="inline-flex min-h-[44px] items-center text-xs font-extrabold text-[#790F13] hover:underline whitespace-nowrap"
                    >
                      Telusuri semua →
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {activeCampus.sampleKosts.map((k) => {
                      const distanceLabel =
                        k.distanceKm !== null
                          ? k.distanceKm < 1
                            ? `${Math.round(k.distanceKm * 1000)} m dari ${activeCampus.shortName}`
                            : `${k.distanceKm} km dari ${activeCampus.shortName}`
                          : null;
                      return (
                        <KostCard
                          key={`campus-${activeCampus.id}-${k.id}`}
                          kost={k as any}
                          initialFavorited={favoriteIds.has(Number(k.id))}
                          detailBasePath="/kost"
                          distanceBadgeText={distanceLabel}
                        />
                      );
                    })}
                  </div>
                </div>
                ) : (
                  <div className="rounded-3xl border border-[#E8E0D5] bg-white p-6 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white p-1">
                        <img
                          src={activeCampus.logoUrl}
                          alt={`Logo ${activeCampus.fullName}`}
                          className="max-h-full max-w-full object-contain"
                        />
                      </div>
                      <div>
                        <p className="text-sm font-extrabold text-[#261B19]">
                          Telusuri Kost di Sekitar {activeCampus.fullName}
                        </p>
                        <p className="text-xs text-[#6A5D5A]">
                          Buka katalog peta untuk melihat listing terbaru di radius kampus ini.
                        </p>
                      </div>
                    </div>
                    <Link
                      href={activeCampus.href}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#790F13] px-4 text-xs font-extrabold text-white hover:bg-[#5F0C0F]"
                    >
                      Buka Peta Sekitar {activeCampus.shortName}
                    </Link>
                  </div>
                )
              )}
            </div>
          )}

          {/* Popular Locations Rail */}
          <div>
            <EditorialReveal>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                <div className="max-w-2xl">
                  <h2 className="section-title text-[#261B19]">Lokasi Populer Pencari Kost</h2>
                  <p className="section-description">
                    Kecamatan utama di Kota Pekanbaru serta wilayah sekitar berdasarkan jumlah listing aktif terbanyak saat ini.
                  </p>
                </div>
                <Link
                  href="/cari?view=map"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8CEBF] bg-white px-4 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition whitespace-nowrap"
                >
                  Buka Peta Seluruh Area
                </Link>
              </div>
            </EditorialReveal>

            {popularLocations.length > 0 ? (
              <HorizontalSnapRail
                ariaLabel="Lokasi Populer"
                itemCount={popularLocations.length}
                headerRight={
                  <span className="text-xs font-bold text-[#6A5D5A] tabular-nums shrink-0">
                    {popularLocations.length} area aktif
                  </span>
                }
              >
                {popularLocations.map((loc) => (
                  <Link
                    key={`${loc.scope}-${loc.name}`}
                    href={loc.href}
                    className="group w-[74vw] sm:w-[250px] shrink-0 snap-start rounded-2xl border border-[#E8E0D5] bg-white p-5 flex flex-col justify-between gap-4 hover:border-[#790F13] transition"
                  >
                    <div className="space-y-1.5">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#7E5111]">
                        {loc.subtitle}
                      </span>
                      <h3 className="text-lg font-extrabold text-[#261B19] group-hover:text-[#790F13] transition">
                        {loc.name}
                      </h3>
                    </div>

                    <div className="border-t border-[#E8E0D5] pt-3 flex items-end justify-between gap-2 text-xs">
                      <div>
                        {loc.minPrice !== null && (
                          <p className="font-bold text-[#6A5D5A] tabular-nums">
                            Mulai {formatPrice(loc.minPrice)}/bln
                          </p>
                        )}
                      </div>
                      <span className="font-extrabold text-[#790F13]">Cari</span>
                    </div>
                  </Link>
                ))}
              </HorizontalSnapRail>
            ) : (
              <div className="rounded-2xl border border-[#E8E0D5] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <p className="text-sm text-[#5C4E4B]">
                  Data sebaran kecamatan sedang dimuat. Telusuri seluruh wilayah lewat halaman katalog kost.
                </p>
                <Link href="/cari" className="btn-primary text-xs">
                  Buka Halaman Cari
                </Link>
              </div>
            )}
          </div>

          {/* Asymmetric Property Categories + Interactive Map Card */}
          <div id="kategori" className="scroll-mt-[70px]">
            <EditorialReveal>
              <div className="max-w-2xl mb-8">
                <h2 className="section-title text-[#261B19]">Pilih Kategori Sesuai Preferensi Hunian</h2>
                <p className="section-description">
                  Saring langsung berdasarkan tipe penghuni atau buka peta interaktif untuk memilih titik kost yang paling dekat dengan aktivitas harian Anda.
                </p>
              </div>
            </EditorialReveal>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {/* Left Spotlight Map Exploration Card (RHYTHM 3 asymmetric anchor) */}
              <EditorialReveal direction="left" className="lg:col-span-5 flex">
              <div className="w-full relative overflow-hidden rounded-2xl bg-[#3A090B] text-white p-6 sm:p-8 flex flex-col justify-between min-h-[300px]">
                <HousingSilhouetteBackdrop tone="dark" />
                <div className="relative z-10 space-y-3">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-[#E8C589]">
                    Peta Interaktif Bergaya Android
                  </span>
                  <h3 className="text-2xl sm:text-[28px] font-extrabold leading-tight">
                    Telusuri Sebaran Kost Secara Visual
                  </h3>
                  <p className="text-sm text-[#F8E5E5] leading-relaxed">
                    Geser area peta, cek jarak presisi menuju kampus UNRI, UIR, atau UIN Suska, dan buka pratinjau kamar dalam satu klik.
                  </p>
                </div>

                <div className="relative z-10 pt-6">
                  <Link href="/cari?view=map" className="btn-white w-full sm:w-auto">
                    Buka Peta Kost Sekarang
                  </Link>
                </div>
              </div>
              </EditorialReveal>

              {/* Right Category Horizontal Snap on Mobile / Editorial Stacked Rows on Desktop */}
              <EditorialReveal direction="right" className="lg:col-span-7 min-w-0">
              <div className="flex overflow-x-auto snap-x snap-mandatory lg:flex-col gap-4 pb-2 lg:pb-0 ckk-hide-scrollbar">
                {categorySummaries.map((cat, idx) => (
                  <Link
                    key={cat.key}
                    href={cat.href}
                    className="group w-[78vw] sm:w-[320px] lg:w-full shrink-0 snap-start rounded-2xl border border-[#E8E0D5] bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-[#790F13] transition"
                  >
                    <div className="space-y-1.5 max-w-md">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xs font-extrabold text-[#7E5111] tabular-nums">
                          0{idx + 1}
                        </span>
                        <h3 className="text-lg font-extrabold text-[#261B19] group-hover:text-[#790F13] transition">
                          {cat.label}
                        </h3>
                      </div>
                      <p className="text-xs sm:text-sm text-[#5C4E4B] leading-relaxed">
                        {cat.description}
                      </p>
                    </div>

                    <div className="flex sm:flex-col sm:items-end justify-between gap-2 shrink-0 border-t sm:border-t-0 border-[#E8E0D5] pt-3 sm:pt-0">
                      <div className="sm:text-right">
                        {cat.minPrice !== null && (
                          <p className="text-xs font-bold text-[#790F13] tabular-nums">
                            Mulai {formatPrice(cat.minPrice)}/bln
                          </p>
                        )}
                      </div>
                      <span className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-extrabold text-[#261B19] group-hover:border-[#790F13] group-hover:bg-[#790F13] group-hover:text-white transition">
                        Jelajahi Kategori
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
              </EditorialReveal>
            </div>
          </div>
        </div>
      </section>

      {/* Section 5: Horizontal Storytelling Showcase */}
      <HorizontalScrollStory
        chapters={STORY_CHAPTERS}
        heading="Alur Cari & Kelola Kost dalam Satu Ekosistem"
        subheading="Dari pemetaan lokasi hingga komunikasi langsung dengan pemilik, seluruh proses di portal web dan Android terhubung ke database yang sama."
      />

      {/* Section 6: Real Data Ledger & Editorial Trust Commitments (Asymmetric 12-Col) */}
      <section id="kepercayaan" className="section section--white scroll-mt-[70px] border-b border-[#E8E0D5]">
        <div className="shell">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            {/* Sticky Real Data Ledger (R-17: exclusively server-verified data) */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6" id="statistik">
              <div>
                <h2 className="section-title text-[#261B19]">
                  Transparansi Informasi &amp; Komitmen Layanan
                </h2>
                <p className="section-description">
                  Seluruh rincian kamar, foto pemilik, harga bulanan, dan komunikasi pengelola disajikan secara terbuka untuk membantu Anda memilih hunian dengan tenang.
                </p>
              </div>
              <div>
                <Link href="/cari" className="btn-primary text-xs">
                  Jelajahi Katalog Kost
                </Link>
              </div>
            </div>

            {/* Editorial Hairline List (Replaces identical 4-card grid per R-14) */}
            <div className="lg:col-span-7 divide-y divide-[#E8E0D5] border-y border-[#E8E0D5]">
              {(appConfig.trustItems && appConfig.trustItems.length > 0
                ? appConfig.trustItems.filter((i) => i.is_active !== false)
                : [
                    {
                      icon: 'shield',
                      title: 'Kurasi Moderasi Sebelum Tayang',
                      desc: 'Setiap properti yang diajukan pemilik ditinjau terlebih dahulu oleh tim admin melalui dashboard moderasi sebelum muncul di katalog publik.',
                    },
                    {
                      icon: 'bolt',
                      title: 'Rincian Tarif & Kebijakan Listrik Jelas',
                      desc: 'Informasi tarif kamar bulanan, tipe hunian (putra/putri/campur), serta fasilitas utama ditampilkan terbuka di setiap halaman detail kost.',
                    },
                    {
                      icon: 'whatsapp',
                      title: 'Komunikasi Langsung Tanpa Potongan Calo',
                      desc: 'Pencari kost dapat berdiskusi lewat ruang chat platform atau menghubungi WhatsApp pemilik sah secara langsung tanpa biaya perantara.',
                    },
                    {
                      icon: 'lock',
                      title: 'Autentikasi Terlindungi & Sinkronisasi Penuh',
                      desc: 'Sesi web menggunakan Cookie HttpOnly terenkripsi sementara akun, favorit, survei, dan percakapan tersinkron penuh dengan aplikasi Android.',
                    },
                  ]
              ).map((item, idx) => (
                <EditorialReveal key={item.title || idx} delayMs={idx * 60}>
                  <div className="py-6 sm:py-7 flex items-start gap-4 sm:gap-5">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FDF2F2] text-[#790F13]">
                      <FontAwesomeIcon icon={resolveFaIcon(item.icon, faShieldHalved)} />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-base sm:text-lg font-extrabold text-[#261B19]">
                        {item.title}
                      </h3>
                      <p className="text-sm text-[#5C4E4B] leading-relaxed">{item.desc}</p>
                    </div>
                  </div>
                </EditorialReveal>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Section 7: For Kost Owners */}
      <section id="pemilik" className="section bg-[#FCFAF5]">
        <div className="shell">
          <div className="owner-card-hero relative overflow-hidden">
            <HousingSilhouetteBackdrop tone="dark" />
            <div className="relative z-10">
              <h2 className="owner-title">
                Punya Kamar Kost Kosong? Promosikan Gratis di CariKostKita
              </h2>
              <p className="owner-desc">
                Jangkau mahasiswa UNRI, UIR, UIN Suska serta pekerja di Pekanbaru setiap hari langsung dari Web Dashboard Pemilik maupun aplikasi Android tanpa komisi perantara.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/register?intent=owner" className="btn-white">
                  Daftar Pemilik di Web
                </Link>
                <a
                  href={waOwnerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/50 bg-[#3A090B]/40 px-4 py-2.5 text-sm font-bold text-white hover:bg-white hover:text-[#790F13] transition"
                >
                  <FontAwesomeIcon icon={faWhatsapp} />
                  <span>Hubungi via WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="relative z-10 divide-y divide-white/15 border-y border-white/15">
              <div className="py-4 flex items-start gap-3">
                <FontAwesomeIcon icon={faCheck} className="mt-1 text-[#E8C589] shrink-0" />
                <div>
                  <strong className="block text-sm font-extrabold text-white">Bebas Komisi Perantara</strong>
                  <span className="text-sm text-[#F8E5E5]/90">Pembayaran sewa dikelola langsung antara pemilik dan penghuni kost.</span>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3">
                <FontAwesomeIcon icon={faCheck} className="mt-1 text-[#E8C589] shrink-0" />
                <div>
                  <strong className="block text-sm font-extrabold text-white">Kelola Kamar, Booking &amp; Chat di Web</strong>
                  <span className="text-sm text-[#F8E5E5]/90">Atur status kamar kosong, tinjau jadwal survei, dan balas pesan dari browser laptop.</span>
                </div>
              </div>

              <div className="py-4 flex items-start gap-3">
                <FontAwesomeIcon icon={faCheck} className="mt-1 text-[#E8C589] shrink-0" />
                <div>
                  <strong className="block text-sm font-extrabold text-white">Kelola Data Properti Lengkap</strong>
                  <span className="text-sm text-[#F8E5E5]/90">Unggah foto properti, atur titik peta akurat, dan perbarui ketersediaan kamar kapan saja.</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 8: Focused FAQ (Asymmetric 12-Col) */}
      <section id="faq" className="section section--white scroll-mt-[70px] border-t border-[#E8E0D5]">
        <div className="shell">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="lg:col-span-4 space-y-4">
              <h2 className="section-title text-[#261B19]">Pertanyaan yang Sering Diajukan</h2>
              <p className="text-sm text-[#5C4E4B] leading-relaxed">
                Informasi penggunaan portal pencari, pemasangan aplikasi Android APK, serta mekanisme komunikasi langsung ke pemilik kost.
              </p>
              <a
                href={waHelpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-extrabold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
              >
                <FontAwesomeIcon icon={faWhatsapp} />
                <span>Tanya Langsung Admin</span>
              </a>
            </div>

            <div className="lg:col-span-8 space-y-3">
              {[
                {
                  q: 'Apakah pencarian dan kontak pemilik di CariKostKita berbayar?',
                  a: 'Tidak. Pencari kost dapat menelusuri katalog, menggunakan filter peta interaktif, dan menghubungi pemilik kost lewat chat maupun WhatsApp secara gratis.',
                },
                {
                  q: 'Apakah akun portal web tersinkron dengan aplikasi Android CariKostKita?',
                  a: 'Ya. Portal web di carikostkita.my.id dan aplikasi Android memakai backend dan database yang sama sehingga daftar favorit, chat pemilik, pengajuan booking, dan status survei selalu sama.',
                },
                {
                  q: 'Bagaimana cara memasang aplikasi APK di HP Android?',
                  a: 'Klik tombol Download APK, buka berkas yang selesai diunduh, lalu izinkan pemasangan dari sumber browser Anda jika diminta oleh sistem Android.',
                },
                {
                  q: 'Bagaimana jika pemilik belum mengunggah foto kamar pada salah satu listing?',
                  a: 'Sistem menandai unit tersebut secara terbuka sebagai "Foto belum diunggah pemilik". Anda tetap dapat mengecek lokasi di peta dan meminta foto terbaru langsung kepada pemilik lewat Chat.',
                },
                {
                  q: 'Bagaimana pemilik kost mendaftarkan propertinya di CariKostKita?',
                  a: 'Pilih Daftar Pemilik di Web (atau daftar sebagai Pencari lalu ajukan verifikasi Pemilik Kost di halaman Profil). Setelah disetujui Admin, Dashboard Pemilik dapat langsung digunakan.',
                },
              ].map((faq, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={idx} className="faq-card">
                    <button
                      type="button"
                      className="faq-trigger min-h-[52px]"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                    >
                      <span>{faq.q}</span>
                      <FontAwesomeIcon icon={isOpen ? faChevronUp : faChevronDown} />
                    </button>
                    {isOpen && <div className="faq-answer">{faq.a}</div>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Section 9: Layered Parallax Download CTA */}
      <section className="download-section">
        <HousingSilhouetteBackdrop tone="dark" />
        <ParallaxLayer speed={0.14} maxOffsetPx={44} className="absolute inset-0 pointer-events-none">
          <MaroonCtaGeometricAccent />
        </ParallaxLayer>

        <div className="shell relative z-10">
          <div className="download-box">
            <div>
              <div className="flex items-center gap-3 mb-4">
                {(appConfig.appIconUrl || appConfig.logoUrl) && (
                  <div className="w-10 h-10 rounded-xl overflow-hidden bg-white p-1 border border-white/25 shrink-0">
                    <img
                      src={appConfig.appIconUrl || appConfig.logoUrl}
                      alt="Ikon Aplikasi CariKostKita"
                      className="w-full h-full object-contain rounded-lg"
                    />
                  </div>
                )}
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#2A0608] text-[#E8C589] text-xs font-extrabold uppercase tracking-wider border border-white/20">
                  <FontAwesomeIcon icon={faAndroid} />
                  <span>Rilis Resmi Android {appConfig.versionName || 'v1.0'}</span>
                </div>
              </div>

              <h2 className="download-headline">
                Mulai Temukan Kost Terbaik Anda di Pekanbaru Hari Ini
              </h2>

              <p className="download-text">
                Unduh aplikasi CariKostKita ({appConfig.apkSize || '8.3 MB'}) untuk akses peta kost cepat di Android, atau jelajahi langsung dari browser laptop Anda.
              </p>

              <div className="download-actions-group">
                <a
                  href={apk}
                  className="btn-white"
                  onClick={handleDownloadClick}
                  download
                >
                  <FontAwesomeIcon icon={faDownload} />
                  <span>Download APK ({appConfig.versionName || 'v1.0'})</span>
                </a>

                <button
                  type="button"
                  className="btn-hero-outline"
                  onClick={() => setShowModal(true)}
                >
                  Panduan Pasang APK
                </button>
              </div>

              <div className="download-spec-pill">
                <span>Ukuran: {appConfig.apkSize || '8.3 MB'}</span>
                <span aria-hidden="true">|</span>
                <span>OS: {appConfig.minAndroid || 'Android 8.0+'}</span>
                <span aria-hidden="true">|</span>
                <span>Rilis Resmi CariKostKita</span>
              </div>
            </div>

            <ParallaxLayer speed={-0.14} maxOffsetPx={36} className="download-phone-preview">
              <Image
                src="/mockup-app-beranda.webp"
                alt="Pratinjau Aplikasi CariKostKita Android"
                width={250}
                height={500}
                unoptimized
                style={{ width: '100%', height: 'auto' }}
              />
            </ParallaxLayer>
          </div>
        </div>
      </section>

      <PublicFooter
        onOpenApkGuide={() => setShowModal(true)}
        versionName={appConfig.versionName || 'v1.0'}
        address={appConfig.address || 'Pekanbaru, Riau, Indonesia'}
        githubUrl={appConfig.githubUrl || 'https://github.com/WalZetass-kar/CariKostKita'}
      />

      {/* Floating WhatsApp CTA */}
      <a
        href={waHelpUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="floating-wa-btn ckk-wa-attention min-h-[44px]"
        aria-label="Hubungi Admin CariKostKita melalui WhatsApp"
      >
        <FontAwesomeIcon icon={faWhatsapp} className="text-xl" />
        <span>Tanya Admin</span>
      </a>

      {/* Modal: Panduan Pasang APK */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div
            className="modal-box"
            role="dialog"
            aria-modal="true"
            aria-label="Panduan Pasang Aplikasi CariKostKita"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h3>Panduan Pasang Aplikasi APK Android</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => setShowModal(false)}
                aria-label="Tutup panduan"
              >
                <FontAwesomeIcon icon={faXmark} />
              </button>
            </div>

            <div className="modal-body">
              <p className="mb-4">
                Berkas APK CariKostKita <b>{appConfig.versionName || 'v1.0'}</b> ({appConfig.apkSize || '8.3 MB'}) tersedia langsung di halaman ini. Jika peramban menampilkan dialog konfirmasi standar untuk file APK di luar Play Store, ikuti langkah berikut:
              </p>

              <div className="install-guide-steps mb-6">
                <div className="install-guide-step-card">
                  <div className="install-guide-num">1</div>
                  <div>
                    <h4 className="font-bold text-[#261B19] mb-1">Pilih &quot;Tetap Unduh&quot;</h4>
                    <p className="text-xs text-[#5C4E4B]">
                      Peringatan ini adalah prosedur standar Chrome untuk file instalasi APK di luar Google Play Store.
                    </p>
                  </div>
                </div>

                <div className="install-guide-step-card">
                  <div className="install-guide-num">2</div>
                  <div>
                    <h4 className="font-bold text-[#261B19] mb-1">Izinkan Pemasangan</h4>
                    <p className="text-xs text-[#5C4E4B]">
                      Buka notifikasi unduhan, lalu aktifkan opsi izin pemasangan dari sumber peramban Anda.
                    </p>
                  </div>
                </div>

                <div className="install-guide-step-card">
                  <div className="install-guide-num">3</div>
                  <div>
                    <h4 className="font-bold text-[#261B19] mb-1">Buka Aplikasi &amp; Mulai Cari</h4>
                    <p className="text-xs text-[#5C4E4B]">
                      Selesai. Aplikasi langsung terhubung ke katalog kost yang sama dengan platform web.
                    </p>
                  </div>
                </div>
              </div>

              <div className="p-3 bg-[#FDF2F2] border border-[#F0CECE] rounded-lg text-xs text-[#790F13] mb-6 flex items-start gap-2">
                <FontAwesomeIcon icon={faShieldHalved} className="mt-0.5" />
                <span>
                  {appConfig.securityModalNote ||
                    'Berkas APK CariKostKita dirilis resmi dari repositori proyek.'}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => setShowModal(false)}
                >
                  Tutup
                </button>
                <a
                  href={apk}
                  download
                  className="btn-primary text-xs"
                  onClick={() => setShowModal(false)}
                >
                  <FontAwesomeIcon icon={faDownload} />
                  <span>Unduh APK ({appConfig.versionName || 'v1.0'})</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
