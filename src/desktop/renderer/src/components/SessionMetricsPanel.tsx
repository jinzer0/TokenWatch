import type { ReactElement } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatDateTime, formatDurationMs, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../diagnostics.css';

type SessionInterval = Dashboard['sessionIntervals'][number];

const metricCards = (dashboard: Dashboard) =>
  [
    ['Session count', formatCount(dashboard.sessionMetrics.sessionCount), 'Hashed sessions only'],
    [
      'Total active',
      formatDurationMs(dashboard.sessionMetrics.totalActiveDurationMs),
      'Idle gaps excluded'
    ],
    ['Total wall', formatDurationMs(dashboard.sessionMetrics.totalWallDurationMs), 'Start to end'],
    [
      'Longest session',
      formatDurationMs(dashboard.sessionMetrics.longestSessionMs),
      'By wall duration'
    ],
    [
      'Longest continuous',
      formatDurationMs(dashboard.sessionMetrics.longestContinuousMs),
      'Within idle threshold'
    ],
    [
      'Max concurrency',
      formatCount(dashboard.sessionMetrics.maxConcurrentSessions),
      'Overlapping sessions'
    ],
    [
      'Events without session',
      formatCount(dashboard.sessionMetrics.eventsWithoutSession),
      'Missing session hash'
    ]
  ] as const;

const SessionRow = ({ session }: { readonly session: SessionInterval }): ReactElement => (
  <tr>
    <th scope="row">{formatSafeLabel(session.sessionIdHash)}</th>
    <td>{formatSafeLabel(session.source)}</td>
    <td>{formatDateTime(session.startedAt)}</td>
    <td>{formatDateTime(session.endedAt)}</td>
    <td>{formatDateTime(session.lastSeen)}</td>
    <td className="detail-number">{formatCount(session.events)}</td>
    <td className="detail-number">{formatCount(session.messageCount)}</td>
    <td className="detail-number">
      <TokenCount value={session.inputTokens} />
    </td>
    <td className="detail-number">
      <TokenCount value={session.outputTokens} />
    </td>
    <td className="detail-number">
      <TokenCount value={session.cachedTokens} />
    </td>
    <td className="detail-number">
      <TokenCount value={session.reasoningTokens} />
    </td>
    <td className="detail-number">
      <TokenCount value={session.totalTokens} />
    </td>
    <td className="detail-number">{formatUsd(session.estimatedCostUsd)}</td>
    <td className="detail-number">{formatDurationMs(session.activeDurationMs)}</td>
    <td className="detail-number">{formatDurationMs(session.wallDurationMs)}</td>
  </tr>
);

export const SessionMetricsPanel = ({
  dashboard
}: {
  readonly dashboard: Dashboard;
}): ReactElement => (
  <article className="analytics-card detail-panel" aria-label="Session metrics panel">
    <div className="detail-heading">
      <h2>세션 활동</h2>
      <span>{`${formatCount(dashboard.sessionIntervals.length)} intervals`}</span>
    </div>
    <dl className="detail-metrics">
      {metricCards(dashboard).map(([label, value, detail]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
          <dd className="detail-metric-caption">{detail}</dd>
        </div>
      ))}
    </dl>
    <div
      className="detail-table-scroll"
      role="region"
      tabIndex={0}
      aria-label="Session interval summaries"
    >
      <table className="detail-table">
        <thead>
          <tr>
            <th scope="col">sessionIdHash</th>
            <th scope="col">Source</th>
            <th scope="col">Started</th>
            <th scope="col">Ended</th>
            <th scope="col">Last seen</th>
            <th className="detail-number" scope="col">
              Events
            </th>
            <th className="detail-number" scope="col">
              Messages
            </th>
            <th className="detail-number" scope="col">
              Input
            </th>
            <th className="detail-number" scope="col">
              Output
            </th>
            <th className="detail-number" scope="col">
              Cached
            </th>
            <th className="detail-number" scope="col">
              Reasoning
            </th>
            <th className="detail-number" scope="col">
              Total
            </th>
            <th className="detail-number" scope="col">
              Cost
            </th>
            <th className="detail-number" scope="col">
              Active
            </th>
            <th className="detail-number" scope="col">
              Wall
            </th>
          </tr>
        </thead>
        <tbody>
          {dashboard.sessionIntervals.length === 0 ? (
            <tr>
              <td colSpan={15}>No session intervals in this filtered window</td>
            </tr>
          ) : (
            dashboard.sessionIntervals.map((session) => (
              <SessionRow key={`${session.source}-${session.sessionIdHash}`} session={session} />
            ))
          )}
        </tbody>
      </table>
    </div>
  </article>
);
