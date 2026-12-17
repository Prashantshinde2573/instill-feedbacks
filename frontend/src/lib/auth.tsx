import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { apiCall, ApiError } from './api';

interface Session { token: string; email: string; expiresAt: number }
interface AuthState {
  session: Session | null;
  checking: boolean;
  login: (email: string, password: string, remember: boolean) => Promise<void>;
  logout: () => Promise<void>;
  /** Authenticated API call with a short in-memory cache (pass fresh to bypass). */
  request: <T>(action: string, payload?: unknown, opts?: { fresh?: boolean }) => Promise<T>;
  invalidate: () => void;
}

const KEY = 'ia.admin.session';
const CACHE_MS = 30_000;
const AuthContext = createContext<AuthState | null>(null);

function readStored(): Session | null {
  for (const store of [sessionStorage, localStorage]) {
    try {
      const raw = store.getItem(KEY);
      if (!raw) continue;
      const s = JSON.parse(raw) as Session;
      if (s.token && s.expiresAt > Date.now()) return s;
      store.removeItem(KEY);
    } catch { /* ignore */ }
  }
  return null;
}
function clearStored() {
  try { sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); } catch { /* ignore */ }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => readStored());
  // Optimistic: a stored, unexpired token shows the dashboard immediately; it is re-validated in the
  // background and the user is signed out only if the server rejects it.
  const [checking] = useState<boolean>(false);
  const cache = useRef(new Map<string, { at: number; promise: Promise<unknown> }>());

  const drop = useCallback(() => {
    clearStored();
    cache.current.clear();
    setSession(null);
  }, []);

  // Validate a stored token with the backend once on load.
  useEffect(() => {
    const s = readStored();
    if (!s) return;
    apiCall('admin.session', {}, { token: s.token, retries: 1 })
      .catch((e) => { if (e instanceof ApiError && e.code === 'UNAUTHORIZED') drop(); });
  }, [drop]);

  // Expire the session client-side at its expiry time (the server enforces it too).
  useEffect(() => {
    if (!session) return;
    const ms = session.expiresAt - Date.now();
    const t = setTimeout(drop, Math.max(0, Math.min(ms, 2 ** 31 - 1)));
    return () => clearTimeout(t);
  }, [session, drop]);

  const login = useCallback(async (email: string, password: string, remember: boolean) => {
    const res = await apiCall<{ token: string; expiresAt: number; email: string }>('admin.login', { email, password, remember }, { retries: 0 });
    const s: Session = { token: res.token, email: res.email, expiresAt: res.expiresAt };
    clearStored();
    (remember ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(s));
    cache.current.clear();
    setSession(s);
  }, []);

  const logout = useCallback(async () => {
    const s = session;
    drop();
    if (s) await apiCall('admin.logout', {}, { token: s.token, retries: 0 }).catch(() => undefined);
  }, [session, drop]);

  const request = useCallback(<T,>(action: string, payload?: unknown, opts?: { fresh?: boolean }): Promise<T> => {
    if (!session) return Promise.reject(new ApiError('UNAUTHORIZED', 'Please sign in.'));
    const key = action + '|' + JSON.stringify(payload ?? {});
    const hit = cache.current.get(key);
    if (!opts?.fresh && hit && Date.now() - hit.at < CACHE_MS) return hit.promise as Promise<T>;
    const promise = apiCall<T>(action, payload, { token: session.token }).catch((e) => {
      cache.current.delete(key);
      if (e instanceof ApiError && e.code === 'UNAUTHORIZED') drop();
      throw e;
    });
    cache.current.set(key, { at: Date.now(), promise });
    return promise;
  }, [session, drop]);

  const invalidate = useCallback(() => cache.current.clear(), []);

  const value = useMemo(() => ({ session, checking, login, logout, request, invalidate }), [session, checking, login, logout, request, invalidate]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
