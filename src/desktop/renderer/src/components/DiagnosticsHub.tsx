import type { MouseEvent, ReactElement, ReactNode } from 'react';

import type { Dashboard, HealthView } from '../types.js';
import { formatCount, formatDateTime, formatDurationMs } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { DiagnosticCommand, diagnosticCommands } from './DiagnosticCommand.js';
import { TokenCount } from './TokenCount.js';

import '../diagnostics.css';
import '../diagnosticPanels.css';

type DiagnosticsHubDto = Dashboard['diagnosticsHub'];
type DiagnosticsAction = DiagnosticsHubDto['recommendedActions'][number];
type FilterState = Dashboard['filters'];
type Detail = {
  readonly label: string;
  readonly value: ReactNode;
};

type TileTone = 'neutral' | 'positive' | 'warning' | 'error';
type DiagnosticStatus =
  | DiagnosticsHubDto['database']['readiness']
  | DiagnosticsHubDto['latestScan']['status']
  | DiagnosticsHubDto['sourceHealth']['status']
  | DiagnosticsHubDto['pricingSummary']['status']
  | DiagnosticsHubDto['budgetSummary']['status']
  | DiagnosticsHubDto['sessionSummary']['status']
  | DiagnosticsHubDto['projectSummary']['status']
  | 'sanitized';

type Tile = {
  readonly title: string;
  readonly status: DiagnosticStatus;
  readonly detail: string;
  readonly details: readonly Detail[];
};

const actionLabels = {
  'run-scan': '사용량 수집 시작',
  'review-failed-scan': '수집 실패 원인 확인',
  'add-custom-price': '모델 단가 직접 등록',
  'retry-pricing-lookup': '가격 조회 다시 확인',
  'review-budget-threshold': '월 예산 한도 확인',
  'set-budget-threshold': '월 예산 설정',
  'inspect-sessions': '세션별 집계 확인',
  'label-projects': '프로젝트 표시 이름 설정'
} as const satisfies Record<DiagnosticsAction['code'], string>;

const actionPriority = {
  high: { label: '우선 확인', tone: 'error' },
  medium: { label: '확인', tone: 'warning' },
  low: { label: '참고', tone: 'neutral' }
} as const satisfies Record<DiagnosticsAction['priority'], { label: string; tone: TileTone }>;

const statusLabels = {
  ready: { text: '연결됨', tone: 'positive' },
  none: { text: '기록 없음', tone: 'neutral' },
  running: { text: '수집 중', tone: 'neutral' },
  completed: { text: '완료', tone: 'positive' },
  interrupted: { text: '중단', tone: 'warning' },
  failed: { text: '실패', tone: 'error' },
  'no-runs': { text: '기록 없음', tone: 'neutral' },
  healthy: { text: '정상', tone: 'positive' },
  warnings: { text: '경고 있음', tone: 'warning' },
  failing: { text: '실패·중단 있음', tone: 'error' },
  'no-events': { text: '기록 없음', tone: 'neutral' },
  complete: { text: '가격 확인됨', tone: 'positive' },
  'unknown-costs': { text: '가격 확인 필요', tone: 'warning' },
  'not-configured': { text: '미설정', tone: 'neutral' },
  ok: { text: '예산 이내', tone: 'positive' },
  over: { text: '예산 한도 도달', tone: 'error' },
  'unknown-costs-present': { text: '가격 미확인 포함', tone: 'warning' },
  'no-sessions': { text: '세션 없음', tone: 'neutral' },
  active: { text: '집계됨', tone: 'positive' },
  'missing-session-metadata': { text: '세션 정보가 없는 기록 포함', tone: 'warning' },
  labeled: { text: '이름 확인됨', tone: 'positive' },
  'needs-labels': { text: '이름 없는 기록 포함', tone: 'warning' },
  sanitized: { text: '보호 중', tone: 'neutral' }
} as const satisfies Record<DiagnosticStatus, { text: string; tone: TileTone }>;

const formatNullableDate = (value: string | null): string =>
  value === null ? '—' : formatDateTime(value);

const filterSummary = (filters: FilterState): string => {
  if (filters.from && filters.to) return `${filters.from} ~ ${filters.to} (UTC)`;
  if (filters.from) return `${filters.from} 이후 (UTC)`;
  if (filters.to) return `${filters.to}까지 (UTC)`;
  return '전체 기간 (UTC)';
};

const databaseTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '사용 기록',
  status: hub.database.readiness,
  detail:
    hub.database.eventCount === 0
      ? '선택한 기간에 저장된 사용 기록이 없습니다.'
      : '선택한 기간의 사용 기록을 읽을 수 있습니다.',
  details: [{ label: '기간 내 이벤트', value: `${formatCount(hub.database.eventCount)}개` }]
});

const latestScanTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '마지막 수집',
  status: hub.latestScan.status,
  detail:
    hub.latestScan.status === 'none'
      ? '아직 수집을 실행한 기록이 없습니다.'
      : `${hub.latestScan.sourceName === null ? '도구 미확인' : formatSafeLabel(hub.latestScan.sourceName)}의 마지막 수집 결과입니다.`,
  details: [
    { label: '시작', value: formatNullableDate(hub.latestScan.startedAt) },
    { label: '종료', value: formatNullableDate(hub.latestScan.finishedAt) },
    {
      label: '파서',
      value: hub.latestScan.parserName === null ? '—' : formatSafeLabel(hub.latestScan.parserName)
    },
    { label: '경고', value: formatCount(hub.latestScan.warningCount) },
    {
      label: '오류 코드',
      value: hub.latestScan.errorCode === null ? '없음' : formatSafeLabel(hub.latestScan.errorCode)
    }
  ]
});

const sourceHealthTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '도구별 수집 상태',
  status: hub.sourceHealth.status,
  detail: '날짜 필터와 관계없이 최근 실행을 기준으로 표시합니다.',
  details: [
    { label: '실행', value: formatCount(hub.database.scanRunCount) },
    { label: '실행한 도구', value: formatCount(hub.sourceHealth.sourcesWithRuns) },
    { label: '실패', value: formatCount(hub.sourceHealth.failedRuns) },
    { label: '중단', value: formatCount(hub.sourceHealth.interruptedRuns) },
    { label: '경고가 있는 실행', value: formatCount(hub.sourceHealth.warningRuns) }
  ]
});

const pricingTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '모델 가격',
  status: hub.pricingSummary.status,
  detail: '선택한 기간에서 가격을 확인하지 못한 사용량을 집계합니다.',
  details: [
    { label: '진단한 모델', value: formatCount(hub.pricingSummary.diagnosticCount) },
    { label: '가격 미확인 이벤트', value: formatCount(hub.pricingSummary.unknownCostEventCount) },
    {
      label: '가격 미확인 토큰',
      value: <TokenCount value={hub.pricingSummary.unknownCostTokenCount} />
    },
    { label: '가격을 찾지 못한 모델', value: formatCount(hub.pricingSummary.unresolvedModelCount) }
  ]
});

const budgetTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '월 예산',
  status: hub.budgetSummary.status,
  detail: '현지 시간 기준 이번 달의 API 환산 비용에서 예산 한도 도달 여부를 확인합니다.',
  details: [
    { label: '설정된 예산', value: formatCount(hub.budgetSummary.diagnosticCount) },
    { label: '한도 도달', value: formatCount(hub.budgetSummary.overBudgetCount) },
    { label: '가격 미확인 포함', value: formatCount(hub.budgetSummary.unknownCostBudgetCount) }
  ]
});

const sessionTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '세션 집계',
  status: hub.sessionSummary.status,
  detail: '선택한 기간의 기록을 세션별로 묶어 활동 시간을 집계합니다.',
  details: [
    { label: '세션', value: formatCount(hub.sessionSummary.sessionCount) },
    { label: '세션 정보 없는 이벤트', value: formatCount(hub.sessionSummary.eventsWithoutSession) },
    { label: '최대 동시 세션', value: formatCount(hub.sessionSummary.maxConcurrentSessions) },
    { label: '최장 연속 활동', value: formatDurationMs(hub.sessionSummary.longestContinuousMs) }
  ]
});

const projectTile = (hub: DiagnosticsHubDto): Tile => ({
  title: '프로젝트 이름',
  status: hub.projectSummary.status,
  detail: '직접 설정한 표시 이름으로 사용 기록을 분류합니다.',
  details: [
    { label: '이름이 있는 프로젝트', value: formatCount(hub.projectSummary.publicProjectCount) },
    { label: '이름이 있는 이벤트', value: formatCount(hub.projectSummary.labeledEventCount) },
    {
      label: '이름이 없는 이벤트',
      value: formatCount(hub.projectSummary.unknownProjectEventCount)
    },
    {
      label: '이름이 없는 작업 공간',
      value: formatCount(hub.projectSummary.unlabeledWorkspaceHashCount)
    }
  ]
});

