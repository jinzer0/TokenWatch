import type { ReactElement, ReactNode } from 'react';
import { useState } from 'react';

import type { Dashboard } from '../types.js';
import { formatCount, formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

import '../diagnostics.css';
import '../sessionDiagnostics.css';

type SessionInterval = Dashboard['sessionIntervals'][number];
type SessionStat = {
  readonly label: string;
  readonly value: ReactNode;
  readonly description?: string;
};

const dateTimeOptions = {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
} satisfies Intl.DateTimeFormatOptions;
const localDateTime = new Intl.DateTimeFormat('ko-KR', dateTimeOptions);
const utcDateTime = new Intl.DateTimeFormat('ko-KR', { ...dateTimeOptions, timeZone: 'UTC' });
const recentLocalDateTime = new Intl.DateTimeFormat('ko-KR', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23'
});

const formatSessionDuration = (value: number): string => {
  if (value === 0) return '0초';
  if (value < 1000) return '1초 미만';

  const seconds = Math.floor(value / 1000);
  const parts = [
    [Math.floor(seconds / 86_400), '일'],
    [Math.floor((seconds % 86_400) / 3600), '시간'],
    [Math.floor((seconds % 3600) / 60), '분'],
    [seconds % 60, '초']
  ] as const;

  return parts
    .filter(([amount]) => amount > 0)
    .slice(0, 2)
    .map(([amount, unit]) => `${formatCount(amount)}${unit}`)
    .join(' ');
};

const sessionLabel = (value: string): string => {
  const label = formatSafeLabel(value);
  return label === 'withheld label' ? '표시할 수 없음' : label;
};

const shortenHash = (hash: string): string =>
  hash.length > 16 ? `${hash.slice(0, 8)}…${hash.slice(-4)}` : hash;

const SessionStats = ({
  items,
  className = 'session-stats'
}: {
  readonly items: readonly SessionStat[];
  readonly className?: string;
}): ReactElement => (
  <dl className={className}>
    {items.map(({ label, value, description }) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>
          {value}
          {description ? <span className="session-stat-description">{description}</span> : null}
        </dd>
      </div>
    ))}
  </dl>
);

