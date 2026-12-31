import type { ReactElement } from 'react';
import { useId, useState } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../explorer.css';

const PAGE_SIZE = 10;

type DailyRecord = Dashboard['usageSeries'][number];

const formatDailyCost = (value: number, precision = 2): string => {
  const minimum = 10 ** -precision;
  return value > 0 && value < minimum
    ? `<${formatUsd(minimum, precision)}`
    : formatUsd(value, precision);
};

const DailyRecordDetail = ({
  day,
  id
}: {
  readonly day: DailyRecord;
  readonly id: string;
}): ReactElement => {
  const date = formatSafeLabel(day.key);
  const cost = day.estimatedCostUsd ?? day.knownEstimatedCostUsd;

  return (
    <aside aria-label="날짜 상세" className="usage-data-sheet usage-records-detail" id={id}>
      <div className="usage-data-heading">
        <h3 aria-live="polite">
          <time dateTime={date}>{date}</time>
        </h3>
        <span className="usage-data-count">UTC</span>
      </div>
      <div className="usage-records-detail-body">
        <dl className="usage-detail-fields" aria-label="토큰 및 이벤트">
          <div>
            <dt>총 토큰</dt>
            <dd>{formatCount(day.tokens)}</dd>
          </div>
          <div>
            <dt>입력 토큰</dt>
            <dd>{formatCount(day.inputTokens)}</dd>
          </div>
          <div>
            <dt>출력 토큰</dt>
            <dd>{formatCount(day.outputTokens)}</dd>
          </div>
          <div>
            <dt>캐시 토큰</dt>
            <dd>{formatCount(day.cachedTokens)}</dd>
          </div>
          <div>
            <dt>사용 이벤트</dt>
            <dd>{formatCount(day.events)}건</dd>
          </div>
        </dl>
        <div className="usage-detail-group">
          <dl className="usage-detail-fields usage-detail-pricing">
            <div>
              <dt>API 환산 비용</dt>
              <dd className="usage-data-cost">
                {cost === null ? (
                  <span className="usage-cost-state">가격 미확인</span>
                ) : (
                  formatDailyCost(cost, 6)
                )}
              </dd>
            </div>
          </dl>
          {cost !== null ? (
            <p className="usage-detail-note">
              {day.estimatedCostUsd === null ? '가격 확인분 · ' : null}API 가격표 기준 추정치
            </p>
          ) : null}
          {day.unknownCostEvents > 0 ? (
            <p className="usage-detail-note">
              가격 미확인 이벤트 {formatCount(day.unknownCostEvents)}건 · 토큰{' '}
              {formatCount(day.unknownCostTokens)}개
            </p>
          ) : null}
        </div>
      </div>
    </aside>
  );
};

const DailyRecordLedger = ({ days }: { readonly days: Dashboard['usageSeries'] }): ReactElement => {
  const [pageIndex, setPageIndex] = useState(0);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const detailId = useId();
  const lastPage = Math.max(0, Math.ceil(days.length / PAGE_SIZE) - 1);
  const page = Math.min(pageIndex, lastPage);
  const offset = page * PAGE_SIZE;
  const end = Math.min(offset + PAGE_SIZE, days.length);
  const visibleDays = days.slice(days.length - end, days.length - offset).reverse();
  const selectedDay = visibleDays.find((day) => day.key === selectedKey) ?? visibleDays[0];
  const peakTokens = days.reduce((peak, day) => Math.max(peak, day.tokens), 0);

  const changePage = (nextPage: number): void => {
    setPageIndex(nextPage);
    setSelectedKey(null);
  };

  return (
    <div className="usage-records-grid">
      <div className="usage-data-sheet">
        <div className="usage-data-heading">
          <h3>날짜별 사용 내역</h3>
          <div className="usage-records-meta">
            <span>막대는 기간 내 최대 총 토큰 대비</span>
            <span className="usage-data-count">{formatCount(days.length)}일</span>
          </div>
        </div>
        <table
          className="usage-data-table usage-records-table"
          aria-label="일별 토큰과 API 환산 비용"
        >
          <thead>
            <tr>
              <th scope="col">날짜 · UTC</th>
              <th scope="col">총 토큰</th>
              <th scope="col">이벤트</th>
              <th scope="col">API 환산 비용</th>
            </tr>
          </thead>
          <tbody>
            {visibleDays.map((day) => (
              <tr
                className={selectedDay?.key === day.key ? 'usage-data-selected' : undefined}
                key={day.key}
                onClick={() => setSelectedKey(day.key)}
              >
                <th scope="row">
                  <button
                    aria-controls={detailId}
                    aria-pressed={selectedDay?.key === day.key}
                    className="usage-data-row-button usage-records-date"
                    type="button"
                  >
                    <time dateTime={formatSafeLabel(day.key)}>{formatSafeLabel(day.key)}</time>
                  </button>
                </th>
                <td className="usage-data-tokens">
                  <div className="usage-records-token-quantity">
                    <span className="usage-records-bar" aria-hidden="true">
                      <span
                        className="usage-records-bar-fill"
                        style={{
                          inlineSize: `${peakTokens === 0 ? 0 : (day.tokens / peakTokens) * 100}%`
                        }}
                      />
                    </span>
                    <span>
                      <TokenCount value={day.tokens} />
                    </span>
                  </div>
                </td>
                <td className="usage-data-events">{formatCount(day.events)}</td>
                <td className="usage-data-cost">
                  {day.knownEstimatedCostUsd === null ? (
                    <span className="usage-cost-state">가격 미확인</span>
                  ) : (
                    <>
                      {formatDailyCost(day.knownEstimatedCostUsd)}
                      {day.unknownCostEvents > 0 ? (
                        <span className="usage-cost-state usage-cost-partial">가격 확인분</span>
                      ) : null}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {lastPage > 0 ? (
          <div className="usage-records-footer">
            <span className="usage-data-count" aria-live="polite">
              {formatCount(offset + 1)}–{formatCount(end)} / {formatCount(days.length)}일
            </span>
            <div className="usage-records-pages" role="group" aria-label="일별 기록 페이지">
              <button disabled={page === 0} type="button" onClick={() => changePage(page - 1)}>
                이전
              </button>
              <button
                disabled={page === lastPage}
                type="button"
                onClick={() => changePage(page + 1)}
              >
                다음
              </button>
            </div>
          </div>
        ) : null}
      </div>
      {selectedDay ? <DailyRecordDetail day={selectedDay} id={detailId} /> : null}
    </div>
  );
};

export const UsageRecords = ({ dashboard }: { readonly dashboard: Dashboard }): ReactElement => (
  <section className="workspace-section usage-records" aria-label="UTC 일별 사용량">
    {dashboard.usageSeries.length === 0 ? (
      <div className="usage-data-sheet">
        <div className="usage-data-heading">
          <h3>날짜별 사용 내역</h3>
          <span className="usage-data-count">0일</span>
        </div>
        <p className="usage-data-empty">선택한 기간에 일별 기록이 없습니다.</p>
      </div>
    ) : (
      <DailyRecordLedger
        days={dashboard.usageSeries}
        key={`${dashboard.filters.from ?? ''}:${dashboard.filters.to ?? ''}`}
      />
    )}
  </section>
);
