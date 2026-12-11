'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { CheckCircle2, AlertTriangle, Info, X, Download } from 'lucide-react';
import type { SessionUser } from '@/lib/types';

export type ToastKind = 'success' | 'error' | 'info';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  kind: ToastKind;
}

interface AuthContextValue {
  user: SessionUser | null;
  loading: boolean;
  refreshUser: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<SessionUser | null>>;
}

interface ToastContextValue {
  toast: (opts: { title: string; description?: string; kind?: ToastKind }) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);
const ToastContext = createContext<ToastContextValue | null>(null);

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [dismissInstall, setDismissInstall] = useState(false);

  const toast = useCallback(
    ({ title, description, kind = 'info' }: { title: string; description?: string; kind?: ToastKind }) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const durationMs = description ? 3400 : 2300;
      setToasts((prev) => {
        const filtered = prev.filter((item) => item.title !== title);
        return [...filtered.slice(-1), { id, title, description, kind }];
      });
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, durationMs);
    },
    []
  );

  const refreshUser = useCallback(async (): Promise<SessionUser | null> => {
    try {
      const res = await fetch('/api/auth/me', {
        credentials: 'same-origin',
        cache: 'no-store',
      });
      if (!res.ok) {
        setUser(null);
        return null;
      }
      const json = await res.json();
      const nextUser = json?.authenticated ? (json.user as SessionUser) : null;
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if ('serviceWorker' in navigator) {
      const isLocal =
        window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
      if (isLocal) {
        // Evict stale dev SW registrations & caches so localhost CSS/JS edits never serve old assets.
        navigator.serviceWorker
          .getRegistrations()
          .then((regs) => Promise.all(regs.map((r) => r.unregister())))
          .catch(() => null);
        if ('caches' in window) {
          caches
            .keys()
            .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
            .catch(() => null);
        }
      } else {
        navigator.serviceWorker
          .register('/sw.js')
          .then((reg) => reg.update().catch(() => null))
          .catch(() => null);
      }
    }
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installEvent) return;
    await installEvent.prompt();
    const choice = await installEvent.userChoice;
    if (choice.outcome === 'accepted') {
      toast({ title: 'Aplikasi Web Dipasang', description: 'CariKostKita siap dibuka dari layar utama.', kind: 'success' });
    }
    setInstallEvent(null);
  };

  const authValue = useMemo(
    () => ({ user, loading, refreshUser, logout, setUser }),
    [user, loading, refreshUser, logout]
  );

  const toastValue = useMemo(() => ({ toast }), [toast]);

  return (
    <AuthContext.Provider value={authValue}>
      <ToastContext.Provider value={toastValue}>
        {children}

        {/* Toast Stack: compact floating top pill on mobile so bottom nav/cards are never covered; bottom-right on desktop */}
        <div
          aria-live="polite"
          className="fixed top-16 inset-x-0 px-3 sm:inset-x-auto sm:top-auto sm:bottom-5 sm:right-5 sm:px-0 z-[90] flex flex-col items-center sm:items-end gap-2 pointer-events-none print:hidden"
        >
          {toasts.map((item, idx) => {
            const isLatest = idx === toasts.length - 1;
            const Icon =
              item.kind === 'success' ? CheckCircle2 : item.kind === 'error' ? AlertTriangle : Info;
            const tone =
              item.kind === 'success'
                ? 'border-emerald-200 bg-white/95 text-emerald-950'
                : item.kind === 'error'
                  ? 'border-red-200 bg-white/95 text-red-950'
                  : 'border-[#E8E0D5] bg-white/95 text-[#261B19]';
            const iconColor =
              item.kind === 'success'
                ? 'text-emerald-600'
                : item.kind === 'error'
                  ? 'text-[#790F13]'
                  : 'text-[#C58B39]';
            return (
              <div
                key={item.id}
                className={`${isLatest ? 'flex' : 'hidden sm:flex'} pointer-events-auto items-center sm:items-start gap-2 sm:gap-3 rounded-full sm:rounded-xl border px-3.5 py-2 sm:p-3.5 shadow-lg backdrop-blur-md w-auto max-w-[90vw] sm:w-96 sm:max-w-sm ${tone}`}
              >
                <Icon className={`h-4 w-4 sm:h-5 sm:w-5 shrink-0 sm:mt-0.5 ${iconColor}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs sm:text-sm font-bold leading-snug truncate sm:whitespace-normal">
                    {item.title}
                  </p>
                  {item.description && (
                    <p className="hidden sm:block mt-0.5 text-xs text-[#5C4E4B] leading-relaxed">
                      {item.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((t) => t.id !== item.id))}
                  aria-label="Tutup notifikasi"
                  className="text-[#6A5D5A] hover:text-[#261B19] p-0.5 shrink-0"
                >
                  <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Non-intrusive PWA Install Prompt */}
        {installEvent && !dismissInstall && (
          <div className="fixed bottom-20 left-3 right-3 sm:right-auto sm:bottom-4 sm:left-4 z-[85] sm:max-w-xs rounded-xl border border-[#F0CECE] bg-white p-3.5 shadow-lg flex items-center gap-3 print:hidden">
            <img src="/icon.png" alt="CariKostKita" className="h-10 w-10 rounded-lg object-cover shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-extrabold text-[#261B19]">Pasang Aplikasi CariKostKita</p>
              <p className="text-xs text-[#5C4E4B] truncate">Akses cepat cari kost & chat pemilik</p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={handleInstallPwa}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#790F13] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#5F0C0F]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Pasang
                </button>
                <button
                  type="button"
                  onClick={() => setDismissInstall(true)}
                  className="inline-flex min-h-[36px] items-center rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#5C4E4B] hover:bg-[#F6F2EA]"
                >
                  Nanti
                </button>
              </div>
            </div>
          </div>
        )}
      </ToastContext.Provider>
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AppProviders');
  return ctx;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside AppProviders');
  return ctx;
}
