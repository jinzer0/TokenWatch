import type { ReactElement } from 'react';

import type { RendererSafeError } from '../errors.js';
import type { DashboardDatabaseStatus } from '../types.js';

export const LoadingState = (): ReactElement => (
  <div className="workspace-loader" role="status">
    <p>로컬 사용량을 불러오는 중입니다.</p>
    <div aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
    <div aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
    <div aria-hidden="true">
      <span />
      <span />
      <span />
    </div>
  </div>
);

export const SetupState = ({
  databaseStatus,
  onRefresh,
  refreshing
}: {
  readonly databaseStatus: DashboardDatabaseStatus;
  readonly onRefresh: () => void;
  readonly refreshing: boolean;
}): ReactElement => {
  const unavailable = databaseStatus === 'database-unavailable';
  return (
    <section className="workspace-notice workspace-onboarding" aria-labelledby="setup-title">
      <h3 id="setup-title">
        {unavailable ? '데이터베이스를 읽을 수 없습니다' : '로컬 사용량을 연결하세요'}
      </h3>
      <p>
        {unavailable
          ? '터미널에서 데이터베이스와 접근 권한 상태를 확인하세요.'
          : '터미널에서 수집할 도구를 확인하고 사용 기록을 가져오세요.'}
      </p>
      {unavailable ? (
        <code>tokenwatch doctor</code>
      ) : (
        <ol>
          <li>
            <code>tokenwatch doctor --sources</code>
          </li>
          <li>
            <code>tokenwatch scan --source &lt;source&gt; --path &lt;path&gt;</code>
          </li>
        </ol>
      )}
      <button className="workspace-action" disabled={refreshing} onClick={onRefresh} type="button">
        {refreshing ? '확인 중' : '로컬 데이터 다시 확인'}
      </button>
    </section>
  );
};

export const ErrorState = ({
  error,
  hasSnapshot,
  onRetry
}: {
  readonly error: RendererSafeError;
  readonly hasSnapshot: boolean;
  readonly onRetry: () => void;
}): ReactElement => (
  <section className="workspace-notice workspace-error" aria-label="로컬 데이터 오류">
    <div role="alert">
      <h3>
        {error.code === 'refresh_failed'
          ? '로컬 데이터를 갱신하지 못했습니다'
          : '로컬 데이터를 불러오지 못했습니다'}
      </h3>
      {hasSnapshot ? <p>마지막으로 불러온 데이터를 표시하고 있습니다.</p> : null}
    </div>
    <button className="workspace-action" onClick={onRetry} type="button">
      다시 시도
    </button>
  </section>
);

export const EmptyRange = ({
  onReset,
  refreshing
}: {
  readonly onReset: () => void;
  readonly refreshing: boolean;
}): ReactElement => (
  <section className="workspace-notice" aria-labelledby="empty-range-title">
    <h3 id="empty-range-title">선택한 기간에 사용 기록이 없습니다</h3>
    <p>다른 기간을 선택하거나 저장된 전체 기록을 확인하세요.</p>
    <button className="workspace-action" disabled={refreshing} onClick={onReset} type="button">
      전체 기록 보기
    </button>
  </section>
);
