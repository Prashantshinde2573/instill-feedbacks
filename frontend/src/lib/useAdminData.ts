import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './auth';

/** Fetches admin data for a given action+payload; refetches when the payload changes. */
export function useAdminData<T>(action: string, payload: unknown, refreshKey = 0, enabled = true) {
  const { request } = useAuth();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(enabled);
  const seq = useRef(0);
  const lastRefresh = useRef(refreshKey);
  const key = JSON.stringify(payload);

  const load = useCallback((fresh: boolean) => {
    const id = ++seq.current;
    setLoading(true);
    setError(null);
    request<T>(action, JSON.parse(key), { fresh })
      .then((d) => { if (id === seq.current) setData(d); })
      .catch((e: Error) => { if (id === seq.current) setError(e.message || 'Failed to load data.'); })
      .finally(() => { if (id === seq.current) setLoading(false); });
  }, [action, key, request]);

  useEffect(() => {
    if (!enabled) { setLoading(false); return; }
    const fresh = refreshKey !== lastRefresh.current;
    lastRefresh.current = refreshKey;
    load(fresh);
  }, [load, refreshKey, enabled]);

  return { data, error, loading, reload: () => load(true) };
}
