'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Home,
  Search,
  Heart,
  MessageSquare,
  Bell,
  User,
  Settings,
  Building2,
  PlusCircle,
  BedDouble,
  CalendarCheck,
  BarChart3,
  ShieldCheck,
  Users,
  ClipboardCheck,
  Star,
  Megaphone,
  Image as ImageIcon,
  Flag,
  ServerCog,
  LogOut,
  Menu,
  X,
  ExternalLink,
  Compass,
  ArrowLeftRight,
  ChevronDown,
  Receipt,
  Sparkles,
  Ticket,
  Wallet,
  FileText,
  Calculator,
  BookOpen,
} from 'lucide-react';
import type { SessionUser } from '@/lib/types';
import { isAdminRole, isOwnerRole, normalizeMediaUrl } from '@/lib/slug';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { HousingSilhouetteBackdrop } from '@/components/layout/HousingSilhouetteBackdrop';
import { ConfirmModal } from '@/components/ui/Modal';

interface NavSubEntry {
  href: string;
  label: string;
  tabKey: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavEntry {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  children?: NavSubEntry[];
}

interface NavGroup {
  title: string;
  items: NavEntry[];
}

const PortalDrawerContext = createContext<{
  openSidebar: () => void;
  toggleSidebar: () => void;
  desktopSidebarOpen: boolean;
  unreadNotif: number;
  unreadChats: number;
}>({
  openSidebar: () => {},
  toggleSidebar: () => {},
  desktopSidebarOpen: true,
  unreadNotif: 0,
  unreadChats: 0,
});

export function usePortalDrawer() {
  return useContext(PortalDrawerContext);
}

export function PortalShell({
  roleMode,
  initialUser,
  children,
}: {
  roleMode: 'user' | 'owner' | 'admin';
  initialUser: SessionUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user: ctxUser, setUser, logout } = useAuth();
  const { toast } = useToast();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [unreadChats, setUnreadChats] = useState(0);
  const [unreadNotif, setUnreadNotif] = useState(0);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>(() => ({
    '/app/profil': Boolean(pathname?.startsWith('/app/profil')),
    '/pemilik/pemesanan': Boolean(pathname?.startsWith('/pemilik/pemesanan')),
  }));
  const [activeSubTab, setActiveSubTab] = useState<string>('');

  useEffect(() => {
    const syncFromLocation = () => {
      if (typeof window === 'undefined') return;
      const sp = new URLSearchParams(window.location.search);
      const tabParam = sp.get('tab');
      const upgParam = sp.get('upgrade');
      if (pathname?.startsWith('/app/profil')) {
        setOpenDropdowns((prev) => ({ ...prev, '/app/profil': true }));
        if (upgParam === 'owner' || tabParam === 'owner') setActiveSubTab('owner');
        else if (tabParam === 'stay') setActiveSubTab('stay');
        else setActiveSubTab('profile');
      } else if (pathname?.startsWith('/pemilik/pemesanan')) {
        setOpenDropdowns((prev) => ({ ...prev, '/pemilik/pemesanan': true }));
        if (tabParam === 'invoices') setActiveSubTab('invoices');
        else if (tabParam === 'surveys') setActiveSubTab('surveys');
        else if (tabParam === 'contracts') setActiveSubTab('contracts');
        else setActiveSubTab('bookings');
      }
    };
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [pathname]);

  const user = ctxUser || initialUser;
  const avatarSrc = !avatarFailed ? normalizeMediaUrl(user?.avatar_url) : null;

  useEffect(() => {
    setAvatarFailed(false);
  }, [user?.avatar_url]);
  const isWorkspaceRoute = Boolean(
    pathname?.startsWith('/app/chat') ||
      pathname?.startsWith('/app/asisten') ||
      pathname?.startsWith('/pemilik/pesan') ||
      pathname?.startsWith('/admin/chat')
  );

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!sidebarOpen && !isWorkspaceRoute) return;
    const html = document.documentElement;
    const body = document.body;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;
    const prevHtmlOverscroll = html.style.overscrollBehavior;
    const prevBodyOverscroll = body.style.overscrollBehavior;

    html.style.overflow = 'hidden';
    body.style.overflow = 'hidden';
    if (isWorkspaceRoute) {
      html.style.overscrollBehavior = 'none';
      body.style.overscrollBehavior = 'none';
    }

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
      html.style.overscrollBehavior = prevHtmlOverscroll;
      body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [sidebarOpen, isWorkspaceRoute]);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSidebarOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const drawerValue = useMemo(
    () => ({
      openSidebar: () => setSidebarOpen(true),
      toggleSidebar: () => {
        if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
          setDesktopSidebarOpen((prev) => !prev);
        } else {
          setSidebarOpen((prev) => !prev);
        }
      },
      desktopSidebarOpen,
      unreadNotif,
      unreadChats,
    }),
    [desktopSidebarOpen, unreadNotif, unreadChats]
  );

  useEffect(() => {
    if (!ctxUser && initialUser) {
      setUser(initialUser);
    }
  }, [ctxUser, initialUser, setUser]);

  useEffect(() => {
    let active = true;
    async function pollBadges() {
      try {
        const [chatRes, notifRes] = await Promise.all([
          fetch('/api/bff/api/v1/me/unread-messages', { credentials: 'same-origin', cache: 'no-store' }),
          fetch('/api/bff/api/v1/notifications/unread-count', { credentials: 'same-origin', cache: 'no-store' }),
        ]);
        if (!active) return;
        if (chatRes.ok) {
          const cJson = await chatRes.json();
          setUnreadChats(Number(cJson?.data?.unread_count || 0));
        }
        if (notifRes.ok) {
          const nJson = await notifRes.json();
          setUnreadNotif(Number(nJson?.unread_count || 0));
        }
      } catch {
        // Ignore transient badge error
      }
    }
    void pollBadges();
    const timer = setInterval(pollBadges, 30000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const userMenuGroups: NavGroup[] = [
    {
      title: 'Eksplorasi',
      items: [
        { href: '/app', label: 'Beranda', icon: Home },
        { href: '/app/cari', label: 'Cari Kost', icon: Search },
        { href: '/app/rekomendasi', label: 'Rekomendasi Cerdas', icon: Compass },
        { href: '/app/asisten', label: 'Asisten AI', icon: Sparkles },
        { href: '/app/kalkulator', label: 'Kalkulator Biaya Hidup', icon: Calculator },
        { href: '/app/favorit', label: 'Favorit', icon: Heart },
        { href: '/app/waitlist', label: 'Waitlist Kamar', icon: Bell },
        { href: '/app/roommate', label: 'Cari Teman Sekamar', icon: Users },
        { href: '/app/cerita', label: 'Cerita Anak Kost', icon: BookOpen },
      ],
    },
    {
      title: 'Aktivitas & Akun',
      items: [
        { href: '/app/chat', label: 'Chat', icon: MessageSquare, badge: unreadChats },
        { href: '/app/kontrak', label: 'Kontrak Saya', icon: FileText },
        {
          href: '/app/profil',
          label: 'Profil & Kost Saya',
          icon: User,
          children: [
            { href: '/app/profil?tab=profile', label: 'Profil Saya', tabKey: 'profile', icon: User },
            { href: '/app/profil?tab=stay', label: 'Kost Saya & Transaksi', tabKey: 'stay', icon: Receipt },
            { href: '/app/profil?upgrade=owner', label: 'Daftar Pemilik Kost', tabKey: 'owner', icon: Building2 },
          ],
        },
        { href: '/app/pengaturan', label: 'Pengaturan', icon: Settings },
      ],
    },
  ];

  const ownerMenuGroups: NavGroup[] = [
    {
      title: 'Ringkasan',
      items: [
        { href: '/pemilik', label: 'Ringkasan', icon: Home },
        { href: '/pemilik/statistik', label: 'Statistik', icon: BarChart3 },
        { href: '/pemilik/pembukuan', label: 'Pembukuan', icon: Wallet },
      ],
    },
    {
      title: 'Kelola Kost',
      items: [
        { href: '/pemilik/properti', label: 'Properti Saya', icon: Building2 },
        { href: '/pemilik/properti/tambah', label: 'Tambah Properti', icon: PlusCircle },
        { href: '/pemilik/kamar', label: 'Kelola Kamar', icon: BedDouble },
        { href: '/pemilik/promo', label: 'Promo & Voucher', icon: Ticket },
      ],
    },
    {
      title: 'Operasional & Akun',
      items: [
        {
          href: '/pemilik/pemesanan',
          label: 'Pemesanan & Survei',
          icon: CalendarCheck,
          children: [
            { href: '/pemilik/pemesanan?tab=bookings', label: 'Booking Masuk', tabKey: 'bookings', icon: CalendarCheck },
            { href: '/pemilik/pemesanan?tab=invoices', label: 'Verifikasi Tagihan', tabKey: 'invoices', icon: Receipt },
            { href: '/pemilik/pemesanan?tab=surveys', label: 'Permintaan Survei', tabKey: 'surveys', icon: Compass },
            { href: '/pemilik/pemesanan?tab=contracts', label: 'Kontrak & Jatuh Tempo', tabKey: 'contracts', icon: FileText },
          ],
        },
        { href: '/pemilik/pesan', label: 'Pesan Masuk', icon: MessageSquare, badge: unreadChats },
        { href: '/pemilik/profil', label: 'Profil Pemilik', icon: User },
        { href: '/pemilik/pengaturan', label: 'Pengaturan', icon: Settings },
      ],
    },
  ];

  const adminMenuGroups: NavGroup[] = [
    {
      title: 'Utama',
      items: [
        { href: '/admin', label: 'Overview', icon: Home },
        { href: '/admin/verifikasi', label: 'Antrean Verifikasi', icon: ClipboardCheck },
      ],
    },
    {
      title: 'Data & Moderasi',
      items: [
        { href: '/admin/properti', label: 'Semua Properti', icon: Building2 },
        { href: '/admin/pemilik', label: 'Pemilik Kost', icon: ShieldCheck },
        { href: '/admin/pengguna', label: 'Pengguna', icon: Users },
        { href: '/admin/pemesanan', label: 'Pemesanan & Tagihan', icon: CalendarCheck },
        { href: '/admin/ulasan', label: 'Moderasi Ulasan', icon: Star },
        { href: '/admin/chat', label: 'Pengawasan Chat', icon: MessageSquare },
      ],
    },
    {
      title: 'Konten & Sistem',
      items: [
        { href: '/admin/iklan', label: 'Manajemen Iklan', icon: Megaphone },
        { href: '/admin/banner', label: 'Banner & Konten', icon: ImageIcon },
        { href: '/admin/laporan', label: 'Laporan & Analitik', icon: Flag },
        { href: '/admin/pengaturan', label: 'Pengaturan Platform', icon: Settings },
        { href: '/admin/system', label: 'Sistem & Audit Log', icon: ServerCog },
      ],
    },
  ];

  const activeGroups =
    roleMode === 'admin' ? adminMenuGroups : roleMode === 'owner' ? ownerMenuGroups : userMenuGroups;
  const modeLabel =
    roleMode === 'admin'
      ? 'Panel Admin'
      : roleMode === 'owner'
        ? 'Dashboard Pemilik'
        : 'Portal Pencari';

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      toast({ title: 'Sesi diakhiri', kind: 'info' });
      setConfirmLogoutOpen(false);
      router.push('/login');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const renderSidebarContent = (collapsed = false) => {
    const isAdminMenu = roleMode === 'admin';
    const ownerUpgradeNeeded = !isOwnerRole(user.role);
    const roleOptions: Array<{
      key: 'user' | 'owner' | 'admin';
      label: string;
      href: string;
      icon: React.ComponentType<{ className?: string }>;
      title: string;
      dot?: boolean;
    }> = [
      {
        key: 'user',
        label: 'Pencari',
        href: '/app',
        icon: Compass,
        title: 'Mode Pencari Kost',
      },
      {
        key: 'owner',
        label: 'Pemilik',
        href: ownerUpgradeNeeded ? '/app/profil?upgrade=owner' : '/pemilik',
        icon: Building2,
        title: ownerUpgradeNeeded ? 'Daftar / Upgrade Jadi Pemilik Kost' : 'Dashboard Pemilik Kost',
        dot: ownerUpgradeNeeded,
      },
      ...(isAdminRole(user.role)
        ? [
            {
              key: 'admin' as const,
              label: 'Admin',
              href: '/admin',
              icon: ShieldCheck,
              title: 'Panel Admin',
            },
          ]
        : []),
    ];
    const activeRoleIndex = Math.max(
      0,
      roleOptions.findIndex((opt) => opt.key === roleMode)
    );
    const nextRoleOption = roleOptions[(activeRoleIndex + 1) % roleOptions.length] || roleOptions[0];

    return (
      <div
        className="relative flex h-full min-h-0 flex-col overflow-hidden text-white"
        style={{
          background: 'linear-gradient(168deg, #7B1116 0%, #4E0A0D 52%, #290406 100%)',
        }}
      >
        <HousingSilhouetteBackdrop tone="dark" compact className="opacity-95" />
        <div
          className={`relative z-10 shrink-0 border-b border-white/15 bg-black/10 ${
            collapsed ? 'flex h-16 items-center justify-center px-2' : 'px-4 py-3'
          }`}
        >
          {collapsed ? (
            <button
              type="button"
              onClick={() => setDesktopSidebarOpen(true)}
              aria-label="Perluas sidebar navigasi"
              title="Perluas menu sidebar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:border-[#E8C589] hover:bg-white/20 transition"
            >
              <Menu className="h-4 w-4" />
            </button>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <Link href="/" className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/icon.png"
                    alt="CariKostKita"
                    className="h-9 w-9 shrink-0 rounded-xl object-cover border border-white/25 bg-white"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-extrabold text-white leading-tight truncate">CariKostKita</p>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#E8C589] truncate">
                      {modeLabel}
                    </p>
                  </div>
                </Link>
                <button
                  type="button"
                  onClick={() => setDesktopSidebarOpen(false)}
                  aria-label="Ciutkan sidebar ke mode ikon"
                  title="Tutup / ciutkan sidebar"
                  className="hidden lg:inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:border-[#E8C589] hover:bg-white/20 transition"
                >
                  <Menu className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarOpen(false)}
                  aria-label="Tutup navigasi"
                  className="lg:hidden rounded-lg p-1.5 text-white/85 hover:bg-white/15 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Opsi C: Tactile Switch Pencari <-> Pemilik + Admin Chip */}
              <div className="mt-3 flex items-center gap-1.5">
                <div className="relative flex-1 min-w-0 rounded-full border border-white/15 bg-black/35 p-1 backdrop-blur-sm shadow-inner">
                  <div className="relative grid grid-cols-2 items-center">
                    {roleMode !== 'admin' && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-full bg-gradient-to-b from-[#FFFFFF] to-[#FDF2DC] shadow-[0_2px_10px_rgba(0,0,0,0.35)] ring-1 ring-[#E8C589]/75 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{
                          transform: roleMode === 'owner' ? 'translateX(100%)' : 'translateX(0%)',
                        }}
                      />
                    )}
                    <Link
                      href="/app"
                      title="Mode Pencari Kost"
                      onClick={() => setSidebarOpen(false)}
                      className={`relative z-10 flex items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-extrabold transition-colors duration-200 ${
                        roleMode === 'user' ? 'text-[#790F13]' : 'text-[#F8E5E5]/85 hover:text-white'
                      }`}
                    >
                      <Compass
                        className={`h-3.5 w-3.5 shrink-0 ${
                          roleMode === 'user' ? 'text-[#790F13]' : 'text-[#E8C589]/90'
                        }`}
                      />
                      <span className="truncate">Pencari</span>
                    </Link>
                    <Link
                      href={ownerUpgradeNeeded ? '/app/profil?upgrade=owner' : '/pemilik'}
                      title={ownerUpgradeNeeded ? 'Daftar / Upgrade Jadi Pemilik Kost' : 'Dashboard Pemilik Kost'}
                      onClick={() => setSidebarOpen(false)}
                      className={`relative z-10 flex items-center justify-center gap-1 rounded-full px-2 py-1.5 text-[11px] font-extrabold transition-colors duration-200 ${
                        roleMode === 'owner' ? 'text-[#790F13]' : 'text-[#F8E5E5]/85 hover:text-white'
                      }`}
                    >
                      <Building2
                        className={`h-3.5 w-3.5 shrink-0 ${
                          roleMode === 'owner' ? 'text-[#790F13]' : 'text-[#E8C589]/90'
                        }`}
                      />
                      <span className="truncate">Pemilik</span>
                      {ownerUpgradeNeeded && roleMode !== 'owner' && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 rounded-full bg-[#E8C589] shrink-0"
                        />
                      )}
                    </Link>
                  </div>
                </div>
                {isAdminRole(user.role) && (
                  <Link
                    href="/admin"
                    title="Panel Admin"
                    aria-label="Panel Admin"
                    onClick={() => setSidebarOpen(false)}
                    className={`inline-flex h-8 shrink-0 items-center gap-1 rounded-full border px-2.5 text-[10.5px] font-extrabold transition ${
                      roleMode === 'admin'
                        ? 'border-[#E8C589] bg-gradient-to-b from-[#E8C589] to-[#D4AD6A] text-[#261B19] shadow-sm'
                        : 'border-white/20 bg-white/10 text-[#F8E5E5] hover:border-[#E8C589]/70 hover:bg-white/20'
                    }`}
                  >
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Admin</span>
                  </Link>
                )}
              </div>
            </>
          )}
        </div>

        <nav
          className={`relative z-10 flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
            collapsed
              ? 'px-2 flex flex-col items-center gap-1.5 py-3'
              : `px-3 ${isAdminMenu ? 'py-2 space-y-2.5' : 'py-2.5 space-y-3'}`
          }`}
        >
          {collapsed && nextRoleOption && (
            <Link
              href={nextRoleOption.href}
              title={`Beralih ke ${nextRoleOption.label}`}
              aria-label={`Beralih ke ${nextRoleOption.label}`}
              className="relative mb-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#E8C589]/45 bg-[#E8C589]/15 text-[#E8C589] hover:bg-[#E8C589] hover:text-[#261B19] transition"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </Link>
          )}
          {activeGroups.map((group, groupIdx) =>
            collapsed ? (
              <React.Fragment key={group.title}>
                {groupIdx > 0 && <div className="my-1 w-6 border-t border-white/15 shrink-0" />}
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isExactRoot = item.href === '/app' || item.href === '/pemilik' || item.href === '/admin';
                  const isActive = isExactRoot
                    ? pathname === item.href
                    : pathname === item.href || pathname?.startsWith(`${item.href}/`);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      title={item.label}
                      aria-label={item.label}
                      className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition ${
                        isActive
                          ? 'bg-white text-[#790F13] shadow-sm'
                          : 'text-[#F8E5E5]/90 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold tabular-nums ${
                            isActive ? 'bg-[#790F13] text-white border border-white' : 'bg-[#E8C589] text-[#261B19]'
                          }`}
                        >
                          {item.badge > 99 ? '99+' : item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </React.Fragment>
            ) : (
              <div key={group.title} className="space-y-0.5">
                <p
                  className={`px-3 text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#E8C589]/75 ${
                    groupIdx === 0 ? 'pb-1' : 'pt-1 pb-1'
                  }`}
                >
                  {group.title}
                </p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isExactRoot = item.href === '/app' || item.href === '/pemilik' || item.href === '/admin';
                  const isActive = isExactRoot
                    ? pathname === item.href
                    : pathname === item.href || pathname?.startsWith(`${item.href}/`);

                  if (item.children && item.children.length > 0) {
                    const isDropdownOpen = Boolean(openDropdowns[item.href]);
                    return (
                      <div key={item.href} className="space-y-1">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenDropdowns((prev) => ({ ...prev, [item.href]: !prev[item.href] }))
                          }
                          aria-expanded={isDropdownOpen}
                          className={`flex w-full items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13.5px] leading-5 font-semibold transition ${
                            isActive
                              ? 'bg-white/18 text-white font-bold'
                              : 'text-[#F8E5E5]/90 hover:bg-white/12 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{item.label}</span>
                          </span>
                          <ChevronDown
                            className={`h-3.5 w-3.5 shrink-0 text-[#E8C589] transition-transform duration-200 ${
                              isDropdownOpen ? 'rotate-180' : ''
                            }`}
                          />
                        </button>

                        {isDropdownOpen && (
                          <div className="ml-4 pl-2.5 border-l border-white/20 space-y-0.5">
                            {item.children.map((sub) => {
                              const SubIcon = sub.icon;
                              const subActive = Boolean(isActive && activeSubTab === sub.tabKey);
                              return (
                                <Link
                                  key={sub.href}
                                  href={sub.href}
                                  onClick={() => {
                                    setActiveSubTab(sub.tabKey);
                                    setSidebarOpen(false);
                                  }}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[12.5px] leading-4 font-semibold transition ${
                                    subActive
                                      ? 'bg-white text-[#790F13] shadow-sm font-bold'
                                      : 'text-[#F8E5E5]/85 hover:bg-white/12 hover:text-white'
                                  }`}
                                >
                                  <SubIcon className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{sub.label}</span>
                                </Link>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  }

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className={`flex items-center justify-between gap-2.5 px-3 font-semibold transition ${
                        isAdminMenu ? 'py-1.5 rounded-lg text-[12.5px] leading-4' : 'py-2 rounded-xl text-[13.5px] leading-5'
                      } ${
                        isActive
                          ? 'bg-white text-[#790F13] shadow-sm font-bold'
                          : 'text-[#F8E5E5]/90 hover:bg-white/12 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </span>
                      {typeof item.badge === 'number' && item.badge > 0 && (
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums shrink-0 ${
                            isActive ? 'bg-[#790F13] text-white' : 'bg-[#E8C589] text-[#261B19]'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )
          )}
        </nav>

        <div className={`relative z-10 shrink-0 border-t border-white/15 bg-black/25 backdrop-blur-[2px] ${collapsed ? 'px-2 py-3 flex flex-col items-center gap-2' : 'px-3.5 py-3 space-y-2'}`}>
          {collapsed ? (
            <>
              {avatarSrc ? (
                <img
                  src={avatarSrc}
                  alt={user.nama || 'Profil'}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  title={`${user.nama} (${user.role || 'user'})`}
                  className="h-9 w-9 rounded-xl object-cover border border-[#E8C589]/70 bg-white shadow-sm"
                />
              ) : (
                <div
                  title={`${user.nama} (${user.role || 'user'})`}
                  className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8C589] text-xs font-extrabold text-[#261B19]"
                >
                  {(user.nama || user.email || 'U').slice(0, 1).toUpperCase()}
                </div>
              )}
              <Link
                href="/"
                title="Situs Publik"
                aria-label="Situs Publik"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white/20 transition"
              >
                <ExternalLink className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => setConfirmLogoutOpen(true)}
                title="Keluar"
                aria-label="Keluar"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-red-300/30 bg-red-500/20 text-red-100 hover:bg-red-500/35 transition"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5 rounded-xl border border-white/15 bg-white/10 px-2.5 py-1.5">
                {avatarSrc ? (
                  <img
                    src={avatarSrc}
                    alt={user.nama || 'Profil'}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="h-8 w-8 shrink-0 rounded-xl object-cover border border-[#E8C589]/70 bg-white shadow-sm"
                  />
                ) : (
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#E8C589] text-xs font-extrabold text-[#261B19]">
                    {(user.nama || user.email || 'U').slice(0, 1).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-extrabold text-white truncate leading-tight">{user.nama}</p>
                  <p className="text-[10px] text-[#E8C589]/90 truncate">{user.role || 'user'}</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/"
                  className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 text-xs font-bold text-white hover:bg-white/20 whitespace-nowrap transition"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Situs Publik
                </Link>
                <button
                  type="button"
                  onClick={() => setConfirmLogoutOpen(true)}
                  title="Keluar"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-300/30 bg-red-500/20 text-xs font-bold text-red-100 hover:bg-red-500/35 transition"
                  aria-label="Keluar"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <PortalDrawerContext.Provider value={drawerValue}>
      <div
        className={
          isWorkspaceRoute
            ? 'h-dvh overflow-hidden bg-[#FCFAF5] text-[#261B19] flex print:h-auto print:overflow-visible print:block print:bg-white'
            : 'min-h-screen lg:h-dvh lg:overflow-hidden bg-[#FCFAF5] text-[#261B19] flex print:h-auto print:min-h-0 print:overflow-visible print:block print:bg-white'
        }
      >
        {/* Collapsible Desktop Sidebar (persists as icon rail when collapsed) */}
        <aside
          className={`hidden lg:flex lg:flex-col shrink-0 border-r border-[#4B0B0E] bg-[#290406] h-dvh overflow-hidden select-none transition-[width] duration-200 print:hidden ${
            desktopSidebarOpen ? 'w-64' : 'w-[72px]'
          }`}
        >
          {renderSidebarContent(!desktopSidebarOpen)}
        </aside>

        {/* Mobile Sidebar Overlay */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-[75] lg:hidden flex print:hidden">
            <div
              className="fixed inset-0 bg-black/55 backdrop-blur-[1px] touch-none"
              onClick={() => setSidebarOpen(false)}
            />
            <aside className="relative z-10 w-[272px] max-w-[84vw] bg-[#290406] h-dvh border-r border-[#4B0B0E] overflow-hidden flex flex-col overscroll-contain">
              {renderSidebarContent(false)}
            </aside>
          </div>
        )}

        {/* Main Content */}
        <div
          className={
            isWorkspaceRoute
              ? 'flex-1 min-w-0 flex flex-col h-dvh overflow-hidden print:h-auto print:overflow-visible print:block'
              : 'flex-1 min-w-0 flex flex-col min-h-screen lg:h-dvh lg:overflow-y-auto lg:overscroll-y-contain print:h-auto print:min-h-0 print:overflow-visible print:block'
          }
        >
          {!isWorkspaceRoute && (
            <header className="sticky top-0 z-40 flex h-14 sm:h-16 shrink-0 items-center justify-between lg:justify-end border-b border-[#E8E0D5] bg-[#FCFAF5]/95 px-4 sm:px-6 backdrop-blur-md print:hidden">
              <button
                type="button"
                onClick={() => setSidebarOpen((v) => !v)}
                aria-label="Buka atau tutup sidebar navigasi"
                title="Buka menu navigasi"
                className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition"
              >
                <Menu className="h-4 w-4" />
              </button>
              {roleMode !== 'admin' && (
                <div className="flex items-center gap-2">
                  {roleMode === 'user' && (
                    <Link
                      href="/app/asisten"
                      className={`inline-flex lg:hidden h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-bold transition ${
                        pathname?.startsWith('/app/asisten')
                          ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                          : 'border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#790F13]" />
                      <span>Asisten AI</span>
                    </Link>
                  )}
                  <Link
                    href={roleMode === 'user' ? '/app/notifikasi' : '/pemilik/pesan'}
                    className={`relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition ${
                      pathname?.startsWith('/app/notifikasi')
                        ? 'border-[#790F13] bg-[#FDF2F2] text-[#790F13]'
                        : 'border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13] hover:text-[#790F13]'
                    }`}
                    aria-label="Notifikasi"
                    title="Notifikasi"
                  >
                    <Bell className="h-4 w-4" />
                    {(roleMode === 'user' ? unreadNotif : unreadNotif + unreadChats) > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#790F13] px-1 text-[10px] font-bold text-white tabular-nums">
                        {(roleMode === 'user' ? unreadNotif : unreadNotif + unreadChats) > 99
                          ? '99+'
                          : roleMode === 'user'
                            ? unreadNotif
                            : unreadNotif + unreadChats}
                      </span>
                    )}
                  </Link>
                </div>
              )}
            </header>
          )}

          <main
            className={
              isWorkspaceRoute
                ? 'flex-1 min-h-0 flex flex-col overflow-hidden p-0 w-full print:overflow-visible'
                : `flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto print:p-0 print:max-w-none ${
                    roleMode === 'user' ? 'pb-24 lg:pb-8' : ''
                  }`
            }
          >
            {children}
          </main>

          {/* Mobile Bottom Nav: Floating Expanding Pill (matches Android AppBottomNavView) */}
          {roleMode === 'user' && (
            <div
              className={
                isWorkspaceRoute
                  ? 'shrink-0 z-40 px-3 py-2 border-t border-[#E8E0D5] bg-[#FCFAF5] lg:hidden print:hidden'
                  : 'pointer-events-none fixed bottom-3 inset-x-0 z-40 px-3 lg:hidden print:hidden'
              }
            >
              <nav
                aria-label="Navigasi Pencari Mobile"
                className="pointer-events-auto mx-auto max-w-md flex items-center justify-between gap-1 rounded-full border border-[#E8E0D5] bg-white/95 p-1.5 shadow-[0_12px_32px_rgba(41,4,6,0.16)]"
              >
                {[
                  { href: '/app', label: 'Beranda', icon: Home, badge: 0 },
                  { href: '/app/cari', label: 'Cari', icon: Search, badge: 0 },
                  { href: '/app/favorit', label: 'Favorit', icon: Heart, badge: 0 },
                  { href: '/app/chat', label: 'Chat', icon: MessageSquare, badge: unreadChats },
                  { href: '/app/profil', label: 'Profil', icon: User, badge: 0 },
                ].map((item) => {
                  const Icon = item.icon;
                  const active =
                    item.href === '/app' ? pathname === '/app' : pathname?.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-label={item.label}
                      aria-current={active ? 'page' : undefined}
                      className={`relative flex min-h-[44px] items-center justify-center gap-1.5 rounded-full transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        active
                          ? 'flex-[1.5] bg-gradient-to-r from-[#A5141C] to-[#790F13] px-3.5 text-white shadow-[0_4px_14px_rgba(121,15,19,0.28)]'
                          : 'flex-1 px-2 text-[#6A5D5A] hover:bg-[#FDF2F2] hover:text-[#790F13]'
                      }`}
                    >
                      <span className="relative inline-flex items-center justify-center">
                        <Icon className="h-[18px] w-[18px] shrink-0" />
                        {item.badge > 0 && (
                          <span
                            className={`absolute -right-2.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-extrabold tabular-nums ${
                              active
                                ? 'bg-[#E8C589] text-[#261B19]'
                                : 'bg-[#790F13] text-white border border-white'
                            }`}
                          >
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </span>
                      {active && (
                        <span className="text-xs font-extrabold tracking-tight whitespace-nowrap">
                          {item.label}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={confirmLogoutOpen}
        onClose={() => !loggingOut && setConfirmLogoutOpen(false)}
        onConfirm={() => void handleLogout()}
        title="Keluar dari Akun?"
        message="Anda akan keluar dari sesi CariKostKita saat ini dan perlu masuk kembali untuk mengakses akun Anda."
        confirmLabel="Ya, Keluar"
        destructive
        loading={loggingOut}
      />
    </PortalDrawerContext.Provider>
  );
}
