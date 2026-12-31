// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../src/desktop/renderer/src/App.js';
import { assertDomTextPrivacy, forbiddenOutputFixtures } from '../privacyOutput.js';
import { diagnosticsHubFixture } from './helpers/diagnosticFixtures.js';
import { appStatus, installTokenwatchApi, populatedSnapshot } from './helpers/rendererFixtures.js';

const textOf = (element: HTMLElement): string => element.textContent ?? '';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'tokenwatch');
  Reflect.deleteProperty(navigator, 'clipboard');
});

describe('desktop diagnostics hub renderer', () => {
  it('renders setup-needed guidance with exact safe CLI actions', async () => {
    installTokenwatchApi();

    render(<App />);

    const setup = await screen.findByRole('region', { name: '로컬 사용량을 연결하세요' });
    expect(textOf(setup)).toContain('tokenwatch scan --source <source> --path <path>');
    expect(textOf(setup)).toContain('tokenwatch doctor --sources');
    assertDomTextPrivacy(textOf(setup));
  });

  it('renders database-unavailable guidance without raw database details', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => ({
        status: 'database-unavailable',
        dashboard: null,
        privacy: { sanitized: true }
      })),
      getStatus: vi.fn(async () => appStatus('database-unavailable'))
    });

    render(<App />);

    const setup = await screen.findByRole('region', { name: '데이터베이스를 읽을 수 없습니다' });
    expect(within(setup).getByText('tokenwatch doctor', { exact: true })).toBeTruthy();
    assertDomTextPrivacy(textOf(setup));
  });

  it('renders actionable diagnostics and copies an exact safe CLI template', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          diagnosticsHub: diagnosticsHubFixture({
            latestScan: {
              status: 'failed',
              startedAt: '2026-06-07T11:00:00.000Z',
              finishedAt: '2026-06-07T11:00:04.000Z',
              sourceName: 'safe-source-name',
              parserName: 'codex',
              warningCount: 2,
              errorCode: 'parser_error'
            },
            sourceHealth: {
              status: 'failing',
              sourcesWithRuns: 2,
              failedRuns: 1,
              warningRuns: 1,
              interruptedRuns: 1
            },
            pricingSummary: {
              status: 'unknown-costs',
              diagnosticCount: 2,
              unknownCostEventCount: 3,
              unknownCostTokenCount: 600,
              unresolvedModelCount: 2
            },
            budgetSummary: {
              status: 'over',
              diagnosticCount: 1,
              overBudgetCount: 1,
              unknownCostBudgetCount: 0
            },
            sessionSummary: {
              status: 'missing-session-metadata',
              sessionCount: 2,
              eventsWithoutSession: 1,
              maxConcurrentSessions: 2,
              longestContinuousMs: 300_000
            },
            projectSummary: {
              status: 'needs-labels',
              publicProjectCount: 3,
              labeledEventCount: 39,
              unknownProjectEventCount: 3,
              unlabeledWorkspaceHashCount: 2
            },
            recommendedActions: [
              {
                code: 'review-failed-scan',
                priority: 'high',
                copyKey: 'desktop.diagnostics.action.reviewFailedScan',
                command: 'tokenwatch doctor --sources'
              },
              {
                code: 'add-custom-price',
                priority: 'medium',
                copyKey: 'desktop.diagnostics.action.addCustomPrice',
                command:
                  'tokenwatch pricing set --provider <provider> --model <model> --input <usd> --output <usd>'
              },
              {
                code: 'review-budget-threshold',
                priority: 'medium',
                copyKey: 'desktop.diagnostics.action.reviewBudgetThreshold',
                command: 'tokenwatch budget list'
              },
              {
                code: 'inspect-sessions',
                priority: 'low',
                copyKey: 'desktop.diagnostics.action.inspectSessions',
                command: 'tokenwatch summary --group-by session --json'
              },
              {
                code: 'label-projects',
                priority: 'medium',
                copyKey: 'desktop.diagnostics.action.labelProjects',
                command: 'tokenwatch config set project_label <label>'
              }
            ]
          })
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '데이터 진단' }));

    const hub = await screen.findByLabelText('수집과 데이터 상태');
    const collection = within(hub);
    expect(collection.getByRole('heading', { name: '사용 기록 연결됨' })).toBeTruthy();
    expect(collection.getByText('42개')).toBeTruthy();
    expect(collection.getByRole('heading', { name: '마지막 수집 실패' })).toBeTruthy();
    expect(collection.getByText('parser_error')).toBeTruthy();
    expect(
      collection.getByRole('heading', { name: '도구별 수집 상태 실패·중단 있음' })
    ).toBeTruthy();
    const summary = collection.getByText('집계 및 개인정보 보호 상세');
    expect(summary.closest('details')?.open).toBe(false);
    fireEvent.click(summary);
    expect(summary.closest('details')?.open).toBe(true);
    expect(collection.getByRole('heading', { name: '모델 가격 가격 확인 필요' })).toBeTruthy();
    expect(collection.getByRole('heading', { name: '월 예산 예산 한도 도달' })).toBeTruthy();
    expect(
      collection.getByRole('heading', { name: '세션 집계 세션 정보가 없는 기록 포함' })
    ).toBeTruthy();
    expect(
      collection.getByRole('heading', { name: '프로젝트 이름 이름 없는 기록 포함' })
    ).toBeTruthy();
    expect(collection.getByRole('heading', { name: '개인정보 보호 보호 중' })).toBeTruthy();
    expect(textOf(hub)).toContain('화면에는 정제된 사용량과 집계 정보만 전달됩니다.');
    expect(textOf(hub)).toContain('tokenwatch doctor --sources');
    expect(textOf(hub)).toContain(
      'tokenwatch pricing set --provider <provider> --model <model> --input <usd> --output <usd>'
    );
    expect(textOf(hub)).toContain('tokenwatch budget list');
    expect(textOf(hub)).toContain('tokenwatch summary --group-by session --json');
    expect(textOf(hub)).toContain('tokenwatch config set project_label <label>');
    fireEvent.click(collection.getByRole('button', { name: '수집 실패 원인 확인 명령 복사' }));
    expect(await collection.findByText('복사했습니다.')).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith('tokenwatch doctor --sources');
    assertDomTextPrivacy(textOf(hub));
  });

  it('applies a custom UTC range and shows its context on collection diagnostics', async () => {
    const filters = { from: '2026-06-01', to: '2026-06-07' };
    const getSnapshot = vi
      .fn()
      .mockResolvedValueOnce(populatedSnapshot({ diagnosticsHub: diagnosticsHubFixture() }))
      .mockResolvedValueOnce(
        populatedSnapshot({ filters, diagnosticsHub: diagnosticsHubFixture() })
      );
    installTokenwatchApi({
      getSnapshot,
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '데이터 진단' }));

    const range = within(await screen.findByLabelText('UTC 날짜 필터'));
    fireEvent.click(range.getByRole('button', { name: '기간 직접 선택' }));
    fireEvent.change(range.getByLabelText('시작일 (UTC)'), { target: { value: filters.from } });
    fireEvent.change(range.getByLabelText('종료일 (UTC)'), { target: { value: filters.to } });
    fireEvent.click(range.getByRole('button', { name: '기간 적용' }));

    expect(getSnapshot).toHaveBeenLastCalledWith(filters);
    expect(await range.findByText('2026-06-01 ~ 2026-06-07')).toBeTruthy();

    const hub = await screen.findByLabelText('수집과 데이터 상태');
    expect(within(hub).getByText('2026-06-01 ~ 2026-06-07 (UTC)')).toBeTruthy();
    expect(
      within(hub).getByText('날짜 필터와 관계없이 최근 실행을 기준으로 표시합니다.')
    ).toBeTruthy();
  });

  it('protects malicious diagnostics labels, errors, and action payloads in DOM text', async () => {
    const unsafe = forbiddenOutputFixtures.map((fixture) => fixture.sample).join(' ');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          diagnosticsHub: diagnosticsHubFixture({
            latestScan: {
              status: 'failed',
              startedAt: '2026-06-07T11:00:00.000Z',
              finishedAt: null,
              sourceName: unsafe,
              parserName: unsafe,
              warningCount: 1,
              errorCode: unsafe
            },
            recommendedActions: [
              {
                code: 'review-failed-scan',
                priority: 'high',
                copyKey: unsafe,
                command: unsafe
              }
            ]
          })
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '데이터 진단' }));

    const hub = await screen.findByLabelText('수집과 데이터 상태');
    expect(textOf(hub)).toContain('withheld label');
    expect(within(hub).queryByText(unsafe)).toBeNull();
    expect(within(hub).queryByRole('button', { name: '수집 실패 원인 확인 명령 복사' })).toBeNull();
    expect(container.textContent).not.toContain(unsafe);
    assertDomTextPrivacy(textOf(hub));
  });
});
