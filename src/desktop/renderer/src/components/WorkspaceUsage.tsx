import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';

type Cost = Pick<Dashboard['totals'], 'knownEstimatedCostUsd' | 'unknownCostEvents'>;

const apiCost = (known: number | null): string =>
  known === null ? '가격 미확인' : formatUsd(known);

const ApiCostCell = ({ knownEstimatedCostUsd, unknownCostEvents }: Cost): ReactElement => (
  <td className="workspace-number">
    {apiCost(knownEstimatedCostUsd)}
    {knownEstimatedCostUsd !== null && unknownCostEvents > 0 ? (
      <span className="workspace-muted workspace-cost-note">가격 확인분</span>
    ) : null}
  </td>
);

export const UsageHeadline = ({
  totals
}: {
  readonly totals: Dashboard['totals'];
}): ReactElement => (
  <dl className="workspace-metrics" aria-label="선택 기간 사용량 요약">
    <div>
      <dt>총 토큰</dt>
      <dd>
        <strong className="workspace-metric-number">{formatCount(totals.tokens)}</strong>
        <span>토큰</span>
      </dd>
    </div>
    <div>
      <dt>API 환산 비용</dt>
      <dd>
        <strong className="workspace-metric-number">{apiCost(totals.knownEstimatedCostUsd)}</strong>
        <span className="workspace-muted">
          {totals.knownEstimatedCostUsd !== null && totals.unknownCostEvents > 0
            ? '가격 확인분 · '
            : ''}
          실제 결제액 아님
        </span>
      </dd>
    </div>
  </dl>
);

export const UsageSources = ({ dashboard }: { readonly dashboard: Dashboard }): ReactElement => (
  <section className="workspace-section" aria-label="도구별 사용 내역">
    <h3>도구별 사용 내역</h3>
    {dashboard.bySource.length === 0 ? (
      <p className="workspace-muted">선택한 기간에 도구별 사용 내역이 없습니다.</p>
    ) : (
      <table aria-label="도구별 사용량과 API 환산 비용" className="workspace-table">
        <thead>
          <tr>
            <th scope="col">도구</th>
            <th scope="col">대표 모델</th>
            <th scope="col">토큰</th>
            <th scope="col">사용 비중</th>
            <th scope="col">API 환산 비용</th>
          </tr>
        </thead>
        <tbody>
          {dashboard.bySource.map((source) => (
            <tr key={source.key}>
              <th scope="row">{formatSafeLabel(source.key)}</th>
              <td>{formatSafeLabel(source.topModel)}</td>
              <td className="workspace-number">{formatCount(source.totalTokens)}</td>
              <td className="workspace-number">
                {dashboard.totals.tokens > 0
                  ? `${((source.totalTokens / dashboard.totals.tokens) * 100).toFixed(1)}%`
                  : '—'}
              </td>
              <ApiCostCell {...source} />
            </tr>
          ))}
        </tbody>
      </table>
    )}
  </section>
);

export const DailyUsage = ({ days }: { readonly days: Dashboard['usageSeries'] }): ReactElement => (
  <section className="workspace-section" aria-label="UTC 일별 사용량">
    <h3>날짜별 사용 내역 · UTC</h3>
    {days.length === 0 ? (
      <p className="workspace-muted">선택한 기간에 일별 기록이 없습니다.</p>
    ) : (
      <table aria-label="일별 토큰과 API 환산 비용" className="workspace-table">
        <thead>
          <tr>
            <th scope="col">날짜 · UTC</th>
            <th scope="col">토큰</th>
            <th scope="col">이벤트</th>
            <th scope="col">API 환산 비용</th>
          </tr>
        </thead>
        <tbody>
          {days
            .slice()
            .reverse()
            .map((day) => (
              <tr key={day.key}>
                <th scope="row">{formatSafeLabel(day.key)}</th>
                <td className="workspace-number">{formatCount(day.tokens)}</td>
                <td className="workspace-number">{formatCount(day.events)}</td>
                <ApiCostCell {...day} />
              </tr>
            ))}
        </tbody>
      </table>
    )}
  </section>
);
