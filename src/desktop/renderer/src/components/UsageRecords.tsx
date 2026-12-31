import type { ReactElement } from 'react';
import { useState } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../explorer.css';

const PAGE_SIZE = 10;

const DailyRecordTable = ({ days }: { readonly days: Dashboard['usageSeries'] }): ReactElement => {
  const [pageIndex, setPageIndex] = useState(0);
  const lastPage = Math.max(0, Math.ceil(days.length / PAGE_SIZE) - 1);
  const page = Math.min(pageIndex, lastPage);
  const offset = page * PAGE_SIZE;
  const end = Math.min(offset + PAGE_SIZE, days.length);
  const visibleDays = days.slice(days.length - end, days.length - offset).reverse();
  const peakTokens = days.reduce((peak, day) => Math.max(peak, day.tokens), 0);

  return (
    <>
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
            <tr key={day.key}>
              <th scope="row">{formatSafeLabel(day.key)}</th>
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
                    {formatUsd(day.knownEstimatedCostUsd)}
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
            <button disabled={page === 0} type="button" onClick={() => setPageIndex(page - 1)}>
              이전
            </button>
            <button
              disabled={page === lastPage}
              type="button"
              onClick={() => setPageIndex(page + 1)}
            >
              다음
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
};

export const UsageRecords = ({ dashboard }: { readonly dashboard: Dashboard }): ReactElement => (
  <section className="workspace-section usage-records" aria-label="UTC 일별 사용량">
    <div className="usage-data-sheet">
      <div className="usage-data-heading">
        <h3>날짜별 사용 내역</h3>
        <div className="usage-records-meta">
          {dashboard.usageSeries.length > 0 ? <span>막대는 기간 내 최대 총 토큰 대비</span> : null}
          <span className="usage-data-count">{formatCount(dashboard.usageSeries.length)}일</span>
        </div>
      </div>
      {dashboard.usageSeries.length === 0 ? (
        <p className="usage-data-empty">선택한 기간에 일별 기록이 없습니다.</p>
      ) : (
        <DailyRecordTable
          days={dashboard.usageSeries}
          key={`${dashboard.filters.from ?? ''}:${dashboard.filters.to ?? ''}`}
        />
      )}
    </div>
  </section>
);
