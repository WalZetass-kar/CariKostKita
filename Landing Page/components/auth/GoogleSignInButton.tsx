'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { GOOGLE_CLIENT_ID } from '@/lib/api-config';
import type { SessionUser } from '@/lib/types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
            ux_mode?: 'popup' | 'redirect';
            cancel_on_tap_outside?: boolean;
            itp_support?: boolean;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: {
              type?: 'standard' | 'icon';
              theme?: 'outline' | 'filled_blue' | 'filled_black';
              size?: 'large' | 'medium' | 'small';
              shape?: 'rectangular' | 'pill' | 'circle' | 'square';
              text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
              locale?: string;
              logo_alignment?: 'left' | 'center';
              width?: number;
            }
          ) => void;
        };
      };
    };
  }
}

let gsiScriptPromise: Promise<void> | null = null;
let gsiInitializedClientId: string | null = null;
let activeCredentialHandler: ((response: { credential?: string }) => void) | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiScriptPromise) return gsiScriptPromise;

  gsiScriptPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      if (window.google?.accounts?.id) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gsiScriptPromise = null;
          reject(new Error('Gagal memuat layanan Google Identity'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiScriptPromise = null;
      reject(new Error('Gagal memuat layanan Google Identity'));
    };
    document.head.appendChild(script);
  });

  return gsiScriptPromise;
}

export function GoogleSignInButton({
  mode = 'signin',
  disabled = false,
  onSuccess,
  onError,
  onCredential,
}: {
  mode?: 'signin' | 'signup';
  disabled?: boolean;
  onSuccess?: (user: SessionUser) => void;
  onError?: (message: string) => void;
  onCredential?: (idToken: string) => Promise<void> | void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const buttonRef = useRef<HTMLDivElement | null>(null);
  const onSuccessRef = useRef(onSuccess);
  const onErrorRef = useRef(onError);
  const onCredentialRef = useRef(onCredential);
  const verifyingRef = useRef(false);
  const lastRenderedWidthRef = useRef(0);

  const [ready, setReady] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  onSuccessRef.current = onSuccess;
  onErrorRef.current = onError;
  onCredentialRef.current = onCredential;

  useEffect(() => {
    let cancelled = false;

    const handleCredential = async (response: { credential?: string }) => {
      const credential = response?.credential;
      if (!credential || verifyingRef.current) {
        if (!credential) {
          onErrorRef.current?.('Token kredensial Google tidak diterima.');
        }
        return;
      }

      verifyingRef.current = true;
      setVerifying(true);
      try {
        if (onCredentialRef.current) {
          await onCredentialRef.current(credential);
          return;
        }
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ id_token: credential }),
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json?.user) {
          onErrorRef.current?.(
            json?.detail || 'Gagal memverifikasi akun Google Anda. Silakan coba lagi.'
          );
          return;
        }
        onSuccessRef.current?.(json.user as SessionUser);
      } catch {
        onErrorRef.current?.('Koneksi ke server autentikasi Google gagal.');
      } finally {
        verifyingRef.current = false;
        setVerifying(false);
      }
    };

    const handlerWrapper = (response: { credential?: string }) => {
      void handleCredential(response);
    };
    activeCredentialHandler = handlerWrapper;

    const renderGoogleButton = (forceRender = false) => {
      const api = window.google?.accounts?.id;
      const target = buttonRef.current;
      const host = containerRef.current;
      if (!api || !target || !host || cancelled) return;

      const rawWidth = host.offsetWidth || 360;
      const measuredWidth = Math.max(220, Math.min(400, Math.floor(rawWidth)));

      if (
        !forceRender &&
        lastRenderedWidthRef.current > 0 &&
        Math.abs(measuredWidth - lastRenderedWidthRef.current) < 12
      ) {
        return;
      }

      if (gsiInitializedClientId !== GOOGLE_CLIENT_ID) {
        api.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (resp) => activeCredentialHandler?.(resp),
          ux_mode: 'popup',
          cancel_on_tap_outside: true,
          itp_support: true,
        });
        gsiInitializedClientId = GOOGLE_CLIENT_ID;
      }

      target.innerHTML = '';
      api.renderButton(target, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        shape: 'rectangular',
        text: mode === 'signup' ? 'signup_with' : 'continue_with',
        locale: 'id',
        logo_alignment: 'left',
        width: measuredWidth,
      });
      lastRenderedWidthRef.current = measuredWidth;
      setReady(true);
    };

    void loadGoogleIdentityScript()
      .then(() => {
        if (!cancelled) renderGoogleButton(true);
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });

    let resizeTimer: ReturnType<typeof setTimeout> | null = null;
    const onResize = () => {
      if (resizeTimer) clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        if (!cancelled && window.google?.accounts?.id && !verifyingRef.current) {
          renderGoogleButton(false);
        }
      }, 150);
    };

    window.addEventListener('resize', onResize);
    return () => {
      cancelled = true;
      if (activeCredentialHandler === handlerWrapper) {
        activeCredentialHandler = null;
      }
      if (resizeTimer) clearTimeout(resizeTimer);
      window.removeEventListener('resize', onResize);
    };
  }, [mode]);

  return (
    <div ref={containerRef} className="relative w-full min-h-[44px]">
      {loadFailed ? (
        <div className="flex h-11 w-full items-center justify-center rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] px-4 text-xs font-semibold text-[#5C4E4B]">
          Layanan Google Sign-In sedang tidak tersedia di browser Anda.
        </div>
      ) : (
        <>
          {!ready && (
            <div className="h-11 w-full rounded-xl border border-[#D8CEBF] bg-[#FCFAF5] animate-pulse" />
          )}
          <div
            className={`flex justify-center ${
              disabled || verifying ? 'pointer-events-none opacity-60' : ''
            } ${ready ? '' : 'sr-only'}`}
          >
            <div ref={buttonRef} />
          </div>
          {verifying && (
            <div className="mt-2 flex items-center justify-center gap-2 text-xs font-bold text-[#790F13]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Memverifikasi akun Google...</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
