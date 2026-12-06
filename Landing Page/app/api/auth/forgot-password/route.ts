import { NextRequest, NextResponse } from 'next/server';
import { getApiBaseUrl } from '@/lib/api-config';

export async function POST(request: NextRequest) {
  let body: { email?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ detail: 'Payload tidak valid.' }, { status: 400 });
  }

  const email = (body.email || '').trim().toLowerCase();
  if (!email.includes('@')) {
    return NextResponse.json({ detail: 'Masukkan alamat email yang valid.' }, { status: 422 });
  }

  try {
    const upstream = await fetch(`${getApiBaseUrl()}/api/v1/auth/recover`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await upstream.json().catch(() => ({
      message: 'Jika email terdaftar, instruksi pemulihan telah dikirim.',
    }));
    return NextResponse.json(data, { status: upstream.status });
  } catch {
    return NextResponse.json(
      { detail: 'Gagal menghubungi server pemulihan akun.' },
      { status: 503 }
    );
  }
}
