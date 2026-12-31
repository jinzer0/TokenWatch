import type { ReactElement } from 'react';
import { useState } from 'react';

import { AppearanceSettings } from './components/AppearanceSettings.js';
import { BreakdownExplorer } from './components/BreakdownExplorer.js';
import { DashboardContent, HealthContent, OverviewContext } from './components/DashboardContent.js';
import { DateFilterPanel } from './components/DateFilterPanel.js';
import { ShareReportPanel } from './components/ShareReportPanel.js';
import { Shell } from './components/Shell.js';
import { EmptyRange, ErrorState, LoadingState, SetupState } from './components/StateCards.js';
import { SubscriptionDashboard } from './components/SubscriptionDashboard.js';
import { TokenDisplayProvider } from './components/TokenCount.js';
import { UsageRecords } from './components/UsageRecords.js';
import { useTokenWatchDashboard } from './hooks/useTokenWatchDashboard.js';
import type { HealthView, WorkspaceView } from './types.js';

import './App.css';
import './sessionFilters.css';
import './subscriptions.css';
import './workspace.css';

const DesktopWorkspace = (): ReactElement => {
  const [activeView, setActiveView] = useState<WorkspaceView>('overview');
  const [visitedQuotas, setVisitedQuotas] = useState(false);
  const [explorer, setExplorer] = useState<{
    readonly key: number;
    readonly tool: string | null;
  } | null>(null);
  const [healthView, setHealthView] = useState<HealthView>('collection');
  const {
    applyFilters,
    error,
    lastRefreshedAt,
    loading,
    refresh,
    refreshing,
    retry,
    snapshot,
    status,
    version
  } = useTokenWatchDashboard();

  const databaseStatus = status?.database.status ?? snapshot?.status ?? 'setup-needed';
  const dashboard = snapshot?.dashboard ?? null;
  const hasActiveFilter = Boolean(dashboard?.filters.from || dashboard?.filters.to);
  const setupNeeded =
    !dashboard ||
    (dashboard.totals.events === 0 && dashboard.recentScanRuns.length === 0 && !hasActiveFilter);

  const navigate = (view: WorkspaceView): void => {
    if (view === 'quotas') setVisitedQuotas(true);
    if (view === 'breakdowns') setExplorer((previous) => previous ?? { key: 0, tool: null });
    setActiveView(view);
  };
  const inspectTool = (tool: string): void => {
    setExplorer((previous) => ({ key: (previous?.key ?? 0) + 1, tool }));
    setActiveView('breakdowns');
  };
  const showPricing = (): void => {
    setHealthView('pricing');
    navigate('health');
  };
  const showQuota = (): void => navigate('quotas');
  const refreshLocal = (): void => void refresh();

  return (
    <Shell
      activeView={activeView}
      databaseStatus={databaseStatus}
      lastRefreshedAt={lastRefreshedAt}
      loading={loading}
      onRefresh={refreshLocal}
      onViewChange={navigate}
      refreshing={refreshing}
      settings={<AppearanceSettings />}
      version={version}
    >
      {activeView !== 'quotas' ? (
        <>
          {loading ? <LoadingState /> : null}
          {error ? (
            <ErrorState error={error} hasSnapshot={dashboard !== null} onRetry={retry} />
          ) : null}
          {!loading && !error && setupNeeded && (activeView !== 'health' || !dashboard) ? (
            <SetupState
              databaseStatus={databaseStatus}
              onRefresh={refreshLocal}
              refreshing={refreshing}
            />
          ) : null}
          {dashboard && (!setupNeeded || activeView === 'health') ? (
            <>
              <DateFilterPanel
                disabled={refreshing}
                filters={dashboard.filters}
                onApply={applyFilters}
              />
              {activeView === 'health' ? (
                <HealthContent
                  dashboard={dashboard}
                  onViewChange={setHealthView}
                  view={healthView}
                />
              ) : null}
              {activeView === 'exports' ? (
                <ShareReportPanel
                  disabled={refreshing || error !== null}
                  disabledReason={
                    error && !refreshing
                      ? '현재 사용량 데이터를 확인한 뒤 파일을 저장할 수 있습니다.'
                      : undefined
                  }
                  filters={dashboard.filters}
                />
              ) : null}
              {activeView === 'daily' && dashboard.totals.events > 0 ? (
                <>
                  <div className="workspace-daily-actions">
                    <button
                      className="workspace-action"
                      onClick={() => navigate('exports')}
                      type="button"
                    >
                      보고서 저장 옵션
                    </button>
                  </div>
                  <UsageRecords dashboard={dashboard} />
                </>
              ) : null}
              {activeView === 'overview' && dashboard.totals.events > 0 ? (
                <DashboardContent
                  dashboard={dashboard}
                  onDaily={() => navigate('daily')}
                  onExplore={() => navigate('breakdowns')}
                  onPricing={showPricing}
                  onQuota={showQuota}
                  onTool={inspectTool}
                />
              ) : null}
              {dashboard.totals.events === 0 &&
              ['overview', 'daily', 'breakdowns'].includes(activeView) ? (
                <>
                  {hasActiveFilter ? (
                    <EmptyRange onReset={() => void applyFilters({})} refreshing={refreshing} />
                  ) : (
                    <SetupState
                      databaseStatus={databaseStatus}
                      onRefresh={refreshLocal}
                      refreshing={refreshing}
                    />
                  )}
                  {activeView === 'overview' ? (
                    <OverviewContext
                      dashboard={dashboard}
                      onPricing={showPricing}
                      onQuota={showQuota}
                    />
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {explorer && dashboard ? (
        <div hidden={activeView !== 'breakdowns' || dashboard.totals.events === 0}>
          <BreakdownExplorer dashboard={dashboard} initialTool={explorer.tool} key={explorer.key} />
        </div>
      ) : null}
      {visitedQuotas ? (
        <div hidden={activeView !== 'quotas'}>
          <SubscriptionDashboard headingId="workspace-title" />
        </div>
      ) : null}
    </Shell>
  );
};

export const App = (): ReactElement => (
  <TokenDisplayProvider>
    <DesktopWorkspace />
  </TokenDisplayProvider>
);
