import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  buildCookieOptions,
  getApiBaseUrl,
} from '@/lib/api-config';

export async function POST(request: NextRequest) {
  let body: { id_token?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Payload login Google tidak valid.' }, { status: 400 });
  }

  const idToken = (body.id_token || '').trim();
  if (!idToken) {
    return NextResponse.json({ detail: 'Token Google wajib disertakan.' }, { status: 422 });
  }

  const apiUrl = getApiBaseUrl();
  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${apiUrl}/api/v1/auth/google`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ provider: 'google', id_token: idToken }),
      signal: AbortSignal.timeout(12000),
    });
  } catch {
    return NextResponse.json(
      { detail: 'Tidak dapat terhubung ke server autentikasi CariKostKita.' },
      { status: 503 }
    );
  }

  const upstreamJson = await upstreamRes.json().catch(() => ({}));
  if (!upstreamRes.ok || !upstreamJson?.access_token) {
    return NextResponse.json(
      {
        detail: upstreamJson?.detail || 'Autentikasi Google gagal atau dibatalkan.',
        code: upstreamJson?.code,
      },
      { status: upstreamRes.status >= 400 ? upstreamRes.status : 400 }
    );
  }

  const accessToken: string = upstreamJson.access_token;
  const refreshToken: string | undefined = upstreamJson.refresh_token;
  const expiresIn: number = Number(upstreamJson.expires_in) || 60 * 60 * 24 * 30;

  let profile = null;
  try {
    const profileRes = await fetch(`${apiUrl}/api/v1/me/profile`, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    if (profileRes.ok) {
      const pJson = await profileRes.json();
      profile = pJson?.data || null;
    }
  } catch {
    profile = null;
  }

  const rawMeta = upstreamJson?.user?.user_metadata || {};
  const fallbackEmail = String(upstreamJson?.user?.email || '');
  const user = profile || {
    id: String(upstreamJson?.user?.id || ''),
    email: fallbackEmail,
    nama: String(rawMeta.full_name || rawMeta.name || fallbackEmail.split('@')[0] || 'Pengguna'),
    role: String(rawMeta.role || 'user'),
    avatar_url: rawMeta.avatar_url || null,
    verification_status: rawMeta.verification_status || null,
    is_active: true,
  };

  const response = NextResponse.json({ user }, { status: 200 });
  response.cookies.set(ACCESS_COOKIE, accessToken, buildCookieOptions(expiresIn));
  if (refreshToken) {
    response.cookies.set(REFRESH_COOKIE, refreshToken, buildCookieOptions(60 * 60 * 24 * 90));
  }
  return response;
}
