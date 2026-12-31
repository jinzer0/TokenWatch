import type { ReactElement } from 'react';
import { useState } from 'react';

import type { Dashboard, HealthView } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { BudgetPricingDiagnosticsPanel } from './BudgetPricingDiagnosticsPanel.js';
import { DiagnosticsHub } from './DiagnosticsHub.js';
import { InsightsTrendPanel } from './InsightsTrendPanel.js';
import { LineChart } from './LineChart.js';
import { LocalCalendarSummary } from './LocalCalendarSummary.js';
import { RecentScanRunsPanel } from './RecentScanRunsPanel.js';
import { SessionMetricsPanel } from './SessionMetricsPanel.js';
import { UsageHeadline, UsageSources } from './WorkspaceUsage.js';
import { TokenCount } from './TokenCount.js';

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
            : `${formatUsd(point.knownEstimatedCostUsd)}${point.unknownCostEvents > 0 ? ' · 가격 확인분' : ''}`,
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
        points={points}
        title={cost ? '일별 API 환산 비용 추이' : '일별 토큰 추이'}
        valueLabel={cost ? 'USD · UTC' : '토큰 · UTC'}
      />
      <button className="workspace-link" onClick={onDaily} type="button">
        일별 기록 보기 <span aria-hidden="true">→</span>
      </button>
    </div>
  );
};

const budgetLabels = {
  ok: '예산 이내',
  over: '예산 초과',
  'unknown-costs-present': '미확인 비용 포함'
} as const;

export const OverviewContext = ({
  dashboard,
  onPricing,
  onQuota
}: {
  readonly dashboard: Dashboard;
  readonly onPricing: () => void;
  readonly onQuota: () => void;
}): ReactElement => {
  const budget = dashboard.budgetDiagnostics.find(({ scopeKind }) => scopeKind === 'monthly_total');
  return (
    <aside className="workspace-overview-context" aria-label="현지 사용량과 예산">
      <section>
        <div className="workspace-section-heading">
          <h3>오늘과 이번 주</h3>
          <span className="workspace-muted">현지 시간</span>
        </div>
        <dl className="workspace-calendar-compact">
          <div>
            <dt>오늘</dt>
            <dd>
              <TokenCount value={dashboard.periodSummary.day.tokens} /> 토큰
            </dd>
          </div>
          <div>
            <dt>이번 주</dt>
            <dd>
              <TokenCount value={dashboard.periodSummary.week.tokens} /> 토큰
            </dd>
          </div>
        </dl>
      </section>
      <section>
        <div className="workspace-section-heading">
          <h3>이번 달 API 예산</h3>
          {budget ? <span className="workspace-muted">{formatSafeLabel(budget.month)}</span> : null}
        </div>
        {budget ? (
          <>
            <p className="workspace-budget-amount">
              <strong>{formatUsd(budget.knownSpendUsd)}</strong> / {formatUsd(budget.thresholdUsd)}
            </p>
            <p className="workspace-muted">
              {budgetLabels[budget.status]}
              {budget.unknownCostEventCount > 0 ? ' · 가격 확인분 기준' : ''}
            </p>
          </>
        ) : (
          <p className="workspace-muted">
            {dashboard.budgetDiagnostics.length > 0
              ? '도구별 예산을 확인할 수 있습니다.'
              : '설정한 예산이 없습니다.'}
          </p>
        )}
        <button className="workspace-link" onClick={onPricing} type="button">
          비용·예산 세부 정보 <span aria-hidden="true">→</span>
        </button>
      </section>
      <button className="workspace-link" onClick={onQuota} type="button">
        구독 한도 보기 <span aria-hidden="true">→</span>
      </button>
    </aside>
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
      <OverviewContext dashboard={dashboard} onPricing={onPricing} onQuota={onQuota} />
    </div>
    <UsageSources dashboard={dashboard} onExplore={onExplore} onTool={onTool} />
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
}): ReactElement => (
  <div className="workspace-health">
    <div className="workspace-presets" role="group" aria-label="진단 종류">
      {healthViews.map(({ id, title }) => (
        <button aria-pressed={view === id} key={id} onClick={() => onViewChange(id)} type="button">
          {title}
        </button>
      ))}
    </div>
    <div className="workspace-health-body">
      {view === 'collection' ? (
        <>
          <DiagnosticsHub dashboard={dashboard} />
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
