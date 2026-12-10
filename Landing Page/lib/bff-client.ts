export class ApiClientError extends Error {
  status: number;
  code?: string;
  payload?: unknown;

  constructor(message: string, status: number, code?: string, payload?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

function extractErrorMessage(data: unknown, fallbackStatus: number): { message: string; code?: string } {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    const detail = obj.detail;
    if (typeof detail === 'string' && detail.trim()) {
      return { message: detail, code: typeof obj.code === 'string' ? obj.code : undefined };
    }
    if (Array.isArray(detail) && detail.length > 0) {
      const messages = detail
        .map((entry) => {
          if (entry && typeof entry === 'object' && typeof (entry as Record<string, unknown>).msg === 'string') {
            return String((entry as Record<string, unknown>).msg).replace(/^Value error,\s*/i, '').trim();
          }
          return typeof entry === 'string' ? entry.trim() : '';
        })
        .filter(Boolean);
      if (messages.length > 0) {
        return { message: messages.join('; '), code: typeof obj.code === 'string' ? obj.code : undefined };
      }
    }
    if (detail && typeof detail === 'object') {
      const inner = detail as Record<string, unknown>;
      if (typeof inner.detail === 'string') {
        return { message: inner.detail, code: typeof inner.code === 'string' ? inner.code : undefined };
      }
    }
    if (typeof obj.message === 'string' && obj.message.trim()) {
      return { message: obj.message, code: typeof obj.code === 'string' ? obj.code : undefined };
    }
  }
  return { message: `Permintaan gagal (kode ${fallbackStatus}).` };
}

export async function bffFetch<T = unknown>(
  apiPath: string,
  init: RequestInit = {}
): Promise<T> {
  const normalizedPath = apiPath.startsWith('/api/') ? apiPath : `/api/bff/${apiPath.replace(/^\/+/, '')}`;
  const headers = new Headers(init.headers || {});
  if (!headers.has('Accept')) {
    headers.set('Accept', 'application/json');
  }
  if (init.body && !(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(normalizedPath, {
    ...init,
    headers,
    credentials: 'same-origin',
  });

  if (res.status === 204) {
    return {} as T;
  }

  let json: unknown = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    try {
      json = await res.json();
    } catch {
      json = null;
    }
  }

  if (!res.ok) {
    const { message, code } = extractErrorMessage(json, res.status);
    throw new ApiClientError(message, res.status, code, json);
  }

  return json as T;
}

export async function uploadImageViaBff(file: File): Promise<{ url: string; filename?: string }> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/bff/api/v1/upload-image', {
    method: 'POST',
    body: formData,
    credentials: 'same-origin',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { message, code } = extractErrorMessage(json, res.status);
    throw new ApiClientError(message, res.status, code, json);
  }
  return json as { url: string; filename?: string };
}

export async function uploadChatMediaViaBff(file: File): Promise<{
  url: string;
  filename?: string;
  content_type?: string;
  media_type?: 'image' | 'video';
}> {
  const formData = new FormData();
  formData.append('file', file);
  const res = await fetch('/api/bff/api/v1/media/upload', {
    method: 'POST',
    body: formData,
    credentials: 'same-origin',
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const { message, code } = extractErrorMessage(json, res.status);
    throw new ApiClientError(message, res.status, code, json);
  }
  return json as {
    url: string;
    filename?: string;
    content_type?: string;
    media_type?: 'image' | 'video';
  };
}
