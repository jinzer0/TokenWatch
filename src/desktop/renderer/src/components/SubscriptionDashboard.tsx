import type { ReactElement } from 'react';
import { useEffect, useState } from 'react';

import type {
  DesktopSubscriptionCard,
  SubscriptionProvider,
  SubscriptionQuotaWindow
} from '../../../shared/subscriptionContracts.js';
import { useSubscriptions } from '../hooks/useSubscriptions.js';

const PROVIDERS = ['claude', 'codex', 'cursor'] as const;
const NAMES: Record<SubscriptionProvider, string> = {
  claude: 'Claude',
  codex: 'Codex',
  cursor: 'Cursor'
};
const STATUS: Record<DesktopSubscriptionCard['availability'], string> = {
  available: '조회 가능',
  'usage-blocked': '포함 사용 차단',
  'usage-unverified': '사용 권한 미확인',
  'not-configured': '설정 필요',
  'permission-required': '권한 필요',
  unsupported: '지원되지 않음',
  error: '조회 실패'
};
const FAILURE: Record<DesktopSubscriptionCard['failure'], string> = {
  none: '',
  'usage-blocked': '서비스에서 일반 포함 사용을 차단했습니다',
  'usage-unverified': '서비스의 일반 포함 사용 권한을 확인할 수 없습니다',
  'invalid-data': '공급자 응답에서 한도를 확인할 수 없습니다',
  'client-unavailable': '현재 환경에서 구독 한도를 조회할 수 없습니다',
  'client-failed': '공급자의 한도를 불러오지 못했습니다',
  'authentication-required': 'Codex 구독 한도 조회에는 ChatGPT 로그인이 필요합니다',
  'permission-required': '현재 계정으로 구독 한도를 조회할 권한이 없습니다',
  'quota-fetch-failed': 'Codex에 로그인했지만 구독 한도를 가져오지 못했습니다',
  timeout: '조회 시간 초과',
  cancelled: '조회 취소',
  unsupported: '이 공급자의 구독 한도 조회를 지원하지 않습니다'
};
const cardStatus = ({
  provider,
  availability,
  failure,
  lastAttemptAt
}: DesktopSubscriptionCard) => {
  if (provider === 'codex' && failure === 'client-unavailable')
    return lastAttemptAt === null ? '조회 전' : 'CLI 설치 확인';
  if (provider === 'codex' && failure === 'authentication-required') return 'ChatGPT 로그인 필요';
  return STATUS[availability];
};

const failureMessage = ({ provider, failure, lastAttemptAt }: DesktopSubscriptionCard): string => {
  if (failure === 'client-unavailable') {
    if (provider === 'claude')
      return 'Claude Code의 공식 상태줄 입력을 TokenWatch CLI로 기록하면 한도를 확인할 수 있습니다';
    if (provider === 'codex')
      return lastAttemptAt === null
        ? 'Codex 한도 갱신을 눌러 CLI와 로그인 상태를 확인하세요'
        : '실행 가능한 Codex CLI를 찾지 못했습니다';
  }
  if (failure === 'client-failed' && provider === 'codex')
    return 'Codex CLI를 실행하거나 계정 상태를 확인하지 못했습니다';
  if (failure === 'unsupported' && provider === 'cursor')
    return 'Cursor 개인 구독 한도 조회를 지원하지 않습니다';
  return FAILURE[failure];
};

const CodexRecovery = ({
  failure,
  lastAttemptAt
}: Pick<DesktopSubscriptionCard, 'failure' | 'lastAttemptAt'>): ReactElement | null => {
  if (failure === 'client-unavailable' && lastAttemptAt !== null) {
    return (
      <>
        <p>
          터미널에서 <code>codex --version</code>을 실행하세요. 명령이 없으면 공식 Codex CLI를
          설치한 뒤 다시 갱신하세요.
        </p>
        <p>
          터미널에서만 실행된다면 앱 실행 환경의 <code>TOKENWATCH_CODEX_EXECUTABLE</code>에 CLI 절대
          경로를 지정하고 앱을 다시 여세요.
        </p>
      </>
    );
  }
  if (failure === 'authentication-required') {
    return (
      <p>
        터미널에서 <code>codex login status</code>로 확인하세요. <code>codex login</code>으로 구독
        계정에 로그인한 뒤 다시 갱신하세요.
      </p>
    );
  }
  if (failure === 'quota-fetch-failed' || failure === 'timeout')
    return <p>네트워크 연결을 확인하고 잠시 후 Codex 한도를 다시 갱신하세요.</p>;
  if (failure === 'permission-required')
    return <p>현재 계정의 Codex 이용 권한을 확인한 뒤 다시 갱신하세요.</p>;
  if (failure === 'client-failed' || failure === 'unsupported') {
    return (
      <p>
        터미널에서 <code>codex --version</code>으로 공식 CLI 버전을 확인하세요. 필요한 경우
        업데이트한 뒤 다시 갱신하세요.
      </p>
    );
  }
  return null;
};

