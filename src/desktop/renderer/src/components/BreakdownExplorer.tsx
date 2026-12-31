import type { ReactElement } from 'react';
import { useId, useMemo, useState } from 'react';

import type { BreakdownSectionId, BreakdownSortState, Dashboard } from '../types.js';
import {
  DEFAULT_BREAKDOWN_SORTS,
  getBreakdownSortDirection,
  sortBreakdownRows
} from '../utils/breakdowns.js';
import { formatCount } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { BreakdownDrilldown } from './BreakdownDrilldown.js';
import { BreakdownTable } from './BreakdownTable.js';

import '../explorer.css';

const dimensions = [
  { id: 'source', rowsKey: 'bySource', title: '도구' },
  { id: 'model', rowsKey: 'byModel', title: '모델' },
  { id: 'agent', rowsKey: 'byAgent', title: '에이전트' },
  { id: 'sourceName', rowsKey: 'bySourceName', title: '도구 이름' }
] as const;

export const BreakdownExplorer = ({
  dashboard,
  initialTool
}: {
  readonly dashboard: Dashboard;
  readonly initialTool?: string | null;
}): ReactElement => {
  const [dimension, setDimension] = useState<(typeof dimensions)[number]>(
    initialTool ? dimensions[0] : dimensions[1]
  );
  const [sorts, setSorts] =
    useState<Record<BreakdownSectionId, BreakdownSortState>>(DEFAULT_BREAKDOWN_SORTS);
  const [query, setQuery] = useState('');
  const dimensionLabelId = useId();
  const [selectedKey, setSelectedKey] = useState(initialTool ?? null);
  const rows = dashboard[dimension.rowsKey];
  const sort = sorts[dimension.id];
  const term = query.trim().toLowerCase();
  const visibleRows = useMemo(
    () =>
      sortBreakdownRows(
        term ? rows.filter((row) => formatSafeLabel(row.key).toLowerCase().includes(term)) : rows,
        sort
      ),
    [rows, sort, term]
  );
  const selectedRow = visibleRows.find((row) => row.key === selectedKey) ?? visibleRows[0] ?? null;

  return (
    <section className="workspace-section usage-explorer" aria-label="도구·모델 집계">
      <div className="usage-explorer-toolbar">
        <div className="usage-explorer-group-control">
          <span className="usage-explorer-control-label" id={dimensionLabelId}>
            집계 기준
          </span>
          <div
            className="usage-explorer-dimensions"
            role="group"
            aria-labelledby={dimensionLabelId}
          >
            {dimensions.map((option) => (
              <button
                aria-pressed={option.id === dimension.id}
                key={option.id}
                type="button"
                onClick={() => {
                  if (option.id === dimension.id) return;
                  setDimension(option);
                  setSelectedKey(null);
                  setQuery('');
                }}
              >
                {option.title}
              </button>
            ))}
          </div>
        </div>
        <label className="usage-explorer-search">
          <svg aria-hidden="true" viewBox="0 0 20 20">
            <circle cx="8.5" cy="8.5" r="4.5" />
            <path d="m12 12 4 4" />
          </svg>
          <input
            aria-label="그룹 검색"
            placeholder="그룹 검색"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
        </label>
      </div>
      <div className="usage-explorer-grid">
        <div className="usage-data-sheet">
          <div className="usage-data-heading">
            <h3>{dimension.title}별 사용량</h3>
            <span className="usage-data-count" aria-live="polite">
              {formatCount(visibleRows.length)}
              {term ? ` / ${formatCount(rows.length)}` : ''}개 그룹
            </span>
          </div>
          <BreakdownTable
            emptyLabel={
              term ? '검색과 일치하는 그룹이 없습니다.' : '선택한 기간에 사용량이 없습니다.'
            }
            onSelect={(row) => setSelectedKey(row.key)}
            onSort={(column) =>
              setSorts((current) => ({
                ...current,
                [dimension.id]: {
                  column,
                  direction: getBreakdownSortDirection(current[dimension.id], column)
                }
              }))
            }
            rows={visibleRows}
            selectedRowKey={selectedRow?.key ?? null}
            sort={sort}
            title={dimension.title}
          />
        </div>
        <BreakdownDrilldown row={selectedRow} />
      </div>
    </section>
  );
};
