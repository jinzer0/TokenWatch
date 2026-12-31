// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DesktopDashboardSnapshot } from '../../src/desktop/shared/contracts.js';
import { App } from '../../src/desktop/renderer/src/App.js';
import { containsPrivacySentinel, privacySentinels } from '../helpers.js';
import {
  appStatus,
  breakdown,
  createDeferred,
  dashboardFixture,
  installTokenwatchApi,
  populatedSnapshot,
  sessionIntervalFixture,
  setupSnapshot,
  unsafePath,
  unsafeSql
} from './helpers/rendererFixtures.js';
import { pricingDiagnosticFixture } from './helpers/diagnosticFixtures.js';

const textOf = (element: HTMLElement): string => element.textContent ?? '';

const openView = (name: '사용량 개요' | '도구·모델' | '일별 기록' | '데이터 진단'): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

const openHealth = async (
  name: '수집 상태' | '비용·예산' | '세션' | '추가 분석'
): Promise<void> => {
  openView('데이터 진단');
  const tabs = await screen.findByRole('group', { name: '진단 종류' });
  fireEvent.click(within(tabs).getByRole('button', { name }));
};

const chooseDimension = async (name: '도구' | '모델' | '에이전트' | '도구 이름'): Promise<void> => {
  const dimensions = await screen.findByRole('group', { name: '집계 기준' });
  fireEvent.click(within(dimensions).getByRole('button', { name }));
};

const breakdownRowLabels = (table: HTMLElement): string[] =>
  within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => textOf(within(row).getByRole('button', { name: /상세 보기$/ })));

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'tokenwatch');
});

