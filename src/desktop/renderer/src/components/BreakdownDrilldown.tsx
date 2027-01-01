import type { ReactElement } from 'react';

import type { BreakdownRow } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

export const BreakdownDrilldown = ({
  row
}: {
  readonly row: BreakdownRow | null;
}): ReactElement => (
  <aside className="usage-explorer-detail" aria-label="그룹 상세">
    <div className="usage-data-heading">
      <h3>그룹 상세</h3>
    </div>
    {row ? (
      <div className="usage-explorer-detail-body">
        <h4>{formatSafeLabel(row.key)}</h4>
        <dl className="usage-detail-summary">
          <div>
            <dt>총 토큰</dt>
            <dd>
              <TokenCount value={row.totalTokens} />
            </dd>
          </div>
          <div>
            <dt>이벤트</dt>
            <dd>{formatCount(row.events)}</dd>
          </div>
        </dl>
        <div className="usage-detail-sections">
          <div className="usage-detail-group">
            <h5>토큰 내역</h5>
            <dl className="usage-detail-fields">
              <div>
                <dt>입력 토큰</dt>
                <dd>
                  <TokenCount value={row.inputTokens} />
                </dd>
              </div>
              <div>
                <dt>출력 토큰</dt>
                <dd>
                  <TokenCount value={row.outputTokens} />
                </dd>
              </div>
              <div>
                <dt>캐시 토큰</dt>
                <dd>
                  <TokenCount value={row.cachedTokens} />
                </dd>
              </div>
              <div>
                <dt>추론 토큰</dt>
                <dd>
                  <TokenCount value={row.reasoningTokens} />
                </dd>
              </div>
            </dl>
            <p className="usage-detail-note">
              캐시·추론 토큰은 도구에 따라 총 토큰에 포함될 수 있습니다.
            </p>
          </div>
          <div className="usage-detail-group">
            <dl className="usage-detail-fields usage-detail-pricing">
              <div>
                <dt>API 환산 비용</dt>
                <dd className="usage-data-cost">
                  {row.knownEstimatedCostUsd === null ? (
                    <span className="usage-cost-state">가격 미확인</span>
                  ) : (
                    <>
                      {formatUsd(row.knownEstimatedCostUsd)}
                      {row.unknownCostEvents > 0 ? (
                        <span className="usage-cost-state usage-cost-partial">가격 확인분</span>
                      ) : null}
                    </>
                  )}
                </dd>
              </div>
            </dl>
            {row.unknownCostEvents > 0 ? (
              <p className="usage-detail-note">
                가격 미확인 · 이벤트 {formatCount(row.unknownCostEvents)}건 · 토큰{' '}
                <TokenCount value={row.unknownCostTokens} />개
              </p>
            ) : null}
            <dl className="usage-detail-fields usage-detail-related">
              <div>
                <dt>대표 모델</dt>
                <dd>{formatSafeLabel(row.topModel)}</dd>
              </div>
              <div>
                <dt>대표 에이전트</dt>
                <dd>{formatSafeLabel(row.topAgent)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    ) : (
      <p className="usage-data-empty">상세를 표시할 그룹이 없습니다.</p>
    )}
  </aside>
);
