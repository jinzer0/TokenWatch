import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatDateTime } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';

import '../diagnostics.css';

type RecentScanRun = Dashboard['recentScanRuns'][number];

const formatRunStatus = (status: RecentScanRun['status']): string => {
  switch (status) {
    case 'completed':
      return 'Completed';
    case 'failed':
      return 'Failed';
    case 'interrupted':
      return 'Interrupted';
    case 'running':
      return 'Running';
  }
};

const runTones = {
  completed: 'positive',
  failed: 'error',
  interrupted: 'warning',
  running: 'neutral'
} as const satisfies Record<RecentScanRun['status'], string>;

const formatNullableCode = (value: string | null): string =>
  value === null ? 'none' : formatSafeLabel(value);

const formatWarningCodes = (values: readonly string[]): string =>
  values.length === 0 ? 'none' : values.map(formatSafeLabel).join(', ');

const countFields = [
  ['Discovered', 'discoveredFiles'],
  ['Parsed', 'parsedEvents'],
  ['Inserted', 'insertedEvents'],
  ['Duplicate', 'duplicateEvents'],
  ['Conflict', 'conflictEvents'],
  ['Skipped', 'skippedRecords'],
  ['Rejected', 'rejectedRecords'],
  ['Errors', 'errorRecords']
] as const satisfies readonly (readonly [string, keyof RecentScanRun])[];

const RecentScanRunCard = ({ run }: { readonly run: RecentScanRun }): ReactElement => {
  const statusLabel = formatRunStatus(run.status);
  return (
    <details className="detail-run" aria-label={`Recent scan run ${statusLabel}`}>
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
            <dt>Started</dt>
            <dd>{formatDateTime(run.startedAt)}</dd>
          </div>
          <div>
            <dt>Finished</dt>
            <dd>
              {run.finishedAt === null
                ? run.status === 'running'
                  ? 'running'
                  : 'unknown'
                : formatDateTime(run.finishedAt)}
            </dd>
          </div>
          <div>
            <dt>Source name</dt>
            <dd>{formatSafeLabel(run.sourceName)}</dd>
          </div>
          <div>
            <dt>Parser</dt>
            <dd>{formatSafeLabel(run.parserName)}</dd>
          </div>
          <div>
            <dt>Path kind</dt>
            <dd>{run.pathKind}</dd>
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
            <dt>Warnings</dt>
            <dd>{formatWarningCodes(run.warningCodes)}</dd>
          </div>
          <div>
            <dt>Error code</dt>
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
  <article className="analytics-card detail-panel" aria-label="Recent scan runs panel">
    <div className="detail-heading">
      <h2>Recent scan runs</h2>
      <span>{`${formatCount(runs.length)} ${runs.length === 1 ? 'run' : 'runs'}`}</span>
    </div>
    {runs.length === 0 ? (
      <div className="detail-empty">No scan runs recorded yet</div>
    ) : (
      <div className="detail-run-list">
        {runs.map((run) => (
          <RecentScanRunCard key={`${run.startedAt}-${run.sourceName}`} run={run} />
        ))}
      </div>
    )}
  </article>
);
