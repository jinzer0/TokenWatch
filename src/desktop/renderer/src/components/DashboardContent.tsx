import type { ReactElement } from 'react';
import { useRef, useState } from 'react';

import type { Dashboard, HealthView } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { BudgetPricingDiagnosticsPanel } from './BudgetPricingDiagnosticsPanel.js';
import { DiagnosticsHub } from './DiagnosticsHub.js';
import { InsightsTrendPanel } from './InsightsTrendPanel.js';
import { LineChart } from './LineChart.js';
import { OverviewContext } from './OverviewContext.js';
import { LocalCalendarSummary } from './LocalCalendarSummary.js';
import { RecentScanRunsPanel } from './RecentScanRunsPanel.js';
import { SessionMetricsPanel } from './SessionMetricsPanel.js';
import { UsageHeadline, UsageSources } from './WorkspaceUsage.js';
import { TokenCount } from './TokenCount.js';
import { WorkspaceIcon } from './WorkspaceIcon.js';

export { OverviewContext } from './OverviewContext.js';

const Trend = ({
  dashboard,
  onDaily
}: {
  readonly dashboard: Dashboard;
  readonly onDaily: () => void;
}): ReactElement => {
  const [metric, setMetric] = useState<'tokens' | 'cost'>('tokens');
  const cost = metric === 'cost';

  const points = cost
    ? dashboard.costSeries.map((point) => ({
        detail:
          point.knownEstimatedCostUsd === null
            ? `가격 미확인 · 이벤트 ${formatCount(point.unknownCostEvents)}개`
            : `${formatUsd(point.knownEstimatedCostUsd, 6)}${point.unknownCostEvents > 0 ? ' · 가격 확인분' : ''}`,
        key: point.key,
        unknown: point.unknownCostEvents > 0,
        value: point.knownEstimatedCostUsd
      }))
    : dashboard.usageSeries.map((point) => ({
        detail: (
          <>
            <TokenCount value={point.tokens} /> 토큰 · 이벤트 {formatCount(point.events)}개
          </>
        ),
        key: point.key,
        value: point.tokens
      }));

  return (
    <div className="workspace-trend">
      <LineChart
        controls={
          <div className="workspace-presets" role="group" aria-label="추이 지표">
            <button aria-pressed={!cost} onClick={() => setMetric('tokens')} type="button">
              토큰
            </button>
            <button aria-pressed={cost} onClick={() => setMetric('cost')} type="button">
              API 비용
            </button>
          </div>
        }
        emptyLabel={cost ? '확인된 가격 기록이 없습니다' : '표시할 사용 기록이 없습니다'}
        heading="일별 추이"
        footer={
          <button className="workspace-link" onClick={onDaily} type="button">
            일별 기록 보기 <WorkspaceIcon name="arrow" />
          </button>
        }
        points={points}
        title={cost ? '일별 API 환산 비용 추이' : '일별 토큰 추이'}
        valueLabel={cost ? 'USD · UTC' : '토큰 · UTC'}
      />
    </div>
  );
};

export const DashboardContent = ({
  dashboard,
  onTool,
  onExplore,
  onDaily,
  onPricing,
  onQuota
}: {
  readonly dashboard: Dashboard;
  readonly onTool: (key: string) => void;
  readonly onExplore: () => void;
  readonly onDaily: () => void;
  readonly onPricing: () => void;
  readonly onQuota: () => void;
}): ReactElement => (
  <section aria-label="로컬 사용량 분석">
    <UsageHeadline totals={dashboard.totals} />
    <div className="workspace-overview-grid">
      <Trend dashboard={dashboard} onDaily={onDaily} />
      <UsageSources dashboard={dashboard} onExplore={onExplore} onTool={onTool} />
    </div>
    <OverviewContext dashboard={dashboard} onPricing={onPricing} onQuota={onQuota} />
  </section>
);

const healthViews = [
  { id: 'collection', title: '수집 상태' },
  { id: 'pricing', title: '비용·예산' },
  { id: 'sessions', title: '세션' },
  { id: 'insights', title: '추가 분석' }
] as const satisfies readonly { id: HealthView; title: string }[];

export const HealthContent = ({
  dashboard,
  view,
  onViewChange
}: {
  readonly dashboard: Dashboard;
  readonly view: HealthView;
  readonly onViewChange: (view: HealthView) => void;
}): ReactElement => {
  const controls = useRef<Partial<Record<HealthView, HTMLButtonElement | null>>>({});
  const showDetail = (nextView: HealthView): void => {
    onViewChange(nextView);
    controls.current[nextView]?.focus();
  };

  return (
    <div className="workspace-health">
      <div className="workspace-presets" role="group" aria-label="진단 종류">
        {healthViews.map(({ id, title }) => (
          <button
            aria-pressed={view === id}
            key={id}
            onClick={() => onViewChange(id)}
            ref={(button) => {
              controls.current[id] = button;
            }}
            type="button"
          >
            {title}
          </button>
        ))}
      </div>
      <div className="workspace-health-body">
        {view === 'collection' ? (
          <>
            <DiagnosticsHub dashboard={dashboard} onViewChange={showDetail} />
            <RecentScanRunsPanel runs={dashboard.recentScanRuns} />
          </>
        ) : null}
        {view === 'pricing' ? <BudgetPricingDiagnosticsPanel dashboard={dashboard} /> : null}
        {view === 'sessions' ? <SessionMetricsPanel dashboard={dashboard} /> : null}
        {view === 'insights' ? (
          <>
            <LocalCalendarSummary summary={dashboard.periodSummary} />
            <InsightsTrendPanel dashboard={dashboard} />
          </>
        ) : null}
      </div>
    </div>
  );
};
