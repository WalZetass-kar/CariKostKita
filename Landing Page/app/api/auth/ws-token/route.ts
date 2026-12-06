import { NextRequest, NextResponse } from 'next/server';
import { ACCESS_COOKIE, getWsBaseUrl } from '@/lib/api-config';
import { getServerSession } from '@/lib/auth-server';

export async function GET(request: NextRequest) {
  const session = await getServerSession();
  const token = session.accessToken || request.cookies.get(ACCESS_COOKIE)?.value;
  if (!session.authenticated || !token) {
    return NextResponse.json({ detail: 'Autentikasi diperlukan.' }, { status: 401 });
  }

  return NextResponse.json(
    {
      ws_base_url: getWsBaseUrl(),
      token,
      user_id: session.user?.id || null,
    },
    { status: 200, headers: { 'Cache-Control': 'no-store' } }
  );
}