const EXACT_DATE = new Intl.DateTimeFormat('ko-KR', {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  timeZoneName: 'longOffset'
});
const LOCAL_DATE = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
});
const PERCENT = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 2 });

const remainingLabel = (percent: number): string => {
  if (percent > 0 && percent < 0.01) return '0.01% 미만 남음';
  if (percent > 99.99 && percent < 100) return '99.99% 초과 남음';
  return `${PERCENT.format(percent)}% 남음`;
};

const windowLabel = (seconds: number | null): string => {
  if (seconds === null) return '한도';
  if (seconds === 604800) return '주간';
  if (seconds % 86400 === 0) return `${seconds / 86400}일`;
  if (seconds % 3600 === 0) return `${seconds / 3600}시간`;
  if (seconds % 60 === 0) return `${seconds / 60}분`;
  return `${seconds}초`;
};

const ResetTime = ({ date, now }: { date: string; now: number }): ReactElement => {
  const value = new Date(date);
  const minutes = Math.ceil((value.getTime() - now) / 60_000);
  const hours = Math.floor(minutes / 60);
  const countdown = [];
  if (hours >= 24) countdown.push(`${Math.floor(hours / 24)}일`);
  if (hours % 24 > 0) countdown.push(`${hours % 24}시간`);
  if (hours < 24 && minutes % 60 > 0) countdown.push(`${minutes % 60}분`);
  const exact = EXACT_DATE.format(value);
  return (
    <time dateTime={date} title={exact} aria-label={`리셋 ${exact}`}>
      <span>리셋 {countdown.join(' ')} 후</span>
      <span>{LOCAL_DATE.format(value)}</span>
    </time>
  );
};

const ObservationTime = ({
  date,
  label
}: {
  readonly date: string;
  readonly label: string;
}): ReactElement => {
  const value = new Date(date);
  const exact = EXACT_DATE.format(value);
  return (
    <time dateTime={date} title={exact} aria-label={`${label} ${exact}`}>
      {label} {LOCAL_DATE.format(value)}
    </time>
  );
};

const QuotaWindow = ({
  quota,
  now,
  cached
}: {
  quota: SubscriptionQuotaWindow;
  now: number;
  cached: boolean;
}): ReactElement => {
  const expired =
    quota.freshness === 'reset-pending' ||
    (quota.resetAt !== null && Date.parse(quota.resetAt) <= now);
  const percent = quota.remainingPercent;
  const known =
    !expired && percent !== null && Number.isFinite(percent) && percent >= 0 && percent <= 100;
  const label = windowLabel(quota.windowSeconds);
  const remaining = expired
    ? '리셋 후 갱신 대기'
    : known
      ? remainingLabel(percent)
      : '한도 확인 필요';

  return (
    <li className="subscription-window">
      <div className="subscription-window-reading">
        <h5 className="subscription-window-period">{label}</h5>
        <strong
          className="subscription-window-remaining"
          data-known={known}
          data-empty={known && percent === 0}
        >
          {remaining}
        </strong>
      </div>
      {known ? (
        <meter
          min={0}
          max={100}
          value={percent}
          aria-label={`${label} 남은 한도`}
          aria-valuetext={remaining}
        />
      ) : null}
      {!expired ? (
        <div className="subscription-window-reset">
          {quota.resetAt !== null ? (
            <ResetTime date={quota.resetAt} now={now} />
          ) : (
            '리셋 시각 미확인'
          )}
        </div>
      ) : null}
      <div className="subscription-window-source">
        {quota.sourceObservedAt === null ? (
          <span>원본 시각 미확인</span>
        ) : (
          <ObservationTime date={quota.sourceObservedAt} label="원본 관측" />
        )}
        <ObservationTime date={quota.receivedAt} label="조회" />
        {quota.freshness === 'stale' && !cached ? <span>오래된 조회</span> : null}
      </div>
    </li>
  );
};

