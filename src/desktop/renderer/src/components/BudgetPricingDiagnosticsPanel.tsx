import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../diagnostics.css';

type BudgetDiagnostic = Dashboard['budgetDiagnostics'][number];
type PricingDiagnostic = Dashboard['pricingDiagnostics'][number];

const formatSourceName = (value: string | null): string =>
  value === null ? 'all sourceNames' : formatSafeLabel(value);

const formatWarningCodes = (values: readonly string[]): string =>
  values.length === 0 ? 'none' : values.map(formatSafeLabel).join(', ');

const budgetStatus = {
  ok: { text: '예산 이내', tone: 'positive' },
  over: { text: '예산 초과', tone: 'error' },
  'unknown-costs-present': { text: '미확인 비용 포함', tone: 'warning' }
} as const satisfies Record<BudgetDiagnostic['status'], { text: string; tone: string }>;

const BudgetDiagnosticRow = ({ row }: { readonly row: BudgetDiagnostic }): ReactElement => {
  const showKnownSpend = row.knownSpendUsd > 0 || row.unknownCostEventCount === 0;
  return (
    <section className="detail-budget">
      <div className="detail-heading">
        <h3>
          {row.scopeKind === 'monthly_total' ? '월간 전체 예산' : formatSourceName(row.sourceName)}
        </h3>
        <span className="detail-badge" data-tone={budgetStatus[row.status].tone}>
          {budgetStatus[row.status].text}
        </span>
      </div>
      <dl className="detail-budget-amounts">
        <div>
          <dt>가격 확인분</dt>
          <dd>{showKnownSpend ? formatUsd(row.knownSpendUsd) : '가격 미확인'}</dd>
        </div>
        <div>
          <dt>예산 한도</dt>
          <dd>{formatUsd(row.thresholdUsd)}</dd>
        </div>
      </dl>
      {showKnownSpend && row.thresholdUsd > 0 ? (
        <meter
          className="detail-budget-meter"
          aria-label="예산 한도 대비 가격 확인분"
          aria-valuetext={`${formatUsd(row.knownSpendUsd)} / ${formatUsd(row.thresholdUsd)}`}
          data-tone={budgetStatus[row.status].tone}
          max={row.thresholdUsd}
          value={Math.min(row.knownSpendUsd, row.thresholdUsd)}
        />
      ) : null}
      <dl className="diagnostic-fields">
        <div>
          <dt>Period</dt>
          <dd>{`${formatSafeLabel(row.periodLabel)} ${formatSafeLabel(row.month)}`}</dd>
        </div>
        <div>
          <dt>Source name</dt>
          <dd>{formatSourceName(row.sourceName)}</dd>
        </div>
        <div>
          <dt>Unknown cost</dt>
          <dd>
            {formatCount(row.unknownCostEventCount)} events /{' '}
            <TokenCount value={row.unknownCostTokenCount} /> tokens
          </dd>
        </div>
        <div>
          <dt>Warnings</dt>
          <dd>{formatWarningCodes(row.warningCodes)}</dd>
        </div>
        <div>
          <dt>Recommended action</dt>
          <dd>{formatSafeLabel(row.recommendedAction)}</dd>
        </div>
      </dl>
    </section>
  );
};

const PricingDiagnosticRow = ({ row }: { readonly row: PricingDiagnostic }): ReactElement => (
  <tr>
    <th scope="row">{formatSafeLabel(row.model)}</th>
    <td>{formatSafeLabel(row.provider)}</td>
    <td>{formatSafeLabel(row.diagnosticStatus)}</td>
    <td>{formatSafeLabel(row.cacheStatus)}</td>
    <td>{formatSafeLabel(row.pricingSource)}</td>
    <td>{formatSafeLabel(row.pricingConfidence)}</td>
    <td>{formatSafeLabel(row.matchedKey)}</td>
    <td className="detail-number">{formatCount(row.events)}</td>
    <td className="detail-number">
      <TokenCount value={row.totalTokens} />
    </td>
    <td className="detail-number">{formatUsd(row.estimatedCostUsd)}</td>
    <td className="detail-number">{formatCount(row.unknownCostEventCount)}</td>
    <td className="detail-number">
      <TokenCount value={row.unknownCostTokenCount} />
    </td>
    <td>{formatSafeLabel(row.recommendedAction)}</td>
  </tr>
);

export const BudgetPricingDiagnosticsPanel = ({
  dashboard
}: {
  readonly dashboard: Dashboard;
}): ReactElement => {
  const diagnosticCount = dashboard.budgetDiagnostics.length + dashboard.pricingDiagnostics.length;
  return (
    <article
      className="analytics-card detail-panel"
      aria-label="Budget and pricing diagnostics panel"
    >
      <div className="detail-heading">
        <h2>비용 및 가격 진단</h2>
        <span>{`${formatCount(diagnosticCount)} diagnostics`}</span>
      </div>
      {dashboard.budgetDiagnostics.length === 0 ? (
        <p className="detail-empty">No budget thresholds configured</p>
      ) : (
        <div className="detail-budget-list">
          {dashboard.budgetDiagnostics.map((row) => (
            <BudgetDiagnosticRow key={`${row.scopeKind}-${row.sourceName ?? 'all'}`} row={row} />
          ))}
        </div>
      )}
      <h3 className="detail-table-heading">모델별 가격</h3>
      <div
        className="detail-table-scroll"
        role="region"
        aria-label="Pricing diagnostics"
        tabIndex={0}
      >
        <table className="detail-table">
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col">Provider</th>
              <th scope="col">Status</th>
              <th scope="col">Cache</th>
              <th scope="col">Pricing source</th>
              <th scope="col">Confidence</th>
              <th scope="col">Matched key</th>
              <th className="detail-number" scope="col">
                Events
              </th>
              <th className="detail-number" scope="col">
                Total tokens
              </th>
              <th className="detail-number" scope="col">
                Cost
              </th>
              <th className="detail-number" scope="col">
                Unknown events
              </th>
              <th className="detail-number" scope="col">
                Unknown tokens
              </th>
              <th scope="col">Recommended action</th>
            </tr>
          </thead>
          <tbody>
            {dashboard.pricingDiagnostics.length === 0 ? (
              <tr>
                <td colSpan={13}>No pricing diagnostics in this filtered window</td>
              </tr>
            ) : (
              dashboard.pricingDiagnostics.map((row) => (
                <PricingDiagnosticRow key={`${row.provider ?? 'unknown'}-${row.model}`} row={row} />
              ))
            )}
          </tbody>
        </table>
      </div>
    </article>
  );
};