const privacyTile: Tile = {
  title: '개인정보 보호',
  status: 'sanitized',
  detail: '화면에는 정제된 사용량과 집계 정보만 전달됩니다.',
  details: []
};

const DiagnosticsTile = ({ tile }: { readonly tile: Tile }): ReactElement => {
  const status = statusLabels[tile.status];
  return (
    <section className="detail-status-row">
      <div className="detail-status-copy">
        <h3>
          {tile.title}{' '}
          <span className="detail-badge" data-tone={status.tone}>
            {status.text}
          </span>
        </h3>
        <p>{tile.detail}</p>
      </div>
      {tile.details.length > 0 ? (
        <dl className="diagnostics-hub-fields">
          {tile.details.map((detail) => (
            <div key={detail.label}>
              <dt>{detail.label}</dt>
              <dd>{detail.value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  );
};

const ActionRow = ({ action }: { readonly action: DiagnosticsAction }): ReactElement => {
  const { code, command, priority } = action;
  const label = actionLabels[code];
  const supported =
    code !== 'retry-pricing-lookup' && command === diagnosticCommands[code].template;

  return (
    <li>
      <div className="detail-action-title">
        <span>{label}</span>
        <span className="detail-badge" data-tone={actionPriority[priority].tone}>
          {actionPriority[priority].label}
        </span>
      </div>
      {supported ? <DiagnosticCommand action={code} label={label} /> : null}
      {code === 'retry-pricing-lookup' ? <p>네트워크 연결과 가격 출처를 확인하세요.</p> : null}
    </li>
  );
};

const focusDiagnosticHeading = (event: MouseEvent<HTMLAnchorElement>): void => {
  event.preventDefault();
  document.getElementById(event.currentTarget.hash.slice(1))?.focus();
};

export const DiagnosticsHub = ({
  dashboard,
  onViewChange
}: {
  readonly dashboard: Dashboard;
  readonly onViewChange?: (view: HealthView) => void;
}): ReactElement => {
  const hub = dashboard.diagnosticsHub;
  return (
    <article
      className="analytics-card detail-panel diagnostic-collection"
      aria-label="수집과 데이터 상태"
    >
      <div className="detail-heading">
        <h2>수집과 데이터 상태</h2>
        <span>{filterSummary(dashboard.filters)}</span>
      </div>
      <div className="detail-status-list">
        {[databaseTile(hub), latestScanTile(hub), sourceHealthTile(hub)].map((tile) => (
          <DiagnosticsTile key={tile.title} tile={tile} />
        ))}
      </div>
      {dashboard.recentScanRuns.length > 0 || hub.recommendedActions.length > 0 ? (
        <div className="diagnostic-view-links">
          {hub.recommendedActions.length > 0 ? (
            <a
              className="workspace-link"
              href="#recommended-diagnostic-actions"
              onClick={focusDiagnosticHeading}
            >
              권장 조치 보기
            </a>
          ) : null}
          {dashboard.recentScanRuns.length > 0 ? (
            <a className="workspace-link" href="#recent-scan-runs" onClick={focusDiagnosticHeading}>
              최근 수집 기록 보기
            </a>
          ) : null}
        </div>
      ) : null}
      <section className="detail-actions" aria-labelledby="recommended-diagnostic-actions">
        <div className="detail-heading">
          <h3 id="recommended-diagnostic-actions" tabIndex={-1}>
            권장 조치
          </h3>
        </div>
        {hub.recommendedActions.length === 0 ? (
          <p>현재 권장 조치가 없습니다.</p>
        ) : (
          <ul>
            {hub.recommendedActions.map((action) => (
              <ActionRow key={action.code} action={action} />
            ))}
          </ul>
        )}
      </section>
      {onViewChange ? (
        <div className="diagnostic-view-links">
          <button className="workspace-link" onClick={() => onViewChange('pricing')} type="button">
            비용·예산 보기
          </button>
          <button className="workspace-link" onClick={() => onViewChange('sessions')} type="button">
            세션 보기
          </button>
        </div>
      ) : null}
      <details className="diagnostic-summary">
        <summary>집계 및 개인정보 보호 상세</summary>
        {[pricingTile(hub), budgetTile(hub), sessionTile(hub), projectTile(hub), privacyTile].map(
          (tile) => (
            <DiagnosticsTile key={tile.title} tile={tile} />
          )
        )}
      </details>
    </article>
  );
};
