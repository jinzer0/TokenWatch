import type { ReactElement } from 'react';
import { useMemo, useState } from 'react';

import { AppearanceSettings } from './components/AppearanceSettings.js';
import { DashboardContent } from './components/DashboardContent.js';
import { DateFilterPanel } from './components/DateFilterPanel.js';
import { Shell } from './components/Shell.js';
import { SubscriptionDashboard } from './components/SubscriptionDashboard.js';
import { ErrorState, LoadingState, SetupState } from './components/StateCards.js';
import { useTokenWatchDashboard } from './hooks/useTokenWatchDashboard.js';
import type { WorkspaceView } from './types.js';

import './App.css';
import './sessionFilters.css';
import './subscriptions.css';
import './workspace.css';

export const App = (): ReactElement => {
  const [activeView, setActiveView] = useState<WorkspaceView>('overview');
  const {
    applyFilters,
    error,
    lastRefreshedAt,
    loading,
    refresh,
    refreshing,
    snapshot,
    status,
    version
  } = useTokenWatchDashboard();
  const databaseStatus = status?.database.status ?? snapshot?.status ?? 'setup-needed';
  const dashboard = snapshot?.dashboard ?? null;
  const hasActiveFilter = Boolean(dashboard?.filters.from || dashboard?.filters.to);
  const hasDashboardData = Boolean(
    dashboard &&
    (dashboard.totals.events > 0 || dashboard.recentScanRuns.length > 0 || hasActiveFilter)
  );
  const shellState = useMemo(() => {
    if (loading) return 'Loading';
    if (error) return 'Protected error';
    if (hasDashboardData) return 'Ready';
    if (databaseStatus === 'database-unavailable') {
      return 'Database unavailable';
    }
    return 'Setup needed';
  }, [databaseStatus, error, hasDashboardData, loading]);

  return (
    <Shell
      activeView={activeView}
      databaseStatus={databaseStatus}
      lastRefreshedAt={lastRefreshedAt}
      loading={loading}
      onRefresh={() => void refresh()}
      onViewChange={setActiveView}
      refreshing={refreshing}
      shellState={shellState}
      version={version}
      settings={<AppearanceSettings />}
    >
      {loading ? <LoadingState /> : null}
      {!loading && error ? <ErrorState error={error} /> : null}
      {!loading && !error && !hasDashboardData ? (
        <SetupState databaseStatus={databaseStatus} />
      ) : null}
      {dashboard && hasDashboardData ? (
        <>
          <DateFilterPanel
            disabled={refreshing}
            filters={dashboard.filters}
            onApply={(filters) => void applyFilters(filters)}
          />
          <DashboardContent dashboard={dashboard} refreshing={refreshing} view={activeView} />
        </>
      ) : null}
      <div className="workspace-subscriptions" hidden={activeView !== 'overview'}>
        <SubscriptionDashboard />
      </div>
    </Shell>
  );
};
