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
  'permission-required': '현재 계정으로 구독 한도를 조회할 권한이 없습니다',
  timeout: '조회 시간 초과',
  cancelled: '조회 취소',
  unsupported: '이 공급자의 구독 한도 조회를 지원하지 않습니다'
};
const CLIENT_UNAVAILABLE = {
  claude: 'Claude Code의 공식 상태줄 입력을 TokenWatch CLI로 기록하면 한도를 확인할 수 있습니다',
  codex: '공식 Codex CLI의 설치 및 인증 상태를 확인한 뒤 다시 갱신해 주세요'
};

const failureMessage = ({ provider, failure }: DesktopSubscriptionCard): string => {
  if (failure === 'client-unavailable' && provider !== 'cursor')
    return CLIENT_UNAVAILABLE[provider];
  if (failure === 'unsupported' && provider === 'cursor')
    return 'Cursor 개인 구독 한도 조회를 지원하지 않습니다';
  return FAILURE[failure];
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
const LOCAL_TIME = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit' });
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
  const minutes = Math.max(0, Math.ceil((Date.parse(date) - now) / 60_000));
  const relative =
    minutes >= 1440
      ? `${Math.floor(minutes / 1440)}일 후`
      : minutes >= 60
        ? `${Math.floor(minutes / 60)}시간 후`
        : `${minutes}분 후`;
  const exact = EXACT_DATE.format(new Date(date));
  return (
    <time dateTime={date} title={exact} aria-label={`리셋 ${exact}`}>
      <span>리셋 {relative}</span>
      <span>{LOCAL_DATE.format(new Date(date))}</span>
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
  const received = new Date(quota.receivedAt);
  const exactReceipt = EXACT_DATE.format(received);

  return (
    <li className="subscription-window">
      <strong className="subscription-window-period">{label}</strong>
      <div className="subscription-window-remaining" data-known={known}>
        <strong>
          {expired ? '리셋 후 갱신 대기' : known ? remainingLabel(percent) : '한도 확인 필요'}
        </strong>
        {known ? <progress max={100} value={percent} aria-label={`${label} 남은 한도`} /> : null}
      </div>
      {!expired ? (
        <div className="subscription-window-reset">
          {quota.resetAt !== null ? (
            <ResetTime date={quota.resetAt} now={now} />
          ) : (
            '리셋 시각 미확인'
          )}
        </div>
      ) : null}
      <p className="subscription-window-source">
        {quota.sourceObservedAt === null ? '원본 시각 미확인' : '원본 관측 있음'}
        {' · '}
        <time dateTime={quota.receivedAt} title={exactReceipt} aria-label={`조회 ${exactReceipt}`}>
          조회 {LOCAL_TIME.format(received)}
        </time>
        {quota.freshness === 'stale' && !cached ? ' · 오래된 조회' : null}
      </p>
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

  return (
    <section className="subscription-dashboard" aria-labelledby={headingId ?? 'subscription-title'}>
      <header className="subscription-heading">
        {headingId === undefined ? <h2 id="subscription-title">구독 한도</h2> : null}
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
      </header>
      {error ? (
        <p role="status" className="subscription-notice subscription-failure">
          {error}
        </p>
      ) : null}
      {snapshot?.storage === 'unavailable' ? (
        <p className="subscription-notice subscription-failure">구독 기록 저장 불가</p>
      ) : null}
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
              {card ? (
                <span
                  className="subscription-provider-status"
                  data-availability={card.availability}
                >
                  {STATUS[card.availability]}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <section
        className="subscription-detail"
        id="subscription-detail"
        aria-label={`${NAMES[selectedProvider]} 구독 상세`}
      >
        <div className="subscription-detail-heading">
          <h3>남은 한도</h3>
          {selected?.cached && hasWindows ? <p className="subscription-cached">지난 조회</p> : null}
        </div>
        {selected && selected.failure !== 'none' ? (
          <p className="subscription-notice subscription-failure">{failureMessage(selected)}</p>
        ) : null}
        {selected && hasWindows ? (
          <>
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
        {!hasWindows && (!selected || selected.failure === 'none') ? (
          <p className="subscription-empty">
            {loading
              ? '구독 한도를 불러오는 중입니다'
              : error && selectedProvider === 'codex'
                ? 'Codex 한도 갱신으로 다시 확인할 수 있습니다'
                : '표시할 한도가 없습니다'}
          </p>
        ) : null}
      </section>
    </section>
  );
};
