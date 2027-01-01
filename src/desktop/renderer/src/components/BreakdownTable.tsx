import type { ReactElement } from 'react';

import type { BreakdownRow, BreakdownSortKey, BreakdownSortState } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

type BreakdownTableProps = {
  readonly emptyLabel: string;
  readonly onSelect: (row: BreakdownRow) => void;
  readonly onSort: (column: BreakdownSortKey) => void;
  readonly rows: readonly BreakdownRow[];
  readonly selectedRowKey: string | null;
  readonly sort: BreakdownSortState;
  readonly title: string;
};

const columns = [
  { key: 'label', label: '그룹' },
  { key: 'totalTokens', label: '총 토큰' },
  { key: 'events', label: '이벤트' },
  { key: 'knownEstimatedCostUsd', label: 'API 환산 비용' }
] as const satisfies readonly { key: BreakdownSortKey; label: string }[];

export const BreakdownTable = ({
  emptyLabel,
  onSelect,
  onSort,
  rows,
  selectedRowKey,
  sort,
  title
}: BreakdownTableProps): ReactElement => (
  <div className="usage-explorer-table-wrap" key={title}>
    <table className="usage-data-table usage-explorer-table" aria-label={`${title} 집계`}>
      <thead>
        <tr>
          {columns.map((column) => {
            const active = sort.column === column.key;
            return (
              <th
                key={column.key}
                aria-sort={
                  active ? (sort.direction === 'asc' ? 'ascending' : 'descending') : undefined
                }
                scope="col"
              >
                <button
                  className="usage-sort-button"
                  type="button"
                  aria-label={`${column.label} 기준 정렬`}
                  onClick={() => onSort(column.key)}
                >
                  <span>{column.label}</span>
                  <svg aria-hidden="true" viewBox="0 0 12 12">
                    <path
                      d={
                        active
                          ? sort.direction === 'asc'
                            ? 'M6 9V3m-3 3 3-3 3 3'
                            : 'M6 3v6m-3-3 3 3 3-3'
                          : 'm4 4 2-2 2 2m-4 4 2 2 2-2'
                      }
                    />
                  </svg>
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>
        {rows.length === 0 ? (
          <tr>
            <td className="usage-data-empty" colSpan={columns.length}>
              {emptyLabel}
            </td>
          </tr>
        ) : null}
        {rows.map((row) => {
          const label = formatSafeLabel(row.key);
          const selected = selectedRowKey === row.key;
          return (
            <tr className={selected ? 'usage-data-selected' : undefined} key={row.key}>
              <th scope="row">
                <button
                  className="usage-data-row-button"
                  type="button"
                  aria-label={`${label} 상세 보기`}
                  aria-pressed={selected}
                  onClick={() => onSelect(row)}
                >
                  {label}
                </button>
              </th>
              <td className="usage-data-tokens">
                <TokenCount value={row.totalTokens} />
              </td>
              <td className="usage-data-events">{formatCount(row.events)}</td>
              <td className="usage-data-cost">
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
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
