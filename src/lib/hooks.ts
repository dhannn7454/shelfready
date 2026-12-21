"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export interface ApiErrorShape {
  error: string;
  details?: unknown;
}

export async function apiRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      ...(options?.body ? { "Content-Type": "application/json" } : {}),
      ...(options?.headers ?? {}),
    },
    cache: "no-store",
  });
  let payload: unknown = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload
        ? String((payload as ApiErrorShape).error)
        : `Permintaan gagal (${res.status})`;
    const error = new Error(message) as Error & { status?: number; details?: unknown };
    error.status = res.status;
    error.details = payload && typeof payload === "object" && "details" in payload ? (payload as ApiErrorShape).details : undefined;
    throw error;
  }
  return payload as T;
}

export interface UseApiResult<T> {
  data: T | null;
  error: string | null;
  loading: boolean;
  /** true saat refetch dengan data lama masih ditampilkan */
  refreshing: boolean;
  refetch: () => Promise<void>;
  setData: (updater: T | null | ((prev: T | null) => T | null)) => void;
}

/** Hook fetch sederhana dengan loading, error, refetch, dan data optimistis. */
export function useApi<T>(url: string | null, deps: unknown[] = []): UseApiResult<T> {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(url));
  const [refreshing, setRefreshing] = useState(false);
  const hasDataRef = useRef(false);
  const requestIdRef = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (!url) {
        setLoading(false);
        return;
      }
      const requestId = ++requestIdRef.current;
      if (hasDataRef.current) setRefreshing(true);
      else if (!silent) setLoading(true);
      try {
        const result = await apiRequest<T>(url);
        if (requestId !== requestIdRef.current) return;
        hasDataRef.current = true;
        setData(result);
        setError(null);
      } catch (err) {
        if (requestId !== requestIdRef.current) return;
        setError(err instanceof Error ? err.message : "Gagal memuat data.");
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [url]
  );

  useEffect(() => {
    hasDataRef.current = false;
    setData(null);
    setError(null);
    void load(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url, ...deps]);

  const refetch = useCallback(async () => {
    await load(true);
  }, [load]);

  const updateData = useCallback((updater: T | null | ((prev: T | null) => T | null)) => {
    setData((prev) => (typeof updater === "function" ? (updater as (p: T | null) => T | null)(prev) : updater));
  }, []);

  return { data, error, loading, refreshing, refetch, setData: updateData };
}
