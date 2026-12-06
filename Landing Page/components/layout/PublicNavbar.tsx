'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Menu,
  X,
  PlusCircle,
  User,
  LogOut,
  LayoutDashboard,
  Heart,
  MessageSquare,
  Building2,
  ShieldCheck,
  Download,
} from 'lucide-react';
import { useAuth, useToast } from '@/components/providers/AppProviders';
import { isAdminRole, isOwnerRole } from '@/lib/slug';
import { ConfirmModal } from '@/components/ui/Modal';

const NAV_LINKS = [
  { href: '/', label: 'Beranda' },
  { href: '/cari', label: 'Cari Kost' },
  { href: '/cara-kerja', label: 'Cara Kerja' },
  { href: '/tentang', label: 'Tentang Kami' },
  { href: '/kontak', label: 'Kontak' },
];

export function PublicNavbar({
  variant = 'sticky',
  onOpenApkGuide,
  apkHref = '/releases/CariKostKita-v1.0-release.apk',
  brandName = 'CariKostKita',
  logoUrl = '/icon.png',
}: {
  variant?: 'sticky' | 'floating';
  onOpenApkGuide?: () => void;
  apkHref?: string;
  brandName?: string;
  logoUrl?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { toast } = useToast();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (variant !== 'floating') return;
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [variant]);

  useEffect(() => {
    if (!menuOpen) return;
    const onMouseDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onMouseDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setConfirmLogoutOpen(false);
      setMenuOpen(false);
      setMobileOpen(false);
      toast({ title: 'Berhasil keluar dari akun', kind: 'info' });
      router.push('/');
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  };

  const pasangKostHref = user
    ? isOwnerRole(user.role)
      ? '/pemilik/properti/tambah'
      : '/app/profil?upgrade=owner'
    : '/register?intent=owner';

  const headerClass =
    variant === 'floating'
      ? `sticky top-0 lg:fixed lg:inset-x-0 lg:top-3 z-50 transition-all`
      : `sticky top-0 z-50 border-b border-[#E8E0D5]/85 transition-all`;

  const innerWrapClass =
    variant === 'floating'
      ? `relative overflow-hidden mx-auto flex h-[70px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 transition-all duration-300 ${
          scrolled
            ? 'lg:rounded-2xl lg:border lg:border-white/80'
            : 'border-b border-white/60 lg:rounded-2xl lg:border lg:border-white/75'
        }`
      : 'relative overflow-hidden mx-auto flex h-[70px] max-w-7xl items-center justify-between gap-4 px-4 sm:px-6';

  const glassStyle: React.CSSProperties =
    variant === 'floating'
      ? scrolled
        ? {
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.84) 0%, rgba(252,250,245,0.74) 55%, rgba(255,255,255,0.80) 100%)',
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,0.96), inset 0 -1px 0 rgba(121,15,19,0.08), 0 14px 34px rgba(41,4,6,0.16)',
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
          }
        : {
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.78) 0%, rgba(252,250,245,0.64) 52%, rgba(255,255,255,0.74) 100%)',
            boxShadow:
              'inset 0 1px 0 rgba(255,255,255,0.94), inset 0 -1px 0 rgba(121,15,19,0.08), 0 10px 28px rgba(41,4,6,0.14)',
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
          }
      : {
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.86) 0%, rgba(252,250,245,0.78) 60%, rgba(255,255,255,0.84) 100%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.92), 0 4px 16px rgba(41,4,6,0.06)',
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
        };

  return (
    <>
    <header className={headerClass} style={variant === 'sticky' ? glassStyle : undefined}>
      <div className={innerWrapClass} style={variant === 'floating' ? glassStyle : undefined}>
        {/* Specular optical glass sheen (no blur) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'linear-gradient(112deg, rgba(255,255,255,0.48) 0%, rgba(255,255,255,0.08) 38%, rgba(255,255,255,0) 58%, rgba(255,255,255,0.22) 100%)',
          }}
        />
        {/* Brand */}
        <Link href="/" className="flex min-h-[44px] items-center gap-2.5 shrink-0">
          <img
            src={logoUrl || '/icon.png'}
            alt={brandName}
            className="h-9 w-9 rounded-xl object-cover border border-[#E8E0D5]"
          />
          <span className="text-lg font-extrabold tracking-tight text-[#790F13]">
            {brandName}
          </span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden lg:flex items-center gap-1" aria-label="Navigasi Utama">
          {NAV_LINKS.map((item) => {
            const active = item.href === '/' ? pathname === '/' : pathname?.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`inline-flex min-h-[44px] items-center rounded-lg px-3.5 text-sm font-semibold transition ${
                  active
                    ? 'bg-[#FDF2F2] text-[#790F13]'
                    : 'text-[#5C4E4B] hover:bg-[#F6F2EA] hover:text-[#261B19]'
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Actions */}
        <div className="hidden lg:flex items-center gap-2 shrink-0">
          <Link
            href={pasangKostHref}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#790F13] bg-[#FDF2F2] px-3.5 text-xs font-extrabold text-[#790F13] hover:bg-[#790F13] hover:text-white transition whitespace-nowrap"
          >
            <PlusCircle className="h-4 w-4" />
            Pasang Kost
          </Link>

          {!loading && !user ? (
            <>
              <Link
                href="/login"
                className="inline-flex h-11 items-center justify-center rounded-xl px-3.5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA] transition whitespace-nowrap"
              >
                Masuk
              </Link>
              <Link
                href="/register"
                className="inline-flex h-11 items-center justify-center rounded-xl bg-[#790F13] px-4 text-sm font-bold text-white hover:bg-[#5F0C0F] transition shadow-sm whitespace-nowrap"
              >
                Daftar
              </Link>
            </>
          ) : user ? (
            <div className="relative" ref={menuContainerRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((v) => !v)}
                aria-expanded={menuOpen}
                className="flex h-11 items-center gap-2 rounded-xl border border-[#D8CEBF] bg-white px-3 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA] transition whitespace-nowrap"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#790F13] text-xs font-extrabold text-white">
                  {(user.nama || user.email || 'U').slice(0, 1).toUpperCase()}
                </span>
                <span className="max-w-[120px] truncate">{user.nama || 'Akun'}</span>
              </button>

              {menuOpen && (
                <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-[#E8E0D5] bg-white p-2 shadow-xl">
                  <div className="px-3 py-2 border-b border-[#E8E0D5]">
                    <p className="text-xs font-extrabold text-[#261B19] truncate">{user.nama}</p>
                    <p className="text-[11px] text-[#6A5D5A] truncate">{user.email}</p>
                  </div>
                  <div className="py-1 space-y-0.5">
                    <Link
                      href="/app"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#261B19] hover:bg-[#F6F2EA]"
                    >
                      <LayoutDashboard className="h-4 w-4 text-[#790F13]" />
                      Portal Pencari Kost
                    </Link>
                    <Link
                      href="/app/favorit"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#261B19] hover:bg-[#F6F2EA]"
                    >
                      <Heart className="h-4 w-4 text-[#790F13]" />
                      Favorit Saya
                    </Link>
                    <Link
                      href="/app/chat"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#261B19] hover:bg-[#F6F2EA]"
                    >
                      <MessageSquare className="h-4 w-4 text-[#790F13]" />
                      Pesan
                    </Link>
                    {isOwnerRole(user.role) && (
                      <Link
                        href="/pemilik"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#261B19] hover:bg-[#F6F2EA]"
                      >
                        <Building2 className="h-4 w-4 text-[#790F13]" />
                        Dashboard Pemilik
                      </Link>
                    )}
                    {isAdminRole(user.role) && (
                      <Link
                        href="/admin"
                        onClick={() => setMenuOpen(false)}
                        className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-[#790F13] hover:bg-[#FDF2F2]"
                      >
                        <ShieldCheck className="h-4 w-4" />
                        Admin Dashboard
                      </Link>
                    )}
                  </div>
                  <div className="pt-1 border-t border-[#E8E0D5]">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmLogoutOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Keluar
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}

          {onOpenApkGuide ? (
            <button
              type="button"
              onClick={onOpenApkGuide}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#D8CEBF] bg-white px-3 text-xs font-bold text-[#261B19] hover:border-[#790F13] hover:text-[#790F13] transition whitespace-nowrap"
              title="Panduan Unduh APK Android"
            >
              <Download className="h-3.5 w-3.5" />
              <span>APK</span>
            </button>
          ) : null}
        </div>

        {/* Mobile Menu Trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Tutup menu' : 'Buka menu'}
          className="lg:hidden inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#E8E0D5] bg-white text-[#261B19] hover:border-[#790F13]"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E8E0D5] bg-white px-4 py-4 space-y-3">
          <div className="grid gap-1">
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-bold text-[#261B19] hover:bg-[#F6F2EA]"
              >
                {item.label}
              </Link>
            ))}
          </div>
          <div className="pt-3 border-t border-[#E8E0D5] flex flex-col gap-2">
            <Link
              href={pasangKostHref}
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#790F13] bg-[#FDF2F2] text-sm font-extrabold text-[#790F13]"
            >
              <PlusCircle className="h-4 w-4" />
              Pasang Kost
            </Link>
            {onOpenApkGuide ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenApkGuide();
                }}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] text-sm font-bold text-[#261B19]"
              >
                <Download className="h-4 w-4 text-[#790F13]" />
                Unduh & Panduan APK
              </button>
            ) : (
              <a
                href={apkHref}
                download
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] text-sm font-bold text-[#261B19]"
              >
                <Download className="h-4 w-4 text-[#790F13]" />
                Unduh APK Android
              </a>
            )}
            {user ? (
              <>
                <Link
                  href={isAdminRole(user.role) ? '/admin' : isOwnerRole(user.role) ? '/pemilik' : '/app'}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-center gap-2 rounded-xl bg-[#790F13] py-2.5 text-sm font-bold text-white"
                >
                  <User className="h-4 w-4" />
                  Buka Dashboard ({user.nama})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setConfirmLogoutOpen(true);
                  }}
                  className="rounded-xl border border-[#D8CEBF] py-2.5 text-sm font-bold text-red-700"
                >
                  Keluar
                </button>
              </>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl border border-[#D8CEBF] py-2.5 text-center text-sm font-bold text-[#261B19]"
                >
                  Masuk
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-xl bg-[#790F13] py-2.5 text-center text-sm font-bold text-white"
                >
                  Daftar
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>

    <ConfirmModal
      open={confirmLogoutOpen}
      onClose={() => !loggingOut && setConfirmLogoutOpen(false)}
      onConfirm={() => void handleLogout()}
      title="Keluar dari Akun?"
      message="Anda akan keluar dari sesi CariKostKita saat ini di browser ini."
      confirmLabel="Ya, Keluar"
      destructive
      loading={loggingOut}
    />
    </>
  );
}
