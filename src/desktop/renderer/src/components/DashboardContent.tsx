import type { ReactElement } from 'react';

import type { Dashboard, WorkspaceView } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { BreakdownExplorer } from './BreakdownExplorer.js';
import { BudgetPricingDiagnosticsPanel } from './BudgetPricingDiagnosticsPanel.js';
import { DiagnosticsHub } from './DiagnosticsHub.js';
import { DistributionChart } from './DistributionChart.js';
import { InsightsTrendPanel } from './InsightsTrendPanel.js';
import { LineChart } from './LineChart.js';
import { RecentScanRunsPanel } from './RecentScanRunsPanel.js';
import { SessionMetricsPanel } from './SessionMetricsPanel.js';
import { ShareReportPanel } from './ShareReportPanel.js';
import { SummaryCards } from './SummaryCards.js';
import { DailyUsage, UsageHeadline, UsageSources } from './WorkspaceUsage.js';

const distributions = [
  {
    key: 'byModel',
    label: 'Model mix',
    title: 'Model distribution chart',
    dataLabel: 'model distribution'
  },
  {
    key: 'bySourceName',
    label: 'SourceName mix',
    title: 'SourceName distribution chart',
    dataLabel: 'sourceName distribution'
  },
  {
    key: 'bySource',
    label: 'Local token mix',
    title: 'Local service token distribution',
    dataLabel: 'local service usage'
  }
] as const satisfies readonly {
  key: 'byModel' | 'bySourceName' | 'bySource';
  label: string;
  title: string;
  dataLabel: string;
}[];

const Overview = ({ dashboard }: { readonly dashboard: Dashboard }): ReactElement => (
  <>
    <UsageHeadline totals={dashboard.totals} />
    <LineChart
      emptyLabel="No usage data available"
      heading="날짜별 사용량"
      points={dashboard.usageSeries.map((point) => ({
        detail: `${formatCount(point.tokens)} tokens across ${formatCount(point.events)} events`,
        key: point.key,
        value: point.tokens
      }))}
      title="Usage over time chart"
      valueLabel="토큰 · UTC"
    />
    <UsageSources dashboard={dashboard} />
    <div className="analytics-grid">
      <SummaryCards dashboard={dashboard} />
      <InsightsTrendPanel dashboard={dashboard} />
    </div>
  </>
);

const Breakdowns = ({ dashboard }: { readonly dashboard: Dashboard }): ReactElement => (
  <>
    <UsageSources dashboard={dashboard} />
    <BreakdownExplorer dashboard={dashboard} />
    <div className="analytics-grid">
      {distributions.map(({ key, label, title, dataLabel }) => (
        <DistributionChart
          emptyLabel={`No ${dataLabel} available`}
          eyebrow={label}
          items={dashboard[key].map((item) => ({
            detail: `${formatCount(item.events)} events`,
            key: formatSafeLabel(item.key),
            value: item.totalTokens
          }))}
          key={key}
          title={title}
        />
      ))}
    </div>
  </>
);

const Daily = ({
  dashboard,
  refreshing
}: {
  readonly dashboard: Dashboard;
  readonly refreshing: boolean;
}): ReactElement => (
  <>
    <DailyUsage days={dashboard.usageSeries} />
    <LineChart
      emptyLabel="No known cost data available"
      heading="일별 API 환산 비용"
      points={dashboard.costSeries.map((point) => ({
        detail:
          point.knownEstimatedCostUsd === null
            ? `unknown cost for ${formatCount(point.unknownCostEvents)} events`
            : `${formatUsd(point.knownEstimatedCostUsd)} estimated${
                point.unknownCostEvents > 0 ? ' · 가격 확인분' : ''
              }`,
        key: point.key,
        unknown: point.knownEstimatedCostUsd === null,
        value: point.knownEstimatedCostUsd
      }))}
      title="Cost over time chart"
      valueLabel="USD · UTC"
    />
    <div className="analytics-grid">
      <ShareReportPanel disabled={refreshing} filters={dashboard.filters} />
      <RecentScanRunsPanel runs={dashboard.recentScanRuns} />
      <SessionMetricsPanel dashboard={dashboard} />
    </div>
  </>
);

type ContentProps = {
  readonly dashboard: Dashboard;
  readonly refreshing: boolean;
  readonly view: WorkspaceView;
};

const pageContent = ({ dashboard, refreshing, view }: ContentProps): ReactElement => {
  switch (view) {
    case 'overview':
      return <Overview dashboard={dashboard} />;
    case 'breakdowns':
      return <Breakdowns dashboard={dashboard} />;
    case 'daily':
      return <Daily dashboard={dashboard} refreshing={refreshing} />;
  }
};

export const DashboardContent = (props: ContentProps): ReactElement => {
  const { dashboard, view } = props;
  const isFilteredEmpty =
    dashboard.totals.events === 0 && Boolean(dashboard.filters.from || dashboard.filters.to);

  return (
    <section aria-label="로컬 사용량 분석">
      {isFilteredEmpty ? (
        <p className="workspace-empty" aria-label="Filtered empty dashboard state">
          No usage events match the current UTC date filter.
        </p>
      ) : null}
      {pageContent(props)}
      {view === 'overview' ? (
        <div className="analytics-grid">
          <DiagnosticsHub dashboard={dashboard} />
          <BudgetPricingDiagnosticsPanel dashboard={dashboard} />
        </div>
      ) : null}
    </section>
  );
};