describe('desktop renderer shell', () => {
  it('renders an observable loading state while the preload snapshot is pending', async () => {
    const snapshot = createDeferred<DesktopDashboardSnapshot>();
    installTokenwatchApi({ getSnapshot: () => snapshot.promise });

    render(<App />);

    expect(screen.getByText('로컬 사용량을 불러오는 중입니다.')).toBeTruthy();
    expect(screen.getByRole('button', { name: '로컬 데이터 새로고침' })).toHaveProperty(
      'disabled',
      true
    );

    await act(async () => snapshot.resolve(setupSnapshot()));
  });

  it('renders usage metrics, trends, records, and diagnostics from the typed preload DTO', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => populatedSnapshot()),
      refresh: vi.fn(async () => populatedSnapshot()),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    expect(screen.getByRole('heading', { name: 'TokenWatch' })).toBeTruthy();
    const summary = await screen.findByLabelText('선택 기간 사용량 요약');
    expect(textOf(screen.getByRole('status', { name: '로컬 데이터 상태' }))).toContain(
      '로컬 데이터 연결됨'
    );
    expect(screen.getByLabelText('마지막 갱신').getAttribute('datetime')).toBe(
      '2026-06-07T12:00:00.000Z'
    );

    expect(textOf(summary)).toContain('총 토큰123,456');
    expect(textOf(summary)).toContain('API 환산 비용$12.34');
    expect(textOf(summary)).toContain('가격 확인분');
    expect(textOf(summary)).toContain('사용 이벤트42');

    const tools = screen.getByRole('table', { name: '도구별 사용량과 API 환산 비용' });
    expect(textOf(within(tools).getByRole('row', { name: /safe-source-alt/ }))).toContain('23,456');

    const usageChart = screen.getByRole('img', { name: '일별 토큰 추이' });
    expect(usageChart.querySelector('path.chart-line')?.getAttribute('d')).toBe(
      'M 24 108 L 160 80 L 296 24'
    );
    fireEvent.click(screen.getByRole('button', { name: 'API 비용' }));
    expect(screen.getByRole('img', { name: '일별 API 환산 비용 추이' })).toBeTruthy();
    fireEvent.click(screen.getByText('차트 수치 보기'));
    expect(textOf(screen.getByLabelText('일별 API 환산 비용 추이 data'))).toContain(
      '2026-06-07: $4.44 · 가격 확인분'
    );

    const filters = screen.getByLabelText('UTC 날짜 필터');
    fireEvent.click(within(filters).getByRole('button', { name: '기간 직접 선택' }));
    expect(within(filters).getByLabelText('시작일 (UTC)')).toBeTruthy();
    expect(within(filters).getByLabelText('종료일 (UTC)')).toBeTruthy();

    openView('도구·모델');
    const modelTable = screen.getByRole('table', { name: '모델 집계' });
    expect(textOf(within(modelTable).getByRole('row', { name: /safe-model-beta/ }))).toContain(
      '33,456'
    );
    await chooseDimension('도구 이름');
    const sourceNameTable = screen.getByRole('table', { name: '도구 이름 집계' });
    expect(
      textOf(within(sourceNameTable).getByRole('row', { name: /safe-source-name-alt/ }))
    ).toContain('43,456');

    openView('일별 기록');
    const dailyTable = screen.getByRole('table', { name: '일별 토큰과 API 환산 비용' });
    expect(textOf(within(dailyTable).getByRole('row', { name: /2026-06-07/ }))).toContain(
      '4,00020$4.44가격 확인분'
    );

    await openHealth('세션');
    const sessions = screen.getByRole('article', { name: '세션 활동' });
    expect(textOf(sessions)).toContain('세션 수');
    expect(textOf(sessions)).toContain('2');
    expect(textOf(sessions)).toContain('세션 미분류 이벤트');
    expect(textOf(sessions)).toContain('1');
    const sessionList = within(sessions).getByRole('region', { name: '세션 목록' });
    expect(within(sessionList).getByText('hashed-s…lpha')).toBeTruthy();
    const sessionDetail = within(sessionList).getByText('hashed-s…beta').closest('summary');
    expect(sessionDetail).not.toBeNull();
    if (sessionDetail) fireEvent.click(sessionDetail);
    expect(await within(sessionList).findByText('가격 미확인')).toBeTruthy();

    await openHealth('비용·예산');
    const diagnostics = screen.getByRole('article', { name: '비용 및 가격 진단' });
    expect(textOf(diagnostics)).toContain('이번 달');
    expect(textOf(diagnostics)).toContain('$12.34');
    expect(textOf(diagnostics)).toContain('$10.00');
    expect(textOf(diagnostics)).toContain('예산 한도 도달');
    expect(textOf(diagnostics)).toContain('budget_threshold_exceeded');
    fireEvent.click(
      within(diagnostics).getByRole('button', { name: 'safe-model-alpha 가격 상세' })
    );
    expect(textOf(diagnostics)).toContain('정확히 일치');
    expect(textOf(diagnostics)).toContain('가격 조회 결과 저장됨');
    expect(textOf(diagnostics)).toContain('litellm:openai:safe-model-alpha');
    expect(textOf(diagnostics)).toContain('추가 조치 없음');
  });

  it('renders populated insights and all-events rolling trend cards from the dashboard DTO', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => populatedSnapshot()),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    await openHealth('추가 분석');
    const panel = screen.getByLabelText('Insights and trends panel');
    expect(textOf(panel)).toContain('캐시 적중률');
    expect(textOf(panel)).toContain('28%');
    expect(textOf(panel)).toContain('가격 미확인 사용량');
    expect(textOf(panel)).toContain('1건');
    expect(textOf(panel)).toContain('140 토큰');
    expect(textOf(panel)).toContain('가격 확인분 추정 비용 $12.34');
    expect(textOf(panel)).toContain('주요 비용 요인');
    expect(textOf(panel)).toContain('safe-model-alpha');
    expect(textOf(panel)).toContain('비용 비중 높음');
    expect(textOf(panel)).toContain('전체 기록 기준');
    expect(textOf(panel)).toContain('7일 토큰');
    expect(textOf(panel)).toContain('+37.17%');
    expect(textOf(panel)).toContain('7일 API 추정 비용');
    expect(textOf(panel)).toContain('가격 미확인');
    expect(textOf(panel)).toContain('30일 토큰');
    expect(textOf(panel)).toContain('-16.67%');
    expect(textOf(panel)).toContain('30일 API 추정 비용');
    expect(textOf(panel)).toContain('-10%');
    expect(textOf(panel)).not.toContain('$0.00');
    expect(containsPrivacySentinel(textOf(panel))).toBe(false);
  });

  it('renders no-data and unknown-price insight DTOs without zero-dollar fallback', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          insights: {
            window: '7d',
            range: {
              from: '2026-05-31T12:00:00.000Z',
              to: '2026-06-07T12:00:00.000Z'
            },
            cards: {
              totals: {
                events: 0,
                tokens: 0,
                inputTokens: 0,
                outputTokens: 0,
                cachedTokens: 0,
                reasoningTokens: 0,
                estimatedCostUsd: null,
                knownEstimatedCostUsd: null,
                unknownCostEvents: 0,
                unknownCostTokens: 0
              },
              cacheHitRatio: {
                status: 'insufficient-data',
                value: null
              },
              unknownPricingImpact: {
                unknownCostEvents: 0,
                unknownCostTokens: 0,
                unknownTokenShare: 0,
                knownEstimatedCostUsd: null
              },
              reasoningToOutputRatio: {
                status: 'insufficient-data',
                value: null
              },
              budgetPressure: {
                status: 'unknown-costs-present',
                ratio: null,
                knownSpendUsd: null,
                thresholdUsd: null,
                unknownCostEvents: 2,
                unknownCostTokens: 600
              }
            },
            topRows: {
              models: [],
              sources: [],
              sourceNames: [],
              projects: []
            },
            costDriverCandidates: [],
            warnings: ['unknown_pricing_present'],
            confidence: {
              level: 'low',
              reasons: ['insufficient_data']
            },
            privacy: { sanitized: true }
          },
          trends: {
            trendScope: 'all-events-rolling',
            label: 'all-events rolling trend',
            windows: [],
            privacy: { sanitized: true }
          }
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    await openHealth('추가 분석');
    const panel = screen.getByLabelText('Insights and trends panel');
    expect(textOf(panel)).toContain('캐시 적중률');
    expect(textOf(panel)).toContain('데이터 부족');
    expect(textOf(panel)).toContain('가격 미확인 사용량');
    expect(textOf(panel)).toContain('0건');
    expect(textOf(panel)).toContain('0 토큰');
    expect(textOf(panel)).not.toContain('2건');
    expect(textOf(panel)).not.toContain('600 토큰');
    expect(textOf(panel)).toContain('집계된 비용 요인 없음');
    expect(textOf(panel)).toContain('비교할 기간 데이터가 없습니다.');
    expect(container.textContent).not.toContain('$0.00');
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
  });

  it('withholds privacy sentinels from insight labels and trend rows', async () => {
    const unsafeSentinel = ['RAW_PATH', '_SENTINEL_DO_NOT_LEAK'].join('');
    const dashboard = dashboardFixture();
    const firstTrendWindow = dashboard.trends.windows[0];
    if (!firstTrendWindow) throw new Error('missing trend fixture window');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          insights: {
            ...dashboard.insights,
            costDriverCandidates: [
              {
                label: unsafeSentinel,
                pricingStatus: 'unknown',
                knownTokens: 0,
                knownCostUsd: null,
                effectiveCostPerMillionTokens: null,
                knownSpendShare: null,
                expensiveRelativeToMedian: false,
                spendDriverCandidate: false
              }
            ]
          },
          trends: {
            trendScope: 'all-events-rolling',
            label: 'all-events rolling trend',
            windows: [
              {
                ...firstTrendWindow,
                chartRows: [
                  {
                    category: 'model',
                    label: unsafePath,
                    metric: 'tokens',
                    current: {
                      events: 1,
                      tokens: 100,
                      estimatedCostUsd: null,
                      knownEstimatedCostUsd: null,
                      unknownCostEvents: 1,
                      unknownCostTokens: 100
                    },
                    previous: {
                      events: 0,
                      tokens: 0,
                      estimatedCostUsd: null,
                      knownEstimatedCostUsd: null,
                      unknownCostEvents: 0,
                      unknownCostTokens: 0
                    },
                    deltaPercent: null,
                    direction: 'new'
                  }
                ]
              }
            ]
          }
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    await openHealth('추가 분석');
    const panel = screen.getByLabelText('Insights and trends panel');
    expect(textOf(panel)).toContain('withheld label');
    expect(container.textContent).not.toContain(unsafeSentinel);
    expect(container.textContent).not.toContain(unsafePath);
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
  });

  it('applies valid UTC date filters through the typed preload API', async () => {
    const getSnapshot = vi
      .fn()
      .mockResolvedValueOnce(populatedSnapshot())
      .mockResolvedValueOnce(
        populatedSnapshot({
          filters: { from: '2026-05-01', to: '2026-05-01' },
          totals: { events: 2, tokens: 300 },
          dateRange: {
            start: '2026-05-01T00:00:00.000Z',
            end: '2026-05-01T23:59:59.999Z'
          },
          usageSeries: [
            {
              key: '2026-05-01',
              events: 2,
              tokens: 300,
              inputTokens: 100,
              outputTokens: 150,
              cachedTokens: 50,
              estimatedCostUsd: 0.3,
              unknownCostEvents: 0
            }
          ],
          costSeries: [
            {
              key: '2026-05-01',
              estimatedCostUsd: 0.3,
              unknownCostEvents: 0
            }
          ]
        })
      );
    installTokenwatchApi({
      getSnapshot,
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    const filters = await screen.findByLabelText('UTC 날짜 필터');
    fireEvent.click(within(filters).getByRole('button', { name: '기간 직접 선택' }));
    const fromDate = within(filters).getByLabelText<HTMLInputElement>('시작일 (UTC)');
    const toDate = within(filters).getByLabelText<HTMLInputElement>('종료일 (UTC)');
    await waitFor(() => {
      expect(fromDate.value).toBe('');
      expect(toDate.value).toBe('');
    });
    fireEvent.change(fromDate, {
      target: { value: '2026-05-01' }
    });
    fireEvent.change(toDate, {
      target: { value: '2026-05-01' }
    });
    fireEvent.click(
      within(filters).getByRole('button', {
        name: '기간 적용'
      })
    );

    await waitFor(() =>
      expect(getSnapshot).toHaveBeenLastCalledWith({
        from: '2026-05-01',
        to: '2026-05-01'
      })
    );
    await waitFor(() =>
      expect(textOf(screen.getByLabelText('선택 기간 사용량 요약'))).toContain('총 토큰300')
    );
    expect(textOf(within(filters).getByRole('status'))).toBe('2026-05-01UTC');
    expect(
      within(filters).getByRole('button', { name: '기간 직접 선택' }).getAttribute('aria-expanded')
    ).toBe('false');
  });

  it('blocks invalid UTC date ranges before calling preload', async () => {
    const getSnapshot = vi.fn(async () => populatedSnapshot());
    const refresh = vi.fn(async () => populatedSnapshot());
    installTokenwatchApi({
      getSnapshot,
      refresh,
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    const filters = await screen.findByLabelText('UTC 날짜 필터');
    fireEvent.click(within(filters).getByRole('button', { name: '기간 직접 선택' }));
    await waitFor(() =>
      expect(
        within(filters).getByRole('button', { name: '기간 적용' }).hasAttribute('disabled')
      ).toBe(false)
    );
    fireEvent.change(within(filters).getByLabelText('시작일 (UTC)'), {
      target: { value: '2026-05-02' }
    });
    fireEvent.change(within(filters).getByLabelText('종료일 (UTC)'), {
      target: { value: '2026-05-01' }
    });
    fireEvent.click(
      within(filters).getByRole('button', {
        name: '기간 적용'
      })
    );

    expect(textOf(within(filters).getByRole('alert'))).toContain('시작일이 종료일보다 늦습니다.');
    expect(getSnapshot).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('renders empty filtered analytics without setup-state confusion', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          filters: { from: '2026-05-03', to: '2026-05-03' },
          totals: {
            events: 0,
            tokens: 0,
            inputTokens: 0,
            outputTokens: 0,
            cachedTokens: 0,
            estimatedCostUsd: null,
            sources: 0,
            sourceNames: 0,
            models: 0,
            agents: 0,
            unknownCostEvents: 0
          },
          dateRange: { start: null, end: null },
          top: {
            model: null,
            agent: null,
            source: null,
            sourceName: null
          },
          usageSeries: [],
          costSeries: [],
          byModel: [],
          byAgent: [],
          bySource: [],
          bySourceName: [],
          unknownPricingCount: 0,
          sessionMetrics: {
            sessionCount: 0,
            totalWallDurationMs: 0,
            totalActiveDurationMs: 0,
            longestSessionMs: 0,
            longestContinuousMs: 0,
            maxConcurrentSessions: 0,
            eventsWithoutSession: 0
          },
          sessionIntervals: []
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    const empty = await screen.findByRole('region', { name: '선택한 기간에 사용 기록이 없습니다' });
    expect(within(empty).getByRole('button', { name: '전체 기록 보기' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: '로컬 사용량을 연결하세요' })).toBeNull();

    openView('일별 기록');
    expect(screen.getByRole('region', { name: '선택한 기간에 사용 기록이 없습니다' })).toBeTruthy();

    await openHealth('세션');
    expect(textOf(screen.getByRole('region', { name: '세션 목록' }))).toContain(
      '선택한 기간에 세션 기록이 없습니다.'
    );
  });

  it('withholds unsafe session-adjacent labels in the session table', async () => {
    const rawSessionSentinel = ['RAW_SESSION', '_SENTINEL_DO_NOT_LEAK'].join('');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          sessionIntervals: [
            sessionIntervalFixture({
              sessionIdHash: rawSessionSentinel,
              source: unsafePath
            })
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    await openHealth('세션');
    const sessionTable = screen.getByRole('region', { name: '세션 목록' });
    expect(textOf(sessionTable)).toContain('표시할 수 없음');
    expect(container.textContent).not.toContain(rawSessionSentinel);
    expect(container.textContent).not.toContain(unsafePath);
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
  });

  it('sorts breakdown tables deterministically by numeric and string columns', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          byAgent: [
            breakdown('zeta-agent', 5, 500),
            breakdown('alpha-agent', 50, 100),
            breakdown('middle-agent', 20, 300)
          ],
          bySource: [
            breakdown('source-low-events', 1, 1000),
            breakdown('source-high-events', 9, 200),
            breakdown('source-mid-events', 5, 500)
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    openView('도구·모델');
    await chooseDimension('에이전트');
    const agentTable = screen.getByRole('table', { name: '에이전트 집계' });
    expect(breakdownRowLabels(agentTable)).toEqual(['zeta-agent', 'middle-agent', 'alpha-agent']);

    fireEvent.click(
      within(agentTable).getByRole('button', {
        name: '그룹 기준 정렬'
      })
    );
    expect(breakdownRowLabels(agentTable)).toEqual(['alpha-agent', 'middle-agent', 'zeta-agent']);

    await chooseDimension('도구');
    const sourceTable = screen.getByRole('table', { name: '도구 집계' });
    fireEvent.click(
      within(sourceTable).getByRole('button', {
        name: '이벤트 기준 정렬'
      })
    );
    expect(breakdownRowLabels(sourceTable)).toEqual([
      'source-high-events',
      'source-mid-events',
      'source-low-events'
    ]);
  });

  it('selects a total-token sorted model row and shows aggregate-only drilldown fields', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          byModel: [
            breakdown('safe-model-medium', 7, 50000),
            breakdown('safe-model-large', 11, 90000),
            breakdown('safe-model-small', 3, 10000)
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    openView('도구·모델');
    const modelTable = await screen.findByRole('table', { name: '모델 집계' });
    expect(breakdownRowLabels(modelTable)).toEqual([
      'safe-model-large',
      'safe-model-medium',
      'safe-model-small'
    ]);

    fireEvent.click(
      within(modelTable).getByRole('button', { name: 'safe-model-medium 상세 보기' })
    );
    const drilldown = screen.getByLabelText('그룹 상세');
    expect(within(drilldown).getByRole('heading', { name: 'safe-model-medium' })).toBeTruthy();

    fireEvent.click(
      within(modelTable).getByRole('button', {
        name: 'safe-model-large 상세 보기'
      })
    );

    expect(within(drilldown).getByRole('heading', { name: 'safe-model-large' })).toBeTruthy();
    expect(textOf(drilldown)).toContain('이벤트11');
    expect(textOf(drilldown)).toContain('입력 토큰45,000');
    expect(textOf(drilldown)).toContain('출력 토큰30,000');
    expect(textOf(drilldown)).toContain('캐시 토큰15,000');
    expect(textOf(drilldown)).toContain('추론 토큰0');
    expect(textOf(drilldown)).toContain('총 토큰90,000');
    expect(textOf(drilldown)).toContain('API 환산 비용$0.90');
    expect(textOf(drilldown)).toContain('대표 모델safe-model');
    expect(textOf(drilldown)).toContain('대표 에이전트safe-agent');
  });

  it('withholds sentinel-like and path-like breakdown labels from tables and drilldowns', async () => {
    const unsafeSentinel = ['PROMPT', '_SENTINEL_DO_NOT_LEAK'].join('');
    const unsafeMetadata = ['metadata', ' JSON'].join('');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          top: { model: unsafeSentinel, agent: unsafeMetadata },
          byModel: [
            {
              ...breakdown(unsafePath, 4, 4000),
              topModel: unsafeSentinel,
              topAgent: unsafeMetadata
            },
            breakdown('safe-visible-model', 2, 2000)
          ],
          byAgent: [breakdown(unsafeSentinel, 3, 3000)],
          bySource: [breakdown(unsafeSql, 5, 5000)],
          bySourceName: [breakdown(unsafeMetadata, 6, 6000)]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    openView('도구·모델');
    const modelTable = await screen.findByRole('table', { name: '모델 집계' });
    expect(textOf(modelTable)).toContain('withheld label');
    expect(container.textContent).not.toContain(unsafePath);
    expect(container.textContent).not.toContain(unsafeSql);
    expect(container.textContent).not.toContain(unsafeSentinel);
    expect(container.textContent).not.toContain(unsafeMetadata);

    fireEvent.click(
      within(modelTable).getByRole('button', {
        name: 'withheld label 상세 보기'
      })
    );

    const drilldown = screen.getByLabelText('그룹 상세');
    expect(textOf(drilldown)).toContain('withheld label');
    expect(textOf(drilldown)).not.toContain(unsafePath);
    expect(textOf(drilldown)).not.toContain(unsafeSentinel);
    expect(textOf(drilldown)).not.toContain(unsafeMetadata);

    for (const dimension of ['에이전트', '도구', '도구 이름'] as const) {
      await chooseDimension(dimension);
      const table = screen.getByRole('table', { name: `${dimension} 집계` });
      expect(within(table).getByRole('button', { name: 'withheld label 상세 보기' })).toBeTruthy();
      expect(container.textContent).not.toContain(unsafeSql);
      expect(container.textContent).not.toContain(unsafeSentinel);
      expect(container.textContent).not.toContain(unsafeMetadata);
    }
  });

  it('renders empty chart states with deterministic accessible SVG output', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          usageSeries: [],
          costSeries: [],
          byModel: [],
          bySourceName: []
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    const usageChart = await screen.findByRole('img', {
      name: '일별 토큰 추이'
    });
    expect(usageChart.querySelector('path.chart-line')).toBeNull();
    fireEvent.click(screen.getByText('차트 수치 보기'));
    expect(textOf(screen.getByLabelText('일별 토큰 추이 data'))).toContain(
      '표시할 사용 기록이 없습니다'
    );

    openView('도구·모델');
    const models = screen.getByRole('table', { name: '모델 집계' });
    expect(textOf(models)).toContain('선택한 기간에 사용량이 없습니다.');
    expect(textOf(screen.getByLabelText('그룹 상세'))).toContain('상세를 표시할 그룹이 없습니다.');
  });

  it('renders a single-point line chart deterministically', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          usageSeries: [
            {
              key: '2026-06-07',
              events: 1,
              tokens: 500,
              inputTokens: 250,
              outputTokens: 200,
              cachedTokens: 50,
              estimatedCostUsd: 0.5,
              unknownCostEvents: 0
            }
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    const usageChart = await screen.findByRole('img', {
      name: '일별 토큰 추이'
    });
    expect(usageChart.querySelector('path.chart-line')?.getAttribute('d')).toBe('M 160 24');
    expect(usageChart.querySelector('circle.chart-point')?.getAttribute('cx')).toBe('160');
    expect(usageChart.querySelector('circle.chart-point')?.getAttribute('cy')).toBe('24');
  });

  it('renders unknown cost as unknown and never as a zero-dollar amount', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          totals: {
            estimatedCostUsd: null,
            knownEstimatedCostUsd: null,
            unknownCostEvents: 3
          },
          costSeries: [
            {
              key: '2026-06',
              estimatedCostUsd: null,
              knownEstimatedCostUsd: null,
              unknownCostEvents: 3,
              unknownCostTokens: 600
            },
            {
              key: '2026-06-07',
              estimatedCostUsd: null,
              knownEstimatedCostUsd: null,
              unknownCostEvents: 1,
              unknownCostTokens: 200
            }
          ],
          unknownPricingCount: 3,
          pricingDiagnostics: [
            pricingDiagnosticFixture({
              model: 'unknown-price-model',
              diagnosticStatus: 'unresolved',
              cacheStatus: 'not-cached',
              pricingSource: 'unknown',
              pricingConfidence: 'none',
              matchedKey: null,
              estimatedCostUsd: null,
              unknownCostEventCount: 3,
              unknownCostTokenCount: 600,
              recommendedAction: 'add custom price'
            })
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    const summary = await screen.findByLabelText('선택 기간 사용량 요약');
    expect(textOf(summary)).toContain('API 환산 비용가격 미확인');
    expect(textOf(summary)).not.toContain('$0.00');
    fireEvent.click(screen.getByRole('button', { name: 'API 비용' }));
    fireEvent.click(screen.getByText('차트 수치 보기'));
    expect(textOf(screen.getByLabelText('일별 API 환산 비용 추이 data'))).toContain(
      '가격 미확인 · 이벤트 3개'
    );
    expect(container.textContent).not.toContain('$0.00');

    await openHealth('비용·예산');
    expect(textOf(screen.getByRole('article', { name: '비용 및 가격 진단' }))).toContain(
      '가격 미확인'
    );
    expect(container.textContent).not.toContain('$0.00');
  });

  it('renders no-threshold and pricing no-match diagnostics without unsafe labels or refresh controls', async () => {
    const unsafeMatchedKey = ['RAW_PATH', '_SENTINEL_DO_NOT_LEAK'].join('');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          budgetDiagnostics: [],
          pricingDiagnostics: [
            pricingDiagnosticFixture({
              provider: unsafePath,
              model: unsafeMatchedKey,
              diagnosticStatus: 'negative-cache',
              cacheStatus: 'negative-cache',
              pricingSource: 'unknown',
              pricingConfidence: 'none',
              matchedKey: unsafeMatchedKey,
              totalTokens: 300,
              estimatedCostUsd: null,
              unknownCostEventCount: 1,
              unknownCostTokenCount: 300,
              recommendedAction: 'add custom price'
            })
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    await openHealth('비용·예산');
    const diagnostics = screen.getByRole('article', { name: '비용 및 가격 진단' });
    expect(textOf(diagnostics)).toContain('설정된 월 예산이 없습니다');
    fireEvent.click(within(diagnostics).getByRole('button', { name: 'withheld label 가격 상세' }));
    expect(textOf(diagnostics)).toContain('일치 가격 없음이 저장됨');
    expect(textOf(diagnostics)).toContain('모델 단가를 직접 등록하세요.');
    expect(textOf(diagnostics)).toContain('가격 미확인');
    expect(textOf(diagnostics)).toContain('withheld label');
    expect(textOf(diagnostics)).not.toContain('pricing refresh');
    expect(textOf(diagnostics)).not.toContain('provider credentials');
    expect(container.textContent).not.toContain(unsafePath);
    expect(container.textContent).not.toContain(unsafeMatchedKey);
    expect(container.textContent).not.toContain('$0.00');
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
  });

  it.each([
    { filters: { from: null, to: '2026-06-07' }, expected: '2026-06-07까지UTC' },
    { filters: { from: '2026-06-01', to: null }, expected: '2026-06-01부터UTC' }
  ])('represents an open-ended UTC date filter faithfully', async ({ filters, expected }) => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => populatedSnapshot({ filters })),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    const panel = await screen.findByLabelText('UTC 날짜 필터');
    expect(textOf(within(panel).getByRole('status'))).toBe(expected);
  });

  it('withholds unsafe chart keys before rendering chart text', async () => {
    const unsafePrompt = ['PROMPT', '_SENTINEL_DO_NOT_LEAK'].join('');
    const unsafeRawPath = ['RAW_PATH', '_SENTINEL_DO_NOT_LEAK'].join('');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          usageSeries: [
            {
              key: unsafePath,
              events: 1,
              tokens: 100,
              inputTokens: 40,
              outputTokens: 50,
              cachedTokens: 10,
              estimatedCostUsd: 0.1,
              unknownCostEvents: 0
            }
          ],
          costSeries: [
            {
              key: unsafePrompt,
              estimatedCostUsd: 0.1,
              knownEstimatedCostUsd: 0.1,
              unknownCostEvents: 0,
              unknownCostTokens: 0
            }
          ],
          byModel: [breakdown(unsafeRawPath, 2, 200)],
          bySourceName: [breakdown(unsafeSql, 3, 300)]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    await screen.findByRole('img', { name: '일별 토큰 추이' });
    fireEvent.click(screen.getByText('차트 수치 보기'));
    const usageChartData = screen.getByLabelText('일별 토큰 추이 data');
    expect(textOf(usageChartData)).toContain('withheld label: 100 토큰 · 이벤트 1개');
    expect(container.textContent).not.toContain(unsafePath);

    fireEvent.click(screen.getByRole('button', { name: 'API 비용' }));
    const costChartData = screen.getByLabelText('일별 API 환산 비용 추이 data');
    expect(textOf(costChartData)).toContain('withheld label: $0.10');
    expect(container.textContent).not.toContain(unsafePrompt);

    openView('일별 기록');
    const dailyTable = screen.getByRole('table', { name: '일별 토큰과 API 환산 비용' });
    expect(within(dailyTable).getByRole('rowheader', { name: 'withheld label' })).toBeTruthy();
    expect(container.textContent).not.toContain(unsafePath);

    openView('도구·모델');
    const models = screen.getByRole('table', { name: '모델 집계' });
    expect(textOf(models)).toContain('withheld label');
    expect(container.textContent).not.toContain(unsafeRawPath);

    await chooseDimension('도구 이름');
    const sourceNames = screen.getByRole('table', { name: '도구 이름 집계' });
    expect(textOf(sourceNames)).toContain('withheld label');
    expect(container.textContent).not.toContain(unsafeSql);
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
  });

  it('renders setup-needed copy without raw local locations', async () => {
    installTokenwatchApi();

    render(<App />);

    const setup = await screen.findByRole('region', { name: '로컬 사용량을 연결하세요' });
    expect(textOf(setup)).toContain('tokenwatch doctor --sources');
    expect(within(setup).getByRole('button', { name: '로컬 데이터 다시 확인' })).toBeTruthy();
    expect(textOf(screen.getByRole('status', { name: '로컬 데이터 상태' }))).toContain(
      '로컬 사용량 수집 필요'
    );
    expect(screen.queryByLabelText('마지막 갱신')).toBeNull();
    expect(textOf(setup)).not.toContain(unsafePath);
    expect(textOf(setup)).not.toContain(unsafeSql);
  });

  it('renders a sanitized error state when preload rejects with unsafe technical details', async () => {
    const unsafeSentinel = ['PROMPT', '_SENTINEL_DO_NOT_LEAK'].join('');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => {
        throw new Error(`open ${unsafePath} failed: ${unsafeSql} ${unsafeSentinel}`);
      })
    });

    const { container } = render(<App />);

    const error = await screen.findByRole('alert');
    expect(error.textContent).toContain('로컬 데이터를 불러오지 못했습니다');
    expect(screen.getByRole('button', { name: '다시 시도' })).toBeTruthy();
    expect(error.textContent).not.toContain(unsafePath);
    expect(error.textContent).not.toContain(unsafeSql);
    expect(error.textContent).not.toContain(unsafeSentinel);
    for (const sentinel of privacySentinels) {
      expect(container.textContent).not.toContain(sentinel);
    }
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
  });

  it('manual refresh updates cards and last refreshed status through the preload API', async () => {
    const firstSnapshot = populatedSnapshot({
      generatedAt: '2026-06-07T12:00:00.000Z',
      totals: { events: 42, tokens: 123456 }
    });
    const secondSnapshot = populatedSnapshot({
      generatedAt: '2026-06-07T13:30:00.000Z',
      totals: { events: 84, tokens: 654321 }
    });
    const refresh = vi.fn(async () => secondSnapshot);
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => firstSnapshot),
      refresh,
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);

    expect((await screen.findByLabelText('선택 기간 사용량 요약')).textContent).toContain(
      '123,456'
    );
    expect(screen.getByLabelText('마지막 갱신').getAttribute('datetime')).toBe(
      '2026-06-07T12:00:00.000Z'
    );

    const button = await screen.findByRole('button', {
      name: '로컬 데이터 새로고침'
    });
    fireEvent.click(button);

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByLabelText('선택 기간 사용량 요약').textContent).toContain('654,321')
    );
    expect(screen.getByLabelText('마지막 갱신').getAttribute('datetime')).toBe(
      '2026-06-07T13:30:00.000Z'
    );
  });

  it('renders sanitized refresh failure without replacing the safe dashboard', async () => {
    const unsafeSentinel = ['RAW_PATH', '_SENTINEL_DO_NOT_LEAK'].join('');
    const refresh = vi
      .fn<() => Promise<DesktopDashboardSnapshot>>()
      .mockRejectedValueOnce(
        new Error(`refresh failed for ${unsafePath} ${unsafeSql} ${unsafeSentinel}`)
      )
      .mockResolvedValueOnce(populatedSnapshot({ totals: { events: 48, tokens: 125000 } }));
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => populatedSnapshot()),
      refresh,
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);

    expect(await screen.findByLabelText('선택 기간 사용량 요약')).toBeTruthy();
    fireEvent.click(
      await screen.findByRole('button', {
        name: '로컬 데이터 새로고침'
      })
    );

    const error = await screen.findByRole('alert');
    expect(error.textContent).toContain('로컬 데이터를 갱신하지 못했습니다');
    expect(error.textContent).toContain('마지막으로 불러온 데이터를 표시하고 있습니다.');
    expect(textOf(screen.getByLabelText('선택 기간 사용량 요약'))).toContain('123,456');
    expect(container.textContent).not.toContain(unsafePath);
    expect(container.textContent).not.toContain(unsafeSql);
    expect(container.textContent).not.toContain(unsafeSentinel);
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: '다시 시도' }));
    await waitFor(() =>
      expect(textOf(screen.getByLabelText('선택 기간 사용량 요약'))).toContain('125,000')
    );
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps auto-refresh off by default', async () => {
    const intervalSpy = vi.spyOn(globalThis, 'setInterval');
    const api = installTokenwatchApi({
      getSnapshot: vi.fn(async () => populatedSnapshot()),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    try {
      render(<App />);

      await screen.findByLabelText('선택 기간 사용량 요약');
      await act(async () => {
        for (const [callback] of intervalSpy.mock.calls.filter(
          ([handler]) => handler.name !== 'checkRealTimersCallback'
        )) {
          callback();
        }
      });
      expect(api.refresh).not.toHaveBeenCalled();
      expect(api.subscription?.refresh).not.toHaveBeenCalled();
    } finally {
      intervalSpy.mockRestore();
    }
  });
});
