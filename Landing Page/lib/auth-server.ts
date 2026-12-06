import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { ACCESS_COOKIE, REFRESH_COOKIE, getApiBaseUrl } from './api-config';
import { isAdminRole, isOwnerRole } from './slug';
import type { SessionUser } from './types';

export interface ServerSession {
  authenticated: boolean;
  user: SessionUser | null;
  accessToken: string | null;
}

async function fetchProfileWithToken(token: string): Promise<SessionUser | null> {
  const baseUrl = getApiBaseUrl();
  try {
    const profileRes = await fetch(`${baseUrl}/api/v1/me/profile`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });

    if (profileRes.ok) {
      const json = await profileRes.json();
      const data = json?.data;
      if (data && data.id) {
        return data as SessionUser;
      }
    }

    // Fallback to /api/v1/auth/user if profile lookup didn't return data (404/409)
    if (profileRes.status === 404 || profileRes.status === 409) {
      const userRes = await fetch(`${baseUrl}/api/v1/auth/user`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
        },
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      });
      if (userRes.ok) {
        const uJson = await userRes.json();
        const meta = uJson?.user_metadata || {};
        return {
          id: String(uJson.id || ''),
          email: String(uJson.email || ''),
          nama: String(meta.full_name || meta.name || uJson.email || 'Pengguna'),
          role: String(meta.role || 'user'),
          verification_status: meta.verification_status || null,
          is_active: true,
        };
      }
    }
  } catch {
    return null;
  }
  return null;
}

async function refreshWithToken(refreshToken: string): Promise<string | null> {
  const baseUrl = getApiBaseUrl();
  try {
    const res = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    return typeof json?.access_token === 'string' ? json.access_token : null;
  } catch {
    return null;
  }
}

export async function getServerSession(): Promise<ServerSession> {
  const cookieStore = await cookies();
  let token = cookieStore.get(ACCESS_COOKIE)?.value || null;
  const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value || null;

  if (token) {
    const user = await fetchProfileWithToken(token);
    if (user) {
      return { authenticated: true, user, accessToken: token };
    }
  }

  if (refreshToken) {
    const refreshed = await refreshWithToken(refreshToken);
    if (refreshed) {
      token = refreshed;
      const user = await fetchProfileWithToken(refreshed);
      if (user) {
        return { authenticated: true, user, accessToken: refreshed };
      }
    }
  }

  return { authenticated: false, user: null, accessToken: null };
}

export async function requireAuth(nextPath = '/app'): Promise<SessionUser> {
  const session = await getServerSession();
  if (!session.authenticated || !session.user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return session.user;
}

export async function requireOwner(nextPath = '/pemilik'): Promise<SessionUser> {
  const user = await requireAuth(nextPath);
  if (!isOwnerRole(user.role)) {
    redirect('/app/profil?upgrade=owner');
  }
  return user;
}

export async function requireAdmin(nextPath = '/admin'): Promise<SessionUser> {
  const user = await requireAuth(nextPath);
  if (!isAdminRole(user.role)) {
    redirect('/app?error=forbidden_admin');
  }
  return user;
}

export async function fetchServerBff<T = unknown>(path: string): Promise<T | null> {
  const session = await getServerSession();
  if (!session.accessToken) return null;
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  try {
    const res = await fetch(`${getApiBaseUrl()}${cleanPath}`, {
      headers: {
        Authorization: `Bearer ${session.accessToken}`,
        Accept: 'application/json',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}
