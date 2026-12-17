import { API_URL } from '../config';

export class ApiError extends Error {
  code: string;
  retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.code = code;
    this.retryable = retryable;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Calls the Apps Script Web App.
 * Uses Content-Type text/plain so the browser sends a "simple" CORS request (no preflight,
 * which Apps Script cannot answer). The token travels in the body, never in the URL.
 */
export async function apiCall<T>(action: string, payload?: unknown, opts: { token?: string | null; retries?: number; signal?: AbortSignal } = {}): Promise<T> {
  const retries = opts.retries ?? 2;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload: payload ?? {}, token: opts.token ?? undefined }),
        redirect: 'follow',
        signal: opts.signal
      });
      if (!res.ok) {
        if ((res.status === 404 || res.status === 405) && API_URL.startsWith('/')) {
          throw new ApiError('NOT_CONFIGURED', 'The survey API URL is not configured. Set VITE_API_URL to your Apps Script /exec URL and rebuild, or run `npm run dev`.');
        }
        throw new ApiError('NETWORK', `The server responded with ${res.status}.`, res.status >= 500);
      }
      let json: { ok: boolean; data?: T; error?: { code: string; message: string; retryable?: boolean } };
      try {
        json = await res.json();
      } catch {
        throw new ApiError('BAD_RESPONSE', 'The server returned an unexpected response. Check the API URL and Web App deployment access.', true);
      }
      if (json.ok) return json.data as T;
      throw new ApiError(json.error?.code || 'ERROR', json.error?.message || 'Request failed.', !!json.error?.retryable);
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      const e = err instanceof ApiError ? err : new ApiError('NETWORK', 'Could not reach the server. Check your connection and try again.', true);
      lastErr = e;
      if (!e.retryable || attempt === retries) throw e;
      await sleep(400 * 2 ** attempt + Math.random() * 200);
    }
  }
  throw lastErr;
}

/** Fire-and-forget delivery that survives page unload (used for FORM_ABANDON). */
export function beacon(action: string, payload: unknown): boolean {
  try {
    const body = new Blob([JSON.stringify({ action, payload })], { type: 'text/plain;charset=utf-8' });
    return navigator.sendBeacon ? navigator.sendBeacon(API_URL, body) : false;
  } catch {
    return false;
  }
}
