import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatUsd } from '../utils/formatters.js';
import { TokenCount } from './TokenCount.js';

export const LocalCalendarSummary = ({
  summary
}: {
  readonly summary: Dashboard['periodSummary'];
}): ReactElement => (
  <section className="workspace-local-calendar" aria-labelledby="local-calendar-title">
    <h3 id="local-calendar-title">오늘과 이번 주</h3>
    <p className="workspace-muted">컴퓨터의 현지 시간 기준 · 선택한 UTC 기간과 별개</p>
    <table className="workspace-table" aria-label="현지 시간 기준 사용량">
      <thead>
        <tr>
          <th scope="col">기간</th>
          <th scope="col">토큰</th>
          <th scope="col">이전 같은 구간 대비</th>
          <th scope="col">API 환산 비용</th>
        </tr>
      </thead>
      <tbody>
        {(
          [
            ['오늘', summary.day],
            ['이번 주', summary.week]
          ] as const
        ).map(([label, period]) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>
              <TokenCount value={period.tokens} />
            </td>
            <td>
              {period.changePercent === null
                ? '비교 기준 없음'
                : `${period.changePercent > 0 ? '+' : ''}${period.changePercent.toFixed(1)}%`}
            </td>
            <td>
              {period.estimatedCostUsd === null
                ? '가격 미확인'
                : formatUsd(period.estimatedCostUsd)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </section>
);
