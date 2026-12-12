import type { ReactElement, ReactNode } from 'react';
import { useRef } from 'react';

import type { DashboardDatabaseStatus, WorkspaceView } from '../types.js';
import { formatDatabaseStatus, formatDateTime } from '../utils/formatters.js';

const views = [
  { id: 'overview', label: '사용량 개요', icon: 'M3 18h18M5 14l4-4 4 2 6-7' },
  {
    id: 'breakdowns',
    label: '도구·모델',
    icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
  },
  { id: 'daily', label: '일별 기록', icon: 'M4 19h16M6 15v-4m6 4V5m6 10V8' }
] as const satisfies readonly {
  id: WorkspaceView;
  label: string;
  icon: string;
}[];

type ShellProps = {
  readonly children: ReactNode;
  readonly activeView: WorkspaceView;
  readonly onViewChange: (view: WorkspaceView) => void;
  readonly databaseStatus: DashboardDatabaseStatus;
  readonly lastRefreshedAt: string | null;
  readonly loading: boolean;
  readonly onRefresh: () => void;
  readonly refreshing: boolean;
  readonly shellState: string;
  readonly version: string | null;
  readonly settings?: ReactNode;
};

export const Shell = ({
  children,
  activeView,
  onViewChange,
  databaseStatus,
  lastRefreshedAt,
  loading,
  onRefresh,
  refreshing,
  shellState,
  version,
  settings
}: ShellProps): ReactElement => {
  const content = useRef<HTMLElement>(null);
  const title = views.find((view) => view.id === activeView)?.label;

  return (
    <div className="app-shell">
      <section className="dashboard-frame" aria-labelledby="desktop-shell-title">
        <header className="app-header">
          <h1 id="desktop-shell-title">TokenWatch</h1>
          <div className="toolbar-status" aria-label="Dashboard status">
            <span>{shellState}</span>
            <dl className="status-meta" aria-label="Database and refresh status">
              <div>
                <dt>Database</dt>
                <dd>{formatDatabaseStatus(databaseStatus)}</dd>
              </div>
              <div>
                <dt>Last refreshed</dt>
                <dd>{lastRefreshedAt ? formatDateTime(lastRefreshedAt) : 'Not refreshed yet'}</dd>
              </div>
            </dl>
          </div>
          <div className="header-actions">
            <p className="version-label" aria-label="Application version">
              {version ? `v${version}` : 'Version loading'}
            </p>
            <button
              className="refresh-button"
              type="button"
              aria-label="Refresh dashboard snapshot"
              disabled={loading || refreshing}
              onClick={onRefresh}
            >
              {refreshing ? 'Refreshing' : 'Refresh'}
            </button>
            {settings}
          </div>
        </header>
        <div className="workspace-layout">
          <nav className="workspace-navigation" aria-label="사용량 탐색">
            {views.map((view) => (
              <button
                aria-current={activeView === view.id ? 'page' : undefined}
                className="workspace-destination"
                key={view.id}
                onClick={() => {
                  if (activeView === view.id) return;
                  onViewChange(view.id);
                  if (content.current) {
                    content.current.scrollTop = 0;
                  }
                }}
                type="button"
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d={view.icon} />
                </svg>
                <span>{view.label}</span>
              </button>
            ))}
          </nav>
          <main
            className="dashboard-content workspace-content"
            aria-labelledby="workspace-title"
            ref={content}
          >
            <h2 className="workspace-title" id="workspace-title">
              {title}
            </h2>
            {children}
          </main>
        </div>
      </section>
    </div>
  );
};
