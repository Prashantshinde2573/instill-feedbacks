import { apiCall, beacon } from './api';

export type Device = 'desktop' | 'tablet' | 'mobile' | 'unknown';

const K = {
  sid: 'ia.sid',
  viewedAt: 'ia.viewedAt',
  started: 'ia.started',
  startedAt: 'ia.startedAt',
  abandoned: 'ia.abandonSent',
  submitted: 'ia.submittedThisSession'
};
const VIEW_WINDOW_MS = 30 * 60 * 1000;

const ss = {
  get: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { sessionStorage.setItem(k, v); } catch { /* storage unavailable */ } }
};

export function uuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** One session per browser tab; survives refreshes, so refreshes never create duplicate events. */
export function sessionId(): string {
  let id = ss.get(K.sid);
  if (!id) { id = uuid(); ss.set(K.sid, id); }
  return id;
}

export function deviceType(): Device {
  if (typeof window === 'undefined') return 'unknown';
  const ua = navigator.userAgent || '';
  const w = Math.min(window.screen?.width || window.innerWidth, window.innerWidth);
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
  if (/Mobi|iPhone|Android.+Mobile/i.test(ua) || w < 640) return 'mobile';
  if (/Android/i.test(ua) || (w < 1024 && navigator.maxTouchPoints > 0)) return 'tablet';
  return 'desktop';
}

function send(type: 'FORM_VIEW' | 'FORM_START', metadata?: Record<string, number>) {
  return apiCall('public.track', { type, sessionId: sessionId(), device: deviceType(), metadata }, { retries: 2 }).catch(() => undefined);
}

/** FORM_VIEW: at most once per session per 30-minute window (server enforces the same window). */
export function trackView() {
  const last = Number(ss.get(K.viewedAt) || 0);
  if (Date.now() - last < VIEW_WINDOW_MS) return;
  ss.set(K.viewedAt, String(Date.now()));
  void send('FORM_VIEW');
}

/** FORM_START: the first time the respondent actually answers something. */
export function trackStart() {
  if (ss.get(K.started)) return;
  ss.set(K.started, '1');
  ss.set(K.startedAt, String(Date.now()));
  void send('FORM_START');
}

export function startedAt(): number | null {
  const v = Number(ss.get(K.startedAt) || 0);
  return v || null;
}

export function markSubmitted() { ss.set(K.submitted, '1'); }

/**
 * FORM_ABANDON is best-effort: sent with sendBeacon when a started, unsubmitted session
 * hides/unloads the page. Browsers do not guarantee delivery, so dashboards treat it as a
 * "signal" and compute drop-off from starts − submissions instead.
 */
export function installAbandonTracking(getStep: () => number, getAnswered: () => number) {
  const handler = () => {
    if (!ss.get(K.started) || ss.get(K.submitted) || ss.get(K.abandoned)) return;
    ss.set(K.abandoned, '1');
    beacon('public.track', { type: 'FORM_ABANDON', sessionId: sessionId(), device: deviceType(), metadata: { step: getStep(), answered: getAnswered() } });
  };
  window.addEventListener('pagehide', handler);
  return () => window.removeEventListener('pagehide', handler);
}
