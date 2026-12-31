import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

export const UsageHeadline = ({
  totals
}: {
  readonly totals: Dashboard['totals'];
}): ReactElement => (
  <dl className="workspace-metrics" aria-label="선택 기간 사용량 요약">
    <div>
      <dt>총 토큰</dt>
      <dd>
        <strong>
          <TokenCount value={totals.tokens} />
        </strong>
      </dd>
      <dd className="workspace-muted">
        입력 <TokenCount value={totals.inputTokens} /> · 출력{' '}
        <TokenCount value={totals.outputTokens} />
      </dd>
    </div>
    <div>
      <dt>API 환산 비용</dt>
      <dd>
        <strong
          className={totals.knownEstimatedCostUsd === null ? 'workspace-metric-unknown' : undefined}
        >
          {totals.knownEstimatedCostUsd === null
            ? '가격 미확인'
            : formatUsd(totals.knownEstimatedCostUsd)}
        </strong>
      </dd>
      <dd className="workspace-muted">
        {totals.knownEstimatedCostUsd !== null && totals.unknownCostEvents > 0
          ? '가격 확인분 · '
          : ''}
        API 가격표 기준 추정치
      </dd>
    </div>
    <div>
      <dt>사용 이벤트</dt>
      <dd>
        <strong>{formatCount(totals.events)}</strong>
      </dd>
      <dd className="workspace-muted">
        도구 {formatCount(totals.sources)}개 · 모델 {formatCount(totals.models)}개
      </dd>
    </div>
  </dl>
);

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
    <section className="workspace-section workspace-top-tools" aria-labelledby="top-tools-title">
      <div className="workspace-section-heading">
        <h3 id="top-tools-title">도구별 사용량</h3>
        <button className="workspace-link" onClick={onExplore} type="button">
          전체 도구·모델 보기 <span aria-hidden="true">→</span>
        </button>
      </div>
      {tools.length === 0 ? (
        <p className="workspace-muted">선택한 기간에 도구별 기록이 없습니다.</p>
      ) : (
        <table className="workspace-table" aria-label="도구별 사용량과 API 환산 비용">
          <thead>
            <tr>
              <th scope="col">도구</th>
              <th scope="col">토큰</th>
              <th scope="col">사용 비중</th>
              <th scope="col">API 환산 비용</th>
            </tr>
          </thead>
          <tbody>
            {tools.map((tool) => {
              const percent =
                dashboard.totals.tokens > 0
                  ? (100 * tool.totalTokens) / dashboard.totals.tokens
                  : null;
              return (
                <tr key={tool.key}>
                  <th scope="row">
                    <button
                      className="workspace-tool-button"
                      onClick={() => onTool(tool.key)}
                      type="button"
                    >
                      {formatSafeLabel(tool.key)} <span aria-hidden="true">↗</span>
                    </button>
                  </th>
                  <td>
                    <TokenCount value={tool.totalTokens} />
                  </td>
                  <td>
                    <div className="workspace-share">
                      {percent === null ? (
                        '—'
                      ) : (
                        <>
                          <span className="workspace-share-track" aria-hidden="true">
                            <span style={{ width: `${Math.min(100, percent)}%` }} />
                          </span>
                          <span>{percent.toFixed(1)}%</span>
                        </>
                      )}
                    </div>
                  </td>
                  <td>
                    {tool.knownEstimatedCostUsd === null
                      ? '가격 미확인'
                      : formatUsd(tool.knownEstimatedCostUsd)}
                    {tool.knownEstimatedCostUsd !== null && tool.unknownCostEvents > 0 ? (
                      <span className="workspace-muted workspace-cost-note">가격 확인분</span>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
};
