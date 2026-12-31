import type { ReactElement, ReactNode } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../diagnostics.css';

type Insights = Dashboard['insights'];
type CostDriverCandidate = Insights['costDriverCandidates'][number];
type RatioMetric = Insights['cards']['cacheHitRatio'];
type TrendWindow = Dashboard['trends']['windows'][number];
type TrendCard = TrendWindow['cards'][number];
type TrendRow = TrendWindow['chartRows'][number];
type TrendMetric = TrendCard['metric'];
type TrendComparison = Pick<
  TrendCard,
  'current' | 'deltaPercent' | 'direction' | 'metric' | 'previous'
>;
type TrendCost = TrendComparison['current'];

type CardTone = 'normal' | 'warning';

type InsightCard = {
  readonly detail: ReactNode;
  readonly label: string;
  readonly tone?: CardTone;
  readonly value: string;
};

const windowLabels = { '7d': '7일', '30d': '30일' } as const;
const metricLabels = { events: '사용 이벤트', tokens: '토큰', cost: 'API 추정 비용' } as const;
const categoryLabels = {
  total: '전체',
  model: '모델',
  source: '도구',
  sourceName: '도구 이름',
  project: '프로젝트'
} as const;

const ratioFormat = new Intl.NumberFormat('ko-KR', {
  maximumFractionDigits: 2,
  style: 'percent'
});
const deltaFormat = new Intl.NumberFormat('ko-KR', {
  maximumFractionDigits: 2,
  signDisplay: 'exceptZero'
});

const hasUnknownCost = ({ current, metric, previous }: TrendComparison): boolean =>
  metric === 'cost' && (current.unknownCostEvents > 0 || previous.unknownCostEvents > 0);

const formatChange = (comparison: TrendComparison): string => {
  if (hasUnknownCost(comparison)) return '비교 불가';
  const { deltaPercent, direction } = comparison;
  if (direction === 'flat') return '변화 없음';
  // The service sends percentage values; ratios like cache hit rate are fractions.
  if (deltaPercent !== null) return `${deltaFormat.format(deltaPercent)}%`;
  return direction === 'new' ? '신규' : '비교 불가';
};

const formatInsightCost = (value: number): string =>
  formatUsd(value, value > 0 && value < 0.01 ? 6 : 2);

const formatTrendCost = ({ estimatedCostUsd, unknownCostEvents }: TrendCost): string => {
  if (unknownCostEvents > 0) return '가격 미확인';
  return estimatedCostUsd === null ? '기록 없음' : formatInsightCost(estimatedCostUsd);
};

const formatMetricValue = ({ current, metric, previous }: TrendComparison): ReactNode => {
  switch (metric) {
    case 'events':
      return `현재 ${formatCount(current.events)} · 이전 ${formatCount(previous.events)}`;
    case 'tokens':
      return (
        <>
          현재 <TokenCount value={current.tokens} /> · 이전 <TokenCount value={previous.tokens} />
        </>
      );
    case 'cost':
      return `현재 ${formatTrendCost(current)} · 이전 ${formatTrendCost(previous)}`;
  }
};

const formatRatio = (metric: RatioMetric): string =>
  metric.value === null ? '데이터 부족' : ratioFormat.format(metric.value);

const unknownPricingCard = ({
  knownEstimatedCostUsd,
  unknownCostEvents,
  unknownCostTokens,
  unknownTokenShare
}: Insights['cards']['unknownPricingImpact']): InsightCard => {
  const share =
    unknownTokenShare > 0 && unknownTokenShare < 0.0001
      ? '<0.01%'
      : ratioFormat.format(unknownTokenShare);
  return {
    label: '가격 미확인 사용량',
    value: `${formatCount(unknownCostEvents)}건`,
    detail: (
      <>
        <TokenCount value={unknownCostTokens} /> 토큰
        {unknownCostTokens > 0 ? ` · 전체 토큰의 ${share}` : null}
        {knownEstimatedCostUsd === null
          ? null
          : ` · 가격 확인분 추정 비용 ${formatInsightCost(knownEstimatedCostUsd)}`}
      </>
    ),
    tone: unknownCostEvents > 0 ? 'warning' : 'normal'
  };
};

const costDriverCard = (candidate: CostDriverCandidate | null): InsightCard => {
  if (candidate === null) {
    return {
      label: '주요 비용 요인',
      value: '집계된 비용 요인 없음',
      detail: null
    };
  }

  return {
    label: '주요 비용 요인',
    value: formatSafeLabel(candidate.label),
    detail:
      candidate.knownCostUsd === null
        ? '가격 미확인 · 관찰 대상'
        : `추정 비용 ${formatInsightCost(candidate.knownCostUsd)} · ${candidate.spendDriverCandidate ? '비용 비중 높음' : '관찰 대상'}`,
    tone:
      candidate.pricingStatus === 'unknown' || candidate.spendDriverCandidate ? 'warning' : 'normal'
  };
};