const SessionTimes = ({ session }: { readonly session: SessionInterval }): ReactElement => {
  const times = [
    { label: '첫 기록', value: session.startedAt },
    {
      label: session.lastSeen === session.endedAt ? '마지막 기록' : '구간 종료',
      value: session.endedAt
    },
    ...(session.lastSeen === session.endedAt
      ? []
      : [{ label: '최근 기록', value: session.lastSeen }])
  ];

  return (
    <table className="session-times" aria-label="세션 기록 시각">
      <thead>
        <tr>
          <th scope="col">기록</th>
          <th scope="col">현지 시간</th>
          <th scope="col">UTC</th>
        </tr>
      </thead>
      <tbody>
        {times.map(({ label, value }) => (
          <tr key={label}>
            <th scope="row">{label}</th>
            <td>
              <time dateTime={value}>{localDateTime.format(new Date(value))}</time>
            </td>
            <td>
              <time dateTime={value}>{utcDateTime.format(new Date(value))}</time>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
};

const SessionDetail = ({
  session,
  hash
}: {
  readonly session: SessionInterval;
  readonly hash: string;
}): ReactElement => (
  <div className="session-detail">
    <dl className="session-hash-detail">
      <dt>세션 해시</dt>
      <dd>
        <code>{hash}</code>
      </dd>
    </dl>
    <div className="session-detail-columns">
      <section>
        <h4>활동 시간과 기록</h4>
        <SessionTimes session={session} />
        <SessionStats
          items={[
            { label: '활동 시간', value: formatSessionDuration(session.activeDurationMs) },
            { label: '전체 경과 시간', value: formatSessionDuration(session.wallDurationMs) },
            { label: '이벤트', value: formatCount(session.events) },
            { label: '메시지', value: formatCount(session.messageCount) }
          ]}
        />
      </section>
      <section>
        <h4>토큰과 비용</h4>
        <SessionStats
          items={[
            { label: '총 토큰', value: <TokenCount value={session.totalTokens} /> },
            { label: '입력 토큰', value: <TokenCount value={session.inputTokens} /> },
            { label: '출력 토큰', value: <TokenCount value={session.outputTokens} /> },
            { label: '캐시 토큰', value: <TokenCount value={session.cachedTokens} /> },
            { label: '추론 토큰', value: <TokenCount value={session.reasoningTokens} /> }
          ]}
        />
        <p className="session-help">캐시·추론 토큰은 도구에 따라 총 토큰에 포함될 수 있습니다.</p>
        <SessionStats
          items={[
            {
              label: 'API 환산 비용',
              value:
                session.knownEstimatedCostUsd === null ? (
                  '가격 미확인'
                ) : (
                  <>
                    {formatUsd(session.knownEstimatedCostUsd)}
                    {session.unknownCostEvents > 0 ? ' · 가격 확인분' : ''}
                  </>
                ),
              ...(session.unknownCostEvents > 0
                ? {
                    description: `가격 미확인 이벤트 ${formatCount(session.unknownCostEvents)}건`
                  }
                : {})
            }
          ]}
        />
      </section>
    </div>
  </div>
);

const SessionRow = ({ session }: { readonly session: SessionInterval }): ReactElement => {
  const hash = sessionLabel(session.sessionIdHash);
  const [expanded, setExpanded] = useState(false);

  return (
    <li className="session-row">
      <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary className="session-row-summary">
          <span className="session-chevron" aria-hidden="true" />
          <span className="session-row-identity">
            <strong>{sessionLabel(session.source)}</strong>
            <code>{shortenHash(hash)}</code>
          </span>
          <span className="session-row-time">
            <span className="session-row-label">최근 기록</span>
            <time dateTime={session.lastSeen}>
              {recentLocalDateTime.format(new Date(session.lastSeen))}
            </time>
          </span>
          <span className="session-row-active">
            <span className="session-row-label">활동 시간</span>
            <span>{formatSessionDuration(session.activeDurationMs)}</span>
          </span>
          <span className="session-row-tokens">
            <span className="session-row-label">총 토큰</span>
            <span>
              <TokenCount value={session.totalTokens} />
            </span>
          </span>
        </summary>
        {expanded ? <SessionDetail session={session} hash={hash} /> : null}
      </details>
    </li>
  );
};

export const SessionMetricsPanel = ({
  dashboard
}: {
  readonly dashboard: Dashboard;
}): ReactElement => {
  const { sessionMetrics: metrics, sessionIntervals: sessions } = dashboard;

  return (
    <article className="analytics-card detail-panel session-panel" aria-label="세션 활동">
      <h2>세션 활동</h2>
      <SessionStats
        className="session-overview"
        items={[
          { label: '세션 수', value: formatCount(metrics.sessionCount) },
          { label: '활동 시간 합계', value: formatSessionDuration(metrics.totalActiveDurationMs) },
          {
            label: '전체 경과 시간 합계',
            value: formatSessionDuration(metrics.totalWallDurationMs)
          },
          { label: '최대 동시 세션', value: formatCount(metrics.maxConcurrentSessions) }
        ]}
      />
      <details className="session-metric-help">
        <summary>집계 기준과 추가 지표</summary>
        <p className="session-help">
          선택한 기간에 기록된 이벤트를 도구와 세션 해시로 묶습니다. 활동 시간은 길게 비어 있는
          구간을 제외한 시간이며, 전체 경과 시간은 첫 기록부터 마지막 기록까지입니다. 최대 동시
          세션은 같은 시각에 기록 구간이 겹친 세션 수의 최대값입니다.
        </p>
        <SessionStats
          items={[
            {
              label: '가장 긴 세션',
              value: formatSessionDuration(metrics.longestSessionMs),
              description: '전체 경과 시간 기준'
            },
            {
              label: '최장 연속 활동',
              value: formatSessionDuration(metrics.longestContinuousMs),
              description: '가까운 활동 구간을 이어서 집계'
            },
            {
              label: '세션 미분류 이벤트',
              value: formatCount(metrics.eventsWithoutSession),
              description: '세션 해시가 없는 이벤트'
            }
          ]}
        />
      </details>

      <section className="session-list-section" aria-label="세션 목록">
        <h3>세션 목록</h3>
        {sessions.length === 0 ? (
          <p className="session-help">선택한 기간에 세션 기록이 없습니다.</p>
        ) : (
          <>
            <p className="session-help">
              최근 기록은 컴퓨터의 현지 시간으로 표시합니다. 세션을 열어 UTC 시각과 토큰 내역을
              확인할 수 있습니다.
            </p>
            <ul className="session-list" role="list">
              {sessions.map((session) => (
                <SessionRow
                  key={`${session.source}\u0000${session.sessionIdHash}`}
                  session={session}
                />
              ))}
            </ul>
          </>
        )}
      </section>
    </article>
  );
};
