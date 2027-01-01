import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatDateTime } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';

import '../diagnostics.css';
import '../diagnosticPanels.css';

type RecentScanRun = Dashboard['recentScanRuns'][number];

const formatRunStatus = (status: RecentScanRun['status']): string => {
  switch (status) {
    case 'completed':
      return '완료';
    case 'failed':
      return '실패';
    case 'interrupted':
      return '중단';
    case 'running':
      return '수집 중';
  }
};

const runTones = {
  completed: 'positive',
  failed: 'error',
  interrupted: 'warning',
  running: 'neutral'
} as const satisfies Record<RecentScanRun['status'], string>;

const formatNullableCode = (value: string | null): string =>
  value === null ? '없음' : formatSafeLabel(value);

const formatWarningCodes = (values: readonly string[]): string =>
  values.length === 0 ? '없음' : values.map(formatSafeLabel).join(', ');

const pathKinds = {
  default: '기본 경로',
  custom: '직접 지정',
  unknown: '미확인'
} as const satisfies Record<RecentScanRun['pathKind'], string>;

const countFields = [
  ['찾은 파일', 'discoveredFiles'],
  ['읽은 이벤트', 'parsedEvents'],
  ['새로 저장한 이벤트', 'insertedEvents'],
  ['중복 이벤트', 'duplicateEvents'],
  ['충돌 이벤트', 'conflictEvents'],
  ['건너뛴 레코드', 'skippedRecords'],
  ['거부된 레코드', 'rejectedRecords'],
  ['오류 레코드', 'errorRecords']
] as const satisfies readonly (readonly [string, keyof RecentScanRun])[];

const RecentScanRunCard = ({ run }: { readonly run: RecentScanRun }): ReactElement => {
  const statusLabel = formatRunStatus(run.status);
  return (
    <details className="detail-run">
      <summary>
        <strong>{formatSafeLabel(run.sourceName)}</strong>
        <span className="detail-badge" data-tone={runTones[run.status]}>
          {statusLabel}
        </span>
        <time dateTime={run.startedAt}>{formatDateTime(run.startedAt)}</time>
      </summary>
      <div className="detail-run-content">
        <dl className="diagnostics-hub-fields">
          <div>
            <dt>시작</dt>
            <dd>{formatDateTime(run.startedAt)}</dd>
          </div>
          <div>
            <dt>종료</dt>
            <dd>
              {run.finishedAt === null
                ? run.status === 'running'
                  ? '수집 중'
                  : '미확인'
                : formatDateTime(run.finishedAt)}
            </dd>
          </div>
          <div>
            <dt>도구 이름</dt>
            <dd>{formatSafeLabel(run.sourceName)}</dd>
          </div>
          <div>
            <dt>파서</dt>
            <dd>{run.parserName === null ? '미확인' : formatSafeLabel(run.parserName)}</dd>
          </div>
          <div>
            <dt>수집 경로 유형</dt>
            <dd>{pathKinds[run.pathKind]}</dd>
          </div>
        </dl>
        <dl className="diagnostics-hub-fields">
          {countFields.map(([label, key]) => (
            <div key={key}>
              <dt>{label}</dt>
              <dd>{formatCount(run[key])}</dd>
            </div>
          ))}
        </dl>
        <dl className="diagnostics-hub-fields">
          <div>
            <dt>경고 코드</dt>
            <dd>{formatWarningCodes(run.warningCodes)}</dd>
          </div>
          <div>
            <dt>오류 코드</dt>
            <dd>{formatNullableCode(run.errorCode)}</dd>
          </div>
        </dl>
      </div>
    </details>
  );
};

export const RecentScanRunsPanel = ({
  runs
}: {
  readonly runs: readonly RecentScanRun[];
}): ReactElement => (
  <article
    className="analytics-card detail-panel diagnostic-collection"
    aria-labelledby="recent-scan-runs"
  >
    <div className="detail-heading">
      <h2 id="recent-scan-runs" tabIndex={-1}>
        최근 수집 기록
      </h2>
      <span>{`${formatCount(runs.length)}회`}</span>
    </div>
    {runs.length === 0 ? (
      <div className="detail-empty">아직 수집을 실행한 기록이 없습니다.</div>
    ) : (
      <div className="detail-run-list">
        {runs.map((run) => (
          <RecentScanRunCard key={`${run.startedAt}-${run.sourceName}`} run={run} />
        ))}
      </div>
    )}
  </article>
);
