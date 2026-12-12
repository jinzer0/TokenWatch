import type { ReactElement } from 'react';
import { useState } from 'react';

import type {
  BreakdownSection,
  BreakdownSectionId,
  BreakdownSortState,
  Dashboard,
  SelectedBreakdown
} from '../types.js';
import {
  DEFAULT_BREAKDOWN_SORTS,
  getBreakdownSortDirection,
  sortBreakdownRows
} from '../utils/breakdowns.js';
import { BreakdownDrilldown } from './BreakdownDrilldown.js';
import { BreakdownTable } from './BreakdownTable.js';

export const BreakdownExplorer = ({
  dashboard
}: {
  readonly dashboard: Dashboard;
}): ReactElement => {
  const [sorts, setSorts] =
    useState<Record<BreakdownSectionId, BreakdownSortState>>(DEFAULT_BREAKDOWN_SORTS);
  const [selection, setSelection] = useState<SelectedBreakdown>(null);
  const sections: BreakdownSection[] = [
    { id: 'model', rows: dashboard.byModel, title: 'By Model' },
    { id: 'agent', rows: dashboard.byAgent, title: 'By Agent' },
    { id: 'source', rows: dashboard.bySource, title: 'By Source' },
    {
      id: 'sourceName',
      rows: dashboard.bySourceName,
      title: 'By Source Name'
    }
  ];
  const selectedSection = sections.find((section) => section.id === selection?.sectionId);
  const selectedRow = selectedSection?.rows.find((row) => row.key === selection?.rowKey) ?? null;

  return (
    <section
      className="workspace-section workspace-breakdowns"
      aria-label="Dashboard breakdown tables"
    >
      <h3>도구·모델별 집계</h3>
      <p className="workspace-muted">
        상세 표의 비용은 해당 그룹의 가격을 모두 확인한 경우에만 표시합니다.
      </p>
      <div className="breakdown-layout">
        <div className="breakdown-list">
          {sections.map((section) => (
            <BreakdownTable
              key={section.id}
              onSelect={(row) =>
                setSelection({
                  rowKey: row.key,
                  sectionId: section.id
                })
              }
              onSort={(column) =>
                setSorts((current) => ({
                  ...current,
                  [section.id]: {
                    column,
                    direction: getBreakdownSortDirection(current[section.id], column)
                  }
                }))
              }
              rows={sortBreakdownRows(section.rows, sorts[section.id])}
              selectedRowKey={selection?.sectionId === section.id ? selection.rowKey : null}
              sort={sorts[section.id]}
              title={section.title}
            />
          ))}
        </div>
        <BreakdownDrilldown row={selectedRow} sectionTitle={selectedSection?.title ?? null} />
      </div>
    </section>
  );
};
