import { useCallback, useEffect, useRef, useState } from 'react';

import type {
  DesktopDashboardFilterInput,
  DesktopDashboardSnapshot
} from '../../../shared/contracts.js';
import { formatRendererError } from '../errors.js';
import type { DashboardLoadState } from '../types.js';

const INITIAL_STATE: DashboardLoadState = {
  error: null,
  lastRefreshedAt: null,
  loading: true,
  refreshing: false,
  snapshot: null,
  status: null,
  version: null
};

type Request =
  | { readonly kind: 'load' }
  | { readonly kind: 'filter' | 'refresh'; readonly filters: DesktopDashboardFilterInput };

const getSnapshot = (request: Request): Promise<DesktopDashboardSnapshot> => {
  switch (request.kind) {
    case 'load':
      return window.tokenwatch.dashboard.getSnapshot();
    case 'filter':
      return window.tokenwatch.dashboard.getSnapshot(request.filters);
    case 'refresh':
      return window.tokenwatch.dashboard.refresh(request.filters);
  }
};

export const useTokenWatchDashboard = (): DashboardLoadState & {
  applyFilters: (filters: DesktopDashboardFilterInput) => Promise<boolean>;
  refresh: () => Promise<boolean>;
  retry: () => void;
} => {
  const [state, setState] = useState<DashboardLoadState>(INITIAL_STATE);
  const generation = useRef(0);
  const busy = useRef(false);
  const failed = useRef<Request | null>(null);

  const run = useCallback(async (request: Request): Promise<boolean> => {
    if (busy.current) return false;
    const attempt = ++generation.current;
    busy.current = true;
    setState((current) => ({
      ...current,
      error: null,
      refreshing: !current.loading
    }));

    const error = formatRendererError(
      request.kind === 'refresh' ? 'refresh_failed' : 'dashboard_unavailable'
    );

    try {
      const [snapshot, status] = await Promise.all([
        getSnapshot(request),
        window.tokenwatch.app.getStatus()
      ]);
      if (generation.current !== attempt) return false;
      failed.current = snapshot.status === 'ready' ? null : request;
      setState((current) => {
        if (snapshot.status !== 'ready' && current.snapshot?.dashboard) {
          return { ...current, error, loading: false, refreshing: false, status };
        }
        return {
          ...current,
          error: null,
          lastRefreshedAt: snapshot.dashboard?.generatedAt ?? null,
          loading: false,
          refreshing: false,
          snapshot,
          status
        };
      });
      return snapshot.status === 'ready';
    } catch {
      if (generation.current !== attempt) return false;
      failed.current = request;
      setState((current) => ({ ...current, error, loading: false, refreshing: false }));
      return false;
    } finally {
      if (generation.current === attempt) busy.current = false;
    }
  }, []);

  useEffect(() => {
    let active = true;
    void run({ kind: 'load' });
    void window.tokenwatch.app
      .getVersion()
      .then((version) => {
        if (active) setState((current) => ({ ...current, version }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
      generation.current += 1;
      busy.current = false;
    };
  }, [run]);

  return {
    ...state,
    applyFilters: (filters) => run({ kind: 'filter', filters }),
    refresh: () => {
      const filters = state.snapshot?.dashboard?.filters;
      return run({
        kind: 'refresh',
        filters: {
          ...(filters?.from ? { from: filters.from } : {}),
          ...(filters?.to ? { to: filters.to } : {})
        }
      });
    },
    retry: () => {
      if (failed.current) void run(failed.current);
    }
  };
};