const insightCards = (insights: Insights): readonly InsightCard[] => [
  {
    label: '캐시 적중률',
    value: formatRatio(insights.cards.cacheHitRatio),
    detail: (
      <>
        캐시 <TokenCount value={insights.cards.totals.cachedTokens} /> 토큰
      </>
    )
  },
  unknownPricingCard(insights.cards.unknownPricingImpact),
  costDriverCard(insights.costDriverCandidates[0] ?? null)
];

const trendCards = (windows: readonly TrendWindow[]): readonly TrendCard[] =>
  windows.flatMap((window) => window.cards);

const trendRows = (windows: readonly TrendWindow[]): readonly TrendRow[] =>
  windows.flatMap((window) => window.chartRows).slice(0, 4);

const metricLabel = (window: TrendCard['window'], metric: TrendMetric): string =>
  `${windowLabels[window]} ${metricLabels[metric]}`;

const SummaryTile = ({ detail, label, tone = 'normal', value }: InsightCard): ReactElement => (
  <div>
    <dt>{label}</dt>
    <dd data-tone={tone}>{value}</dd>
    {detail === null ? null : <dd className="detail-metric-caption">{detail}</dd>}
  </div>
);

const TrendTile = ({ card }: { readonly card: TrendCard }): ReactElement => (
  <div>
    <dt>{metricLabel(card.window, card.metric)}</dt>
    <dd data-tone={card.direction === 'unknown' || hasUnknownCost(card) ? 'warning' : 'neutral'}>
      {formatChange(card)}
    </dd>
    <dd className="detail-metric-caption">{formatMetricValue(card)}</dd>
  </div>
);

const TrendRowSummary = ({ row }: { readonly row: TrendRow }): ReactElement => (
  <tr>
    <th scope="row">{row.category === 'total' ? '전체 사용량' : formatSafeLabel(row.label)}</th>
    <td>{categoryLabels[row.category]}</td>
    <td>{metricLabels[row.metric]}</td>
    <td>{formatChange(row)}</td>
    <td>{formatMetricValue(row)}</td>
  </tr>
);

export const InsightsTrendPanel = ({
  dashboard
}: {
  readonly dashboard: Dashboard;
}): ReactElement => {
  const cards = trendCards(dashboard.trends.windows);
  const rows = trendRows(dashboard.trends.windows);

  return (
    <article className="analytics-card detail-panel" aria-label="Insights and trends panel">
      <div className="detail-heading">
        <h2>사용 패턴과 기간 비교</h2>
        <span>최근 {windowLabels[dashboard.insights.window]} 중 선택 UTC 기간에 포함된 기록</span>
      </div>
      <dl className="detail-metrics detail-metrics-insights">
        {insightCards(dashboard.insights).map((card) => (
          <SummaryTile
            detail={card.detail}
            key={card.label}
            label={card.label}
            tone={card.tone}
            value={card.value}
          />
        ))}
      </dl>
      <section className="detail-subsection">
        <div className="detail-heading">
          <h3>기간 비교</h3>
          <span>전체 기록 기준</span>
        </div>
        {cards.length > 0 ? (
          <>
            <p className="workspace-muted">
              선택 UTC 기간과 별개로 최근 7일·30일을 각각 바로 이전의 같은 길이 기간과 비교합니다.
              증감률은 (현재 − 이전) ÷ 이전 × 100입니다.
            </p>
            <dl className="detail-metrics detail-metrics-insights">
              {cards.map((card) => (
                <TrendTile key={`${card.window}-${card.metric}`} card={card} />
              ))}
            </dl>
          </>
        ) : (
          <p className="detail-empty">비교할 기간 데이터가 없습니다.</p>
        )}
      </section>
      {rows.length > 0 ? (
        <div
          className="detail-table-scroll"
          role="region"
          tabIndex={0}
          aria-label="기간 비교 세부 기록"
        >
          <table className="detail-table">
            <thead>
              <tr>
                <th scope="col">집계 항목</th>
                <th scope="col">분류</th>
                <th scope="col">지표</th>
                <th scope="col">증감률</th>
                <th scope="col">기간별 값</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <TrendRowSummary key={`${row.category}-${row.metric}-${row.label}`} row={row} />
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </article>
  );
};
