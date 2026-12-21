import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

const DEFAULT_CALLBACK = 'carikostkita://login-callback';

function resolveSafeMobileCallback(raw?: string): string {
  const candidate = (raw || '').trim();
  if (candidate === DEFAULT_CALLBACK) {
    return DEFAULT_CALLBACK;
  }
  return DEFAULT_CALLBACK;
}

export async function POST(request: NextRequest) {
  let body: { id_token?: string; redirect_to?: string };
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

  const accessToken = String(upstreamJson.access_token || '');
  const refreshToken = String(upstreamJson.refresh_token || '');
  const expiresIn = Number(upstreamJson.expires_in) || 2592000;

  const fragment = new URLSearchParams({
    access_token: accessToken,
    expires_in: String(expiresIn),
  });
  if (refreshToken) {
    fragment.set('refresh_token', refreshToken);
  }

  const baseCallback = resolveSafeMobileCallback(body.redirect_to);
  const callbackUrl = `${baseCallback}#${fragment.toString()}`;
  const rawMeta = upstreamJson?.user?.user_metadata || {};

  return NextResponse.json(
    {
      callback_url: callbackUrl,
      email: String(upstreamJson?.user?.email || ''),
      name: String(rawMeta.full_name || rawMeta.name || ''),
    },
    { status: 200 }
  );
}
