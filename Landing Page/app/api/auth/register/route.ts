import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  buildCookieOptions,
  getApiBaseUrl,
} from '@/lib/api-config';

export async function POST(request: NextRequest) {
  let body: { name?: string; email?: string; password?: string; phone?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Payload pendaftaran tidak valid.' }, { status: 400 });
  }

  const name = (body.name || '').trim();
  const email = (body.email || '').trim().toLowerCase();
  const password = body.password || '';
  const phone = (body.phone || '').trim();

  if (name.length < 2) {
    return NextResponse.json({ detail: 'Nama lengkap minimal 2 karakter.' }, { status: 422 });
  }
  if (!email.includes('@')) {
    return NextResponse.json({ detail: 'Format email tidak valid.' }, { status: 422 });
  }
  if (password.length < 6) {
    return NextResponse.json({ detail: 'Kata sandi minimal 6 karakter.' }, { status: 422 });
  }

  const apiUrl = getApiBaseUrl();
  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${apiUrl}/api/v1/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        email,
        password,
        data: { nama: name, name, full_name: name },
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    return NextResponse.json(
      { detail: 'Gagal terhubung ke layanan pendaftaran.' },
      { status: 503 }
    );
  }

  const upstreamJson = await upstreamRes.json().catch(() => ({}));
  if (!upstreamRes.ok) {
    return NextResponse.json(
      { detail: upstreamJson?.detail || 'Pendaftaran gagal.', code: upstreamJson?.code },
      { status: upstreamRes.status }
    );
  }

  const accessToken: string | undefined = upstreamJson?.access_token;
  const refreshToken: string | undefined = upstreamJson?.refresh_token;
  const expiresIn: number = Number(upstreamJson?.expires_in) || 60 * 60 * 24 * 30;

  if (accessToken && phone) {
    // Save phone number immediately via /api/v1/me/profile
    await fetch(`${apiUrl}/api/v1/me/profile`, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ no_hp: phone }),
    }).catch(() => null);
  }

  let profile = null;
  if (accessToken) {
    try {
      const pRes = await fetch(`${apiUrl}/api/v1/me/profile`, {
        headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json' },
        cache: 'no-store',
      });
      if (pRes.ok) {
        const pJson = await pRes.json();
        profile = pJson?.data || null;
      }
    } catch {
      profile = null;
    }
  }

  const user = profile || {
    id: String(upstreamJson?.user?.id || ''),
    email,
    nama: name,
    role: 'user',
    no_hp: phone || null,
    verification_status: null,
    is_active: true,
  };

  const response = NextResponse.json(
    { user, requires_verification: !accessToken },
    { status: 201 }
  );

  if (accessToken) {
    response.cookies.set(ACCESS_COOKIE, accessToken, buildCookieOptions(expiresIn));
  }
  if (refreshToken) {
    response.cookies.set(REFRESH_COOKIE, refreshToken, buildCookieOptions(60 * 60 * 24 * 90));
  }
  return response;
}
