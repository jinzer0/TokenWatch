import type { ReactNode } from 'react';

import type {
  DesktopAppStatus,
  DesktopDashboardFilterInput,
  DesktopDashboardSnapshot
} from '../../shared/contracts.js';
import type { RendererSafeError } from './errors.js';

export type DashboardLoadState = {
  readonly error: RendererSafeError | null;
  readonly lastRefreshedAt: string | null;
  readonly loading: boolean;
  readonly refreshing: boolean;
  readonly snapshot: DesktopDashboardSnapshot | null;
  readonly status: DesktopAppStatus | null;
  readonly version: string | null;
};

export type Dashboard = NonNullable<DesktopDashboardSnapshot['dashboard']>;
export type DashboardFilterInput = DesktopDashboardFilterInput;

export type WorkspaceView = 'overview' | 'breakdowns' | 'daily' | 'quotas' | 'health' | 'exports';

export type HealthView = 'collection' | 'pricing' | 'sessions' | 'insights';

export type LineChartPoint = {
  readonly detail: ReactNode;
  readonly key: string;
  readonly unknown?: boolean;
  readonly value: number | null;
};

export type BreakdownRow = Dashboard['byModel'][number];
export type BreakdownSectionId = 'agent' | 'model' | 'source' | 'sourceName';
export type BreakdownSortKey = 'events' | 'knownEstimatedCostUsd' | 'label' | 'totalTokens';
export type BreakdownSortDirection = 'asc' | 'desc';

export type BreakdownSortState = {
  readonly column: BreakdownSortKey;
  readonly direction: BreakdownSortDirection;
};

export type DashboardDatabaseStatus = DesktopAppStatus['database']['status'];
