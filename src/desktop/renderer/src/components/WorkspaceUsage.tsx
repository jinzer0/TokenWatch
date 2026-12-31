import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../overviewMetrics.css';

export const UsageHeadline = ({
  totals
}: {
  readonly totals: Dashboard['totals'];
}): ReactElement => {
  const knownCost = totals.knownEstimatedCostUsd;
  const hasUnknownPricing = totals.unknownCostEvents > 0;

  return (
    <dl className="overview-metrics" aria-label="선택 기간 사용량 요약">
      <div className="overview-metric overview-metric-tokens">
        <dt>총 토큰</dt>
        <dd className="overview-metric-value">
          <TokenCount value={totals.tokens} />
        </dd>
        <dd className="overview-metric-detail overview-token-counts">
          <span>
            입력{' '}
            <strong>
              <TokenCount value={totals.inputTokens} />
            </strong>
          </span>
          <span>
            출력{' '}
            <strong>
              <TokenCount value={totals.outputTokens} />
            </strong>
          </span>
        </dd>
      </div>
      <div className="overview-metric overview-metric-cost">
        <dt>API 환산 비용</dt>
        <dd className="overview-metric-value" data-unpriced={knownCost === null}>
          {knownCost === null ? '가격 미확인' : formatUsd(knownCost)}
        </dd>
        <dd className="overview-metric-detail">
          {knownCost !== null && hasUnknownPricing ? '가격 확인분 · ' : ''}
          API 가격표 기준 추정치
          {hasUnknownPricing ? (
            <span className="overview-metric-coverage">
              미확인 이벤트 {formatCount(totals.unknownCostEvents)}건 · 토큰{' '}
              <TokenCount value={totals.unknownCostTokens} />
            </span>
          ) : null}
        </dd>
      </div>
      <div className="overview-metric overview-metric-events">
        <dt>사용 이벤트</dt>
        <dd className="overview-metric-value">{formatCount(totals.events)}</dd>
        <dd className="overview-metric-detail">
          도구 {formatCount(totals.sources)}개 · 모델 {formatCount(totals.models)}개
        </dd>
      </div>
    </dl>
  );
};

export const UsageSources = ({
  dashboard,
  onTool,
  onExplore
}: {
  readonly dashboard: Dashboard;
  readonly onTool: (key: string) => void;
  readonly onExplore: () => void;
}): ReactElement => {
  const tools = dashboard.bySource.slice(0, 5);

  return (
    <section className="overview-tools" aria-labelledby="top-tools-title">
      <h3 id="top-tools-title">도구별 사용량</h3>
      {tools.length === 0 ? (
        <p className="overview-tools-empty">선택한 기간에 도구별 기록이 없습니다.</p>
      ) : (
        <table className="overview-tools-table" aria-label="도구별 사용량과 API 환산 비용">
          <thead>
            <tr>
              <th scope="col">도구 · 토큰 비중</th>
              <th scope="col">토큰 · API 비용</th>
            </tr>
          </thead>
          <tbody>
            {tools.map((tool) => {
              const share =
                dashboard.totals.tokens === 0
                  ? null
                  : Math.min(100, (100 * tool.totalTokens) / dashboard.totals.tokens);
              const knownCost = tool.knownEstimatedCostUsd;
              return (
                <tr key={tool.key}>
                  <th scope="row">
                    <button
                      className="overview-tool-button"
                      onClick={() => onTool(tool.key)}
                      type="button"
                    >
                      {formatSafeLabel(tool.key)}
                      <svg aria-hidden="true" viewBox="0 0 16 16">
                        <path d="M6 4.5h5.5V10m0-5.5-7 7" />
                      </svg>
                    </button>
                    {share !== null ? (
                      <span className="overview-tool-share">
                        <span className="overview-tool-track" aria-hidden="true">
                          <span style={{ inlineSize: `${share}%` }} />
                        </span>
                        <span className="overview-tool-share-value">
                          {share > 0 && share < 0.1 ? '<0.1%' : `${share.toFixed(1)}%`}
                        </span>
                      </span>
                    ) : null}
                  </th>
                  <td>
                    <strong className="overview-tool-count">
                      <TokenCount value={tool.totalTokens} />
                    </strong>
                    <span className="overview-tool-cost">
                      {knownCost === null ? '가격 미확인' : formatUsd(knownCost)}
                      {knownCost !== null && tool.unknownCostEvents > 0 ? ' · 가격 확인분' : ''}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <button className="overview-tools-link" onClick={onExplore} type="button">
        전체 도구·모델 보기
        <svg aria-hidden="true" viewBox="0 0 16 16">
          <path d="M3.5 8h9m-3.5-3.5L12.5 8 9 11.5" />
        </svg>
      </button>
    </section>
  );
};
