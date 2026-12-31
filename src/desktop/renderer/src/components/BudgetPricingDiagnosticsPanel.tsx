import { useId, useState, type ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { DiagnosticCommand } from './DiagnosticCommand.js';
import { TokenCount } from './TokenCount.js';

import '../diagnostics.css';
import '../diagnosticPanels.css';

type BudgetDiagnostic = Dashboard['budgetDiagnostics'][number];
type PricingDiagnostic = Dashboard['pricingDiagnostics'][number];

const budgetStatus = {
  ok: { text: '예산 이내', tone: 'positive' },
  over: { text: '예산 한도 도달', tone: 'error' },
  'unknown-costs-present': { text: '가격 미확인 포함', tone: 'warning' }
} as const satisfies Record<BudgetDiagnostic['status'], { text: string; tone: string }>;

const budgetWarnings = {
  budget_threshold_exceeded: '예산 한도 도달',
  budget_unknown_cost_present: '가격 미확인 기록 포함'
} as const satisfies Record<BudgetDiagnostic['warningCodes'][number], string>;

const recommendedActions = {
  'review budget threshold': '예산 한도를 확인하세요.',
  'add custom price': '모델 단가를 직접 등록하세요.',
  'retry pricing lookup': '네트워크 연결과 가격 출처를 확인한 뒤 다시 조회하세요.',
  'confirm fuzzy match': '비슷한 이름으로 연결된 모델의 가격을 확인하세요.',
  'verify mapped price': '연결된 모델의 가격을 확인하세요.',
  'no action': '추가 조치 없음'
} as const satisfies Record<
  BudgetDiagnostic['recommendedAction'] | PricingDiagnostic['recommendedAction'],
  string
>;

const pricingStatus = {
  'exact-match': '정확히 일치',
  'alias-match': '모델 별칭으로 일치',
  'provider-prefix-match': '공급자 접두어로 일치',
  'cursor-override': 'Cursor 전용 기준 적용',
  'fuzzy-match': '비슷한 모델 이름으로 일치',
  unresolved: '가격을 찾지 못함',
  'negative-cache': '일치하는 가격 없음',
  'network-fallback': '가격 조회 연결 실패'
} as const satisfies Record<PricingDiagnostic['diagnosticStatus'], string>;

const cacheStatus = {
  'matched-cache': '가격 조회 결과 저장됨',
  'negative-cache': '일치 가격 없음이 저장됨',
  'network-fallback': '연결 실패로 외부 가격 조회 불가',
  'not-cached': '저장된 조회 결과 없음'
} as const satisfies Record<PricingDiagnostic['cacheStatus'], string>;

const confidenceLabels: ReadonlyMap<string, string> = new Map([
  ['exact', '정확히 일치'],
  ['alias', '별칭 일치'],
  ['provider-prefix', '공급자 접두어 일치'],
  ['cursor-override', 'Cursor 전용 기준'],
  ['fuzzy', '유사 이름 일치'],
  ['none', '일치 정보 없음']
]);

const labelOrUnknown = (value: string | null): string =>
  value === null ? '미확인' : formatSafeLabel(value);

const BudgetDiagnosticRow = ({ row }: { readonly row: BudgetDiagnostic }): ReactElement => {
  const showKnownSpend = row.knownSpendUsd > 0 || row.unknownCostEventCount === 0;
  const scope = row.scopeKind === 'monthly_total' ? '모든 도구' : labelOrUnknown(row.sourceName);
  return (
    <section className="detail-budget">
      <div className="detail-heading">
        <h4>{row.scopeKind === 'monthly_total' ? '월간 전체 예산' : scope}</h4>
        <span className="detail-badge" data-tone={budgetStatus[row.status].tone}>
          {budgetStatus[row.status].text}
        </span>
      </div>
      <dl className="detail-budget-amounts">
        <div>
          <dt>API 환산 비용 · 가격 확인분</dt>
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
      {row.unknownCostEventCount > 0 ? (
        <p className="diagnostic-cost-caption">
          가격 미확인 · 이벤트 {formatCount(row.unknownCostEventCount)}개 / 토큰{' '}
          <TokenCount value={row.unknownCostTokenCount} />
        </p>
      ) : null}
      <details className="diagnostic-summary diagnostic-budget-detail">
        <summary>예산 진단 상세</summary>
        <dl className="diagnostic-fields">
          <div>
            <dt>기간</dt>
            <dd>이번 달 ({formatSafeLabel(row.month)})</dd>
          </div>
          <div>
            <dt>적용 대상</dt>
            <dd>{scope}</dd>
          </div>
          <div>
            <dt>경고</dt>
            <dd>
              {row.warningCodes.length === 0
                ? '없음'
                : row.warningCodes.map((warning) => (
                    <span className="diagnostic-cost-warning" key={warning}>
                      {budgetWarnings[warning]} <code>{warning}</code>
                    </span>
                  ))}
            </dd>
          </div>
          <div>
            <dt>권장 조치</dt>
            <dd>{recommendedActions[row.recommendedAction]}</dd>
          </div>
        </dl>
        {row.recommendedAction === 'review budget threshold' ? (
          <DiagnosticCommand action="review-budget-threshold" label="월 예산 한도 확인" />
        ) : null}
      </details>
    </section>
  );
};

const PricingDiagnosticRow = ({ row }: { readonly row: PricingDiagnostic }): ReactElement => {
  const [expanded, setExpanded] = useState(false);
  const detailId = useId();
  const model = formatSafeLabel(row.model);

  return (
    <>
      <tr>
        <th scope="row">
          {model}
          <span className="diagnostic-cost-secondary">{labelOrUnknown(row.provider)}</span>
        </th>
        <td className="detail-number">
          <TokenCount value={row.totalTokens} />
        </td>
        <td className="detail-number diagnostic-price-amount">
          {row.estimatedCostUsd === null ? '가격 미확인' : formatUsd(row.estimatedCostUsd)}
          {row.estimatedCostUsd !== null && row.unknownCostEventCount > 0 ? (
            <span className="diagnostic-cost-secondary">가격 확인분</span>
          ) : null}
        </td>
        <td className="detail-number">
          <button
            aria-controls={detailId}
            aria-expanded={expanded}
            aria-label={`${model} 가격 상세`}
            className="workspace-link diagnostic-pricing-toggle"
            onClick={() => setExpanded(!expanded)}
            type="button"
          >
            상세
          </button>
        </td>
      </tr>
      <tr className="diagnostic-price-details" hidden={!expanded} id={detailId}>
        <td colSpan={4}>
          <dl className="diagnostic-fields">
            <div>
              <dt>가격 연결 상태</dt>
              <dd>{pricingStatus[row.diagnosticStatus]}</dd>
            </div>
            <div>
              <dt>가격 조회 기록</dt>
              <dd>{cacheStatus[row.cacheStatus]}</dd>
            </div>
            <div>
              <dt>가격 출처</dt>
              <dd>{labelOrUnknown(row.pricingSource)}</dd>
            </div>
            <div>
              <dt>일치 방식</dt>
              <dd>
                {row.pricingConfidence === null
                  ? '미확인'
                  : (confidenceLabels.get(row.pricingConfidence) ??
                    labelOrUnknown(row.pricingConfidence))}
              </dd>
            </div>
            <div>
              <dt>연결된 가격 항목</dt>
              <dd>{labelOrUnknown(row.matchedKey)}</dd>
            </div>
            <div>
              <dt>이벤트</dt>
              <dd>{formatCount(row.events)}</dd>
            </div>
            <div>
              <dt>가격 미확인 이벤트</dt>
              <dd>{formatCount(row.unknownCostEventCount)}</dd>
            </div>
            <div>
              <dt>가격 미확인 토큰</dt>
              <dd>
                <TokenCount value={row.unknownCostTokenCount} />
              </dd>
            </div>
            <div className="diagnostic-price-next">
              <dt>권장 조치</dt>
              <dd>{recommendedActions[row.recommendedAction]}</dd>
            </div>
          </dl>
          {row.recommendedAction === 'add custom price' ? (
            <DiagnosticCommand action="add-custom-price" label={`${model} 모델 단가 등록`} />
          ) : null}
        </td>
      </tr>
    </>
  );
};

export const BudgetPricingDiagnosticsPanel = ({
  dashboard
}: {
  readonly dashboard: Dashboard;
}): ReactElement => (
  <article className="analytics-card detail-panel diagnostic-costs" aria-label="비용 및 가격 진단">
    <h2>비용 및 가격 진단</h2>
    <section className="diagnostic-cost-section" aria-labelledby="diagnostic-monthly-budget">
      <h3 id="diagnostic-monthly-budget">월 예산</h3>
      <p className="diagnostic-cost-caption">
        현지 시간 기준 이번 달의 API 환산 비용을 바탕으로 경고를 표시합니다.
      </p>
      {dashboard.budgetDiagnostics.length === 0 ? (
        <div className="diagnostic-budget-empty">
          <h4>설정된 월 예산이 없습니다</h4>
          <DiagnosticCommand action="set-budget-threshold" label="월 예산 설정" />
        </div>
      ) : (
        <div className="detail-budget-list">
          {dashboard.budgetDiagnostics.map((row) => (
            <BudgetDiagnosticRow key={`${row.scopeKind}-${row.sourceName ?? 'all'}`} row={row} />
          ))}
        </div>
      )}
    </section>
    <section className="diagnostic-cost-section" aria-labelledby="diagnostic-model-pricing">
      <h3 id="diagnostic-model-pricing">모델별 가격</h3>
      <p className="diagnostic-cost-caption">
        선택한 기간의 모델별 API 환산 비용입니다. 상세에서 가격 출처와 확인이 필요한 항목을 볼 수
        있습니다.
      </p>
      {dashboard.pricingDiagnostics.length === 0 ? (
        <p className="detail-empty">선택한 기간에 표시할 모델 가격 진단이 없습니다.</p>
      ) : (
        <table
          className="detail-table diagnostic-pricing-table"
          aria-labelledby="diagnostic-model-pricing"
        >
          <thead>
            <tr>
              <th scope="col">모델 · 공급자</th>
              <th className="detail-number" scope="col">
                총 토큰
              </th>
              <th className="detail-number" scope="col">
                API 환산 비용
              </th>
              <th className="detail-number" scope="col">
                가격 상세
              </th>
            </tr>
          </thead>
          <tbody>
            {dashboard.pricingDiagnostics.map((row) => (
              <PricingDiagnosticRow key={`${row.provider ?? 'unknown'}-${row.model}`} row={row} />
            ))}
          </tbody>
        </table>
      )}
    </section>
  </article>
);
