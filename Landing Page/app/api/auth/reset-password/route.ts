import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function POST(request: NextRequest) {
  let body: { token?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Payload tidak valid.' }, { status: 400 });
  }

  const token = (body.token || '').trim();
  const password = body.password || '';
  if (!token) {
    return NextResponse.json({ detail: 'Token pemulihan tidak ditemukan.' }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ detail: 'Kata sandi minimal 6 karakter.' }, { status: 422 });
  }

  try {
    const upstream = await fetch(`${getApiBaseUrl()}/api/v1/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ token, password }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await upstream.json().catch(() => ({
      detail: 'Gagal mengatur ulang kata sandi.',
    }));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { detail: 'Gagal menghubungi server pemulihan kata sandi.' },
      { status: 503 }
    );
  }
}
