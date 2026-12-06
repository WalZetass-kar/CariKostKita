import { NextRequest, NextResponse } from 'next/server';
import { ACCESS_COOKIE, REFRESH_COOKIE, buildCookieOptions, getApiBaseUrl } from '@/lib/api-config';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(ACCESS_COOKIE)?.value;
  if (token) {
    await fetch(`${getApiBaseUrl()}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4000),
    }).catch(() => null);
  }

  const response = NextResponse.json({ logged_out: true }, { status: 200 });
  response.cookies.set(ACCESS_COOKIE, '', buildCookieOptions(0));
  response.cookies.set(REFRESH_COOKIE, '', buildCookieOptions(0));
  return response;
}
