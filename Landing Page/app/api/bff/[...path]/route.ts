import { NextRequest, NextResponse } from 'next/server';
import {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  buildCookieOptions,
  getApiBaseUrl,
} from '@/lib/api-config';

export const dynamic = 'force-dynamic';

const ALLOWED_TOP_PREFIXES = ['api/v1/', 'settings', 'health', 'ready', 'latest-release'];

const PRIVATE_PREFIXES = [
  'api/v1/me',
  'api/v1/assistant',
  'api/v1/recommendations/preferences',
  'api/v1/waitlists',
  'api/v1/admin',
  'api/v1/owner',
  'api/v1/favorites',
  'api/v1/chats',
  'api/v1/bookings',
  'api/v1/contracts',
  'api/v1/invoices',
  'api/v1/surveys',
  'api/v1/stories',
  'api/v1/notifications',
  'api/v1/my-kost',
  'api/v1/reports',
  'api/v1/blocks',
  'api/v1/user-reports',
  'api/v1/upload-image',
  'api/v1/media',
  'api/v1/auth/password',
  'api/v1/auth/user',
];

function isPrivateRequest(relPath: string, method: string): boolean {
  if (relPath.startsWith('api/v1/reviews') && (method !== 'GET' || relPath.endsWith('/eligibility'))) return true;
  if (
    relPath.startsWith('api/v1/roommates') &&
    (method !== 'GET' ||
      relPath.startsWith('api/v1/roommates/groups') ||
      relPath.startsWith('api/v1/roommates/matches'))
  ) {
    return true;
  }
  if (relPath.startsWith('api/v1/landmarks') && method !== 'GET') return true;
  if (
    relPath.startsWith('api/v1/vouchers') &&
    !relPath.startsWith('api/v1/vouchers/public') &&
    !relPath.startsWith('api/v1/vouchers/validate')
  ) {
    return true;
  }
  return PRIVATE_PREFIXES.some((prefix) => relPath === prefix || relPath.startsWith(`${prefix}/`));
}

async function handleProxy(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path } = await context.params;
  const relPath = (path || []).join('/').replace(/^\/+/, '');

  if (
    !relPath ||
    relPath.includes('..') ||
    relPath.includes('://') ||
    !ALLOWED_TOP_PREFIXES.some((prefix) => relPath === prefix || relPath.startsWith(prefix))
  ) {
    return NextResponse.json({ detail: 'Endpoint proxy tidak diizinkan.' }, { status: 400 });
  }

  let accessToken = request.cookies.get(ACCESS_COOKIE)?.value || null;
  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value || null;

  if (isPrivateRequest(relPath, request.method) && !accessToken && !refreshToken) {
    return NextResponse.json({ detail: 'Silakan masuk terlebih dahulu.' }, { status: 401 });
  }

  const apiUrl = getApiBaseUrl();
  const targetUrl = `${apiUrl}/${relPath}${request.nextUrl.search || ''}`;

  const contentType = request.headers.get('content-type') || '';
  const hasBody = !['GET', 'HEAD', 'DELETE'].includes(request.method.toUpperCase());
  const rawBody = hasBody ? await request.arrayBuffer() : undefined;

  async function forwardOnce(bearer: string | null): Promise<Response> {
    const headers = new Headers();
    headers.set('Accept', request.headers.get('accept') || 'application/json');
    if (contentType && hasBody) {
      headers.set('Content-Type', contentType);
    }
    if (bearer) {
      headers.set('Authorization', `Bearer ${bearer}`);
    }
    return fetch(targetUrl, {
      method: request.method,
      headers,
      body: hasBody && rawBody && rawBody.byteLength > 0 ? rawBody : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(25000),
    });
  }

  let refreshedTokens: { access_token?: string; refresh_token?: string; expires_in?: number } | null = null;

  try {
    if (!accessToken && refreshToken) {
      const refRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: 'no-store',
      });
      if (refRes.ok) {
        refreshedTokens = await refRes.json();
        accessToken = refreshedTokens?.access_token || null;
      }
    }

    let upstreamRes = await forwardOnce(accessToken);

    if (upstreamRes.status === 401 && refreshToken) {
      const refRes = await fetch(`${apiUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
        cache: 'no-store',
      });
      if (refRes.ok) {
        refreshedTokens = await refRes.json();
        if (refreshedTokens?.access_token) {
          accessToken = refreshedTokens.access_token;
          upstreamRes = await forwardOnce(accessToken);
        }
      }
    }

    if (upstreamRes.status === 204) {
      const res = new NextResponse(null, { status: 204 });
      if (refreshedTokens?.access_token) {
        res.cookies.set(
          ACCESS_COOKIE,
          refreshedTokens.access_token,
          buildCookieOptions(Number(refreshedTokens.expires_in) || 60 * 60 * 24 * 30)
        );
      }
      return res;
    }

    const resBuffer = await upstreamRes.arrayBuffer();
    const resContentType = upstreamRes.headers.get('content-type') || 'application/json';
    const resHeaders: Record<string, string> = {
      'Content-Type': resContentType,
      'Cache-Control': 'no-store',
    };
    const contentDisposition = upstreamRes.headers.get('content-disposition');
    if (contentDisposition) {
      resHeaders['Content-Disposition'] = contentDisposition;
    }
    const response = new NextResponse(resBuffer, {
      status: upstreamRes.status,
      headers: resHeaders,
    });

    if (refreshedTokens?.access_token) {
      response.cookies.set(
        ACCESS_COOKIE,
        refreshedTokens.access_token,
        buildCookieOptions(Number(refreshedTokens.expires_in) || 60 * 60 * 24 * 30)
      );
    }
    if (refreshedTokens?.refresh_token) {
      response.cookies.set(
        REFRESH_COOKIE,
        refreshedTokens.refresh_token,
        buildCookieOptions(60 * 60 * 24 * 90)
      );
    }

    return response;
  } catch {
    return NextResponse.json(
      { detail: 'Layanan backend sedang tidak dapat dijangkau.' },
      { status: 503 }
    );
  }
}

export async function GET(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(request, context);
}
export async function POST(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(request, context);
}
export async function PUT(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(request, context);
}
export async function PATCH(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(request, context);
}
export async function DELETE(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return handleProxy(request, context);
}
