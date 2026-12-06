import { cache } from 'react';
import { getApiBaseUrl } from '@/lib/api-config';
import type { KostItem, KostOwnerSummary, KostRoom, ReviewItem } from '@/lib/types';

async function fetchJsonWithRetry(
  url: string,
  retries = 1
): Promise<{ ok: boolean; status: number; data: unknown }> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      const res = await fetch(url, {
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        return { ok: true, status: res.status, data };
      }
      if (res.status === 404) {
        return { ok: false, status: 404, data: null };
      }
    } catch {
      // retry transient network timeout once
    }
  }
  return { ok: false, status: 503, data: null };
}

export const loadKostBundle = cache(async (id: string): Promise<{
  kost: KostItem | null;
  rooms: KostRoom[];
  reviews: ReviewItem[];
  owner: KostOwnerSummary | null;
}> => {
  const api = getApiBaseUrl();
  const [kostRes, roomsRes, reviewsRes] = await Promise.all([
    fetchJsonWithRetry(`${api}/api/v1/kost/${id}`, 1),
    fetchJsonWithRetry(`${api}/api/v1/kost/${id}/rooms`, 0),
    fetchJsonWithRetry(`${api}/api/v1/reviews/${id}?page=1&page_size=20`, 0),
  ]);

  const kostObj = (kostRes.data as { data?: KostItem } | null)?.data || null;
  if (!kostRes.ok || !kostObj) {
    return { kost: null, rooms: [], reviews: [], owner: null };
  }

  let owner: KostOwnerSummary | null = null;
  if (kostObj.owner_id) {
    const ownerRes = await fetchJsonWithRetry(`${api}/api/v1/public/owners/${kostObj.owner_id}`, 0);
    if (ownerRes.ok) {
      owner = (ownerRes.data as { data?: KostOwnerSummary } | null)?.data || null;
    }
  }

  return {
    kost: kostObj,
    rooms: Array.isArray((roomsRes.data as { data?: KostRoom[] } | null)?.data)
      ? (roomsRes.data as { data: KostRoom[] }).data
      : [],
    reviews: Array.isArray((reviewsRes.data as { data?: ReviewItem[] } | null)?.data)
      ? (reviewsRes.data as { data: ReviewItem[] }).data
      : [],
    owner,
  };
});
