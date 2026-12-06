import type { KostItem } from './types';

export function slugifyText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')
    .slice(0, 80);
}

export function buildKostSlug(kost: Pick<KostItem, 'id' | 'name' | 'nama_kost'>): string {
  const title = kost.name || kost.nama_kost || 'kost';
  const base = slugifyText(title) || 'kost';
  return `${base}-${kost.id}`;
}

export function parseKostIdFromSlug(slugOrId: string): string | null {
  const clean = decodeURIComponent(slugOrId || '').trim();
  if (!clean) return null;
  if (/^\d+$/.test(clean)) return clean;
  const match = clean.match(/-(\d+)$/);
  return match ? match[1] : null;
}

export function formatRupiah(amount?: number | null): string {
  if (amount === undefined || amount === null || Number.isNaN(Number(amount)) || Number(amount) <= 0) {
    return 'Hubungi Pemilik';
  }
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Number(amount));
}

export function formatDateId(dateStr?: string | null, withTime = false): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  }).format(d);
}

export function filterDisplayFacilities(list: string[]): string[] {
  return list.filter((item) => !/lokasi\s*terverifikasi|properti\s*terverifikasi/i.test(item));
}

export function extractFacilityList(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return filterDisplayFacilities(
      raw
        .map((item) => {
          if (typeof item === 'string') return item.trim();
          if (item && typeof item === 'object') {
            const rec = item as Record<string, unknown>;
            return String(rec.name ?? rec.nama_fasilitas ?? '').trim();
          }
          return '';
        })
        .filter(Boolean)
    );
  }
  if (typeof raw === 'string') {
    return filterDisplayFacilities(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  return [];
}

export function extractKostImages(kost: Partial<KostItem>): string[] {
  const list: string[] = [];
  if (kost.thumbnail_url && typeof kost.thumbnail_url === 'string' && kost.thumbnail_url.trim()) {
    list.push(kost.thumbnail_url.trim());
  }
  if (Array.isArray(kost.image_urls)) {
    for (const u of kost.image_urls) {
      if (typeof u === 'string' && u.trim() && !list.includes(u.trim())) {
        list.push(u.trim());
      }
    }
  }
  return list;
}

export function normalizeMediaUrl(url?: string | null): string | null {
  if (!url || !url.trim()) return null;
  const trimmed = url.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/')) {
    return trimmed;
  }
  return `https://api.carikostkita.my.id/${trimmed.replace(/^\/+/, '')}`;
}

export function resolvePostLoginPath(role?: string | null, nextPath?: string | null): string {
  const r = String(role || 'user').toLowerCase();
  if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')) {
    if (nextPath.startsWith('/admin') && !['admin', 'developer', 'super_admin', 'moderator'].includes(r)) {
      return '/app';
    }
    return nextPath;
  }
  if (['admin', 'developer', 'super_admin', 'moderator'].includes(r)) {
    return '/admin';
  }
  if (r === 'owner' || r === 'pemilik') {
    return '/pemilik';
  }
  return '/app';
}

export function isOwnerRole(role?: string | null): boolean {
  return ['owner', 'pemilik', 'admin', 'developer', 'super_admin'].includes(
    String(role || '').toLowerCase()
  );
}

export function isAdminRole(role?: string | null): boolean {
  return ['admin', 'developer', 'super_admin', 'moderator'].includes(
    String(role || '').toLowerCase()
  );
}

export function calculateHaversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}
