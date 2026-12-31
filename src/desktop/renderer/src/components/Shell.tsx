import type { ReactElement, ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';

import type { DashboardDatabaseStatus, WorkspaceView } from '../types.js';
import { formatDateTime } from '../utils/formatters.js';
import { WorkspaceIcon } from './WorkspaceIcon.js';

const destinations: readonly { id: WorkspaceView; label: string }[] = [
  { id: 'overview', label: '사용량 개요' },
  { id: 'breakdowns', label: '도구·모델' },
  { id: 'daily', label: '일별 기록' },
  { id: 'quotas', label: '구독 한도' },
  { id: 'health', label: '데이터 진단' },
  { id: 'exports', label: '보고서 저장' }
];

const databaseLabels = {
  ready: '로컬 데이터 연결됨',
  'database-unavailable': '데이터베이스를 읽을 수 없음',
  'setup-needed': '로컬 사용량 수집 필요'
} as const satisfies Record<DashboardDatabaseStatus, string>;

type ShellProps = {
  readonly children: ReactNode;
  readonly activeView: WorkspaceView;
  readonly onViewChange: (view: WorkspaceView) => void;
  readonly databaseStatus: DashboardDatabaseStatus;
  readonly lastRefreshedAt: string | null;
  readonly loading: boolean;
  readonly onRefresh: () => void;
  readonly refreshing: boolean;
  readonly version: string | null;
  readonly settings: ReactNode;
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
  version,
  settings
}: ShellProps): ReactElement => {
  const content = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const previousView = useRef(activeView);
  const title = destinations.find((view) => view.id === activeView)?.label;

  useLayoutEffect(() => {
    if (previousView.current === activeView) return;
    previousView.current = activeView;
    if (content.current) content.current.scrollTop = 0;
    heading.current?.focus({ preventScroll: true });
  }, [activeView]);

  return (
    <div className="app-shell">
      <section className="dashboard-frame" aria-labelledby="desktop-shell-title">
        <header className="app-header">
          <div className="workspace-brand">
            <span aria-hidden="true" className="workspace-brand-mark">
              <WorkspaceIcon name="health" />
            </span>
            <h1 id="desktop-shell-title">TokenWatch</h1>
          </div>
          <div className="header-actions">
            {activeView !== 'quotas' ? (
              <button
                className="refresh-button"
                type="button"
                disabled={loading || refreshing}
                onClick={onRefresh}
              >
                <WorkspaceIcon name="refresh" />
                {refreshing ? '새로고침 중' : '로컬 데이터 새로고침'}
              </button>
            ) : null}
            {settings}
          </div>
        </header>
        <div className="workspace-layout">
          <aside className="workspace-sidebar">
            <nav className="workspace-navigation" aria-label="사용량 탐색">
              {destinations.map((view) => (
                <button
                  aria-current={activeView === view.id ? 'page' : undefined}
                  className="workspace-destination"
                  key={view.id}
                  onClick={() => onViewChange(view.id)}
                  type="button"
                >
                  <WorkspaceIcon name={view.id} />
                  <span>{view.label}</span>
                  {activeView === view.id ? <WorkspaceIcon name="chevron" /> : null}
                </button>
              ))}
            </nav>
            <div className="workspace-connection" aria-label="로컬 데이터 상태" role="status">
              <p className="workspace-connection-label">
                <span aria-hidden="true" data-ready={!loading && databaseStatus === 'ready'} />
                {loading ? '로컬 데이터 확인 중' : databaseLabels[databaseStatus]}
              </p>
              {lastRefreshedAt ? (
                <time aria-label="마지막 갱신" dateTime={lastRefreshedAt}>
                  {formatDateTime(lastRefreshedAt)}
                </time>
              ) : null}
              {version ? <span className="workspace-build">v{version}</span> : null}
            </div>
          </aside>
          <main
            className="dashboard-content workspace-content"
            aria-labelledby="workspace-title"
            ref={content}
          >
            <h2 className="workspace-title" id="workspace-title" ref={heading} tabIndex={-1}>
              {title}
            </h2>
            {children}
          </main>
        </div>
      </section>
    </div>
  );
};
