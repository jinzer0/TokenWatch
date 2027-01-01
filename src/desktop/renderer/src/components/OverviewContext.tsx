import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';
import '../overviewContext.css';

const budgetLabels = {
  ok: '예산 이내',
  over: '예산 도달 또는 초과',
  'unknown-costs-present': '비용 일부 미확인'
} as const;

const percentFormat = new Intl.NumberFormat('ko-KR', {
  maximumFractionDigits: 1,
  style: 'percent'
});

const smallUsdFormat = new Intl.NumberFormat('en-US', {
  currency: 'USD',
  maximumFractionDigits: 6,
  style: 'currency'
});

const formatBudgetAmount = (amount: number): string =>
  amount > 0 && amount < 0.01 ? smallUsdFormat.format(amount) : formatUsd(amount);

const BudgetProgress = ({
  budget
}: {
  readonly budget: Dashboard['budgetDiagnostics'][number];
}): ReactElement => {
  const { knownSpendUsd, status, thresholdUsd, unknownCostEventCount } = budget;
  const incomplete = unknownCostEventCount > 0;
  const unconfirmed = incomplete && knownSpendUsd === 0;
  const usage = thresholdUsd > 0 && !unconfirmed ? knownSpendUsd / thresholdUsd : null;
  const rounded = usage === null ? null : percentFormat.format(usage);
  const percent = usage !== null && usage < 1 && rounded === '100%' ? '<100%' : rounded;

  return (
    <div className="overview-budget-progress" data-status={status}>
      <div className="overview-budget-numbers">
        <p className="overview-budget-amount">
          {incomplete && !unconfirmed ? <span>가격 확인분 </span> : null}
          <strong>{unconfirmed ? '가격 미확인' : formatBudgetAmount(knownSpendUsd)}</strong>
          <span>
            {unconfirmed ? ' · 월 한도 ' : ' / '}
            {formatBudgetAmount(thresholdUsd)}
          </span>
        </p>
        {percent === null ? null : <span className="overview-budget-percent">{percent}</span>}
      </div>
      {usage === null ? null : (
        <meter
          aria-label="가격 확인분 기준 월 예산 사용률"
          aria-valuetext={`${percent} · ${budgetLabels[status]}`}
          className="overview-budget-meter"
          max={1}
          min={0}
          value={Math.min(usage, 1)}
        />
      )}
      <p className="overview-budget-coverage">
        {unconfirmed ? null : (
          <span className="overview-budget-status">{budgetLabels[status]}</span>
        )}
        {incomplete
          ? `${unconfirmed ? '' : ' · '}가격 미확인 ${formatCount(unknownCostEventCount)}건`
          : null}
      </p>
    </div>
  );
};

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
  const { day, week } = dashboard.periodSummary;

  return (
    <aside className="overview-context" aria-label="현지 사용량과 예산">
      <section>
        <div className="overview-context-heading">
          <h3>오늘과 이번 주</h3>
          <span>현지 시간</span>
        </div>
        <dl className="overview-local-tokens">
          {(
            [
              ['오늘', day.tokens],
              ['이번 주', week.tokens]
            ] as const
          ).map(([label, tokens]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <strong>
                  <TokenCount value={tokens} />
                </strong>{' '}
                <span>토큰</span>
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <div className="overview-context-heading">
          <h3>이번 달 API 예산</h3>
          <span>{budget ? `${formatSafeLabel(budget.month)} · 현지 시간` : '현지 시간'}</span>
        </div>
        {budget ? (
          <BudgetProgress budget={budget} />
        ) : (
          <p className="overview-budget-coverage">
            {dashboard.budgetDiagnostics.length > 0
              ? '도구별 예산이 설정되어 있습니다.'
              : '설정한 예산이 없습니다.'}
          </p>
        )}
        <div className="overview-context-actions">
          <button onClick={onPricing} type="button">
            비용·예산 세부 정보
          </button>
          <button onClick={onQuota} type="button">
            구독 한도 보기
          </button>
        </div>
      </section>
    </aside>
  );
};
