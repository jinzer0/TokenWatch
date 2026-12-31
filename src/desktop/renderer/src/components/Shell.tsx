import type { ReactElement, ReactNode } from 'react';
import { useLayoutEffect, useRef } from 'react';

import type { DashboardDatabaseStatus, WorkspaceView } from '../types.js';
import { formatDateTime } from '../utils/formatters.js';

const destinations = [
  { id: 'overview', label: '사용량 개요', icon: 'M3 18h18M5 14l4-4 4 2 6-7' },
  {
    id: 'breakdowns',
    label: '도구·모델',
    icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
  },
  { id: 'daily', label: '일별 기록', icon: 'M4 19h16M6 15v-4m6 4V5m6 10V8' },
  { id: 'quotas', label: '구독 한도', icon: 'M4 17a8 8 0 1 1 16 0H4Zm8 0 4-6' },
  { id: 'health', label: '데이터 진단', icon: 'M3 12h4l3-7 4 14 3-7h4' },
  { id: 'exports', label: '보고서 저장', icon: 'M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5' }
] as const satisfies readonly { id: WorkspaceView; label: string; icon: string }[];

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
          <h1 id="desktop-shell-title">TokenWatch</h1>
          <div className="header-actions">
            {activeView !== 'quotas' ? (
              <button
                className="refresh-button"
                type="button"
                disabled={loading || refreshing}
                onClick={onRefresh}
              >
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path d="M20 11a8 8 0 0 0-14-5L4 8m0-5v5h5m-5 5a8 8 0 0 0 14 5l2-2m0 5v-5h-5" />
                </svg>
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
                  <svg aria-hidden="true" viewBox="0 0 24 24">
                    <path d={view.icon} />
                  </svg>
                  <span>{view.label}</span>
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