export const SubscriptionDashboard = ({
  headingId
}: {
  readonly headingId?: string;
}): ReactElement => {
  const { snapshot, loading, refreshing, error, refresh, selectedProvider, setSelectedProvider } =
    useSubscriptions();
  const [clock, setNow] = useState(Date.now);
  const now = Math.max(clock, Date.now());
  useEffect(() => {
    const update = () => setNow(Date.now());
    let timer: ReturnType<typeof setInterval> | null = null;
    const syncVisibility = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
      if (document.visibilityState !== 'hidden') {
        update();
        timer = setInterval(update, 60_000);
      }
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      if (timer !== null) clearInterval(timer);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);
  const selected = snapshot?.providers.find((card) => card.provider === selectedProvider);
  const hasWindows = Boolean(selected?.windows.length);
  const pendingStatus = loading ? '조회 중' : '조회 불가';
  const selectedStatus = selected ? cardStatus(selected) : pendingStatus;
  const failed = selected !== undefined && selected.failure !== 'none';

  return (
    <section className="subscription-dashboard" aria-labelledby={headingId ?? 'subscription-title'}>
      {headingId === undefined ? <h2 id="subscription-title">구독 한도</h2> : null}
      <div className="subscription-toolbar">
        <div className="subscription-providers" role="group" aria-label="구독 공급자">
          {PROVIDERS.map((provider) => {
            const card = snapshot?.providers.find((item) => item.provider === provider);
            return (
              <button
                className="subscription-select"
                type="button"
                key={provider}
                aria-controls="subscription-detail"
                aria-pressed={selectedProvider === provider}
                onClick={() => setSelectedProvider(provider)}
              >
                <strong>{NAMES[provider]}</strong>
                <span
                  className="subscription-provider-status"
                  data-availability={card?.availability}
                >
                  {card ? cardStatus(card) : pendingStatus}
                </span>
              </button>
            );
          })}
        </div>
        <button
          className="refresh-button subscription-refresh"
          type="button"
          disabled={refreshing}
          onClick={() => void refresh()}
        >
          <svg
            aria-hidden="true"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M20 9a8 8 0 0 0-13.7-3.3L4 8m0 0V4m0 4h4m-4 7a8 8 0 0 0 13.7 3.3L20 16m0 0v4m0-4h-4" />
          </svg>
          {refreshing ? 'Codex 한도 갱신 중' : 'Codex 한도 갱신'}
        </button>
      </div>
      {error ? (
        <p role="status" className="subscription-notice subscription-failure">
          {error}
        </p>
      ) : null}
      {snapshot?.storage === 'unavailable' ? (
        <p className="subscription-notice subscription-failure">구독 기록 저장 불가</p>
      ) : null}
      <section
        className="subscription-detail"
        id="subscription-detail"
        aria-label={`${NAMES[selectedProvider]} 구독 상세`}
      >
        <div className="subscription-provider-detail">
          <header className="subscription-detail-heading">
            <h3>{NAMES[selectedProvider]}</h3>
            <div className="subscription-detail-states" aria-live="polite">
              <span
                className="subscription-provider-status"
                data-availability={selected?.availability}
              >
                {selectedStatus}
              </span>
              {selected?.cached && hasWindows ? (
                <span className="subscription-cached">지난 조회</span>
              ) : null}
            </div>
          </header>
          {failed ? (
            <div className="subscription-detail-message">
              <p>{failureMessage(selected)}</p>
              {selected.provider === 'codex' ? (
                <CodexRecovery failure={selected.failure} lastAttemptAt={selected.lastAttemptAt} />
              ) : null}
              {selected.lastAttemptAt !== null ? (
                <ObservationTime date={selected.lastAttemptAt} label="마지막 조회 시도" />
              ) : null}
            </div>
          ) : null}
          {!hasWindows && !failed ? (
            <p className="subscription-detail-message">
              {loading
                ? '구독 한도를 불러오는 중입니다'
                : error && selectedProvider === 'codex'
                  ? 'Codex 한도 갱신으로 다시 확인할 수 있습니다'
                  : '표시할 한도가 없습니다'}
            </p>
          ) : null}
        </div>
        {selected && hasWindows ? (
          <>
            <h4 className="subscription-windows-heading">남은 한도</h4>
            <ul className="subscription-windows">
              {selected.windows.map((quota) => (
                <QuotaWindow
                  key={quota.windowSeconds ?? 'unspecified'}
                  quota={quota}
                  now={now}
                  cached={selected.cached}
                />
              ))}
            </ul>
            {!selected.history.eligible ? (
              <p className="subscription-history">
                <span>사용량 예측</span> 사용 이력 부족
              </p>
            ) : null}
          </>
        ) : null}
      </section>
    </section>
  );
};
