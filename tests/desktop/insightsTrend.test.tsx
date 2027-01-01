// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { InsightsTrendPanel } from '../../src/desktop/renderer/src/components/InsightsTrendPanel.js';
import { toDesktopTrends } from '../../src/services/desktopDashboardMappers.js';
import { TrendService } from '../../src/services/trendService.js';
import { createTestEvent } from '../helpers.js';
import { dashboardFixture } from './helpers/rendererFixtures.js';

type UsageEvent = ReturnType<typeof createTestEvent>;

const currentDate = '2026-06-06T12:00:00.000Z';
const previousDate = '2026-05-06T12:00:00.000Z';

const trendDashboard = (events: readonly UsageEvent[]) =>
  dashboardFixture({
    trends: toDesktopTrends([
      new TrendService().build(events, { window: '30d', now: '2026-06-07T12:00:00.000Z' })
    ])
  });

const usageEvent = (
  timestamp: string,
  tokens: number,
  estimatedCostUsd: number | null
): UsageEvent => ({
  ...createTestEvent({
    timestamp,
    totalTokens: tokens,
    inputTokens: tokens,
    outputTokens: 0,
    cachedTokens: 0
  }),
  estimatedCostUsd
});

const summaryText = (label: string): string =>
  screen.getByText(label, { selector: 'dt' }).parentElement?.textContent ?? '';

afterEach(cleanup);

describe('desktop insights and period comparison', () => {
  it('displays the 30-day deltas from the service as percentage values on cards and rows', () => {
    const current = [
      usageEvent(currentDate, 731731351, 229.67),
      ...Array.from({ length: 6045 }, () => usageEvent(currentDate, 0, 0))
    ];
    const previous = [
      usageEvent(previousDate, 90964593, 17.44),
      ...Array.from({ length: 798 }, () => usageEvent(previousDate, 0, 0))
    ];

    render(<InsightsTrendPanel dashboard={trendDashboard([...current, ...previous])} />);

    const table = screen.getByRole('table');
    const expected = [
      ['사용 이벤트', '+656.7%', '6,046', '799'],
      ['토큰', '+704.41%', '731,731,351', '90,964,593'],
      ['API 추정 비용', '+1,216.92%', '$229.67', '$17.44']
    ];
    for (const [label, percent, currentValue, previousValue] of expected) {
      const tile = summaryText(`30일 ${label}`);
      expect(tile).toContain(percent);
      expect(tile).toContain(`현재 ${currentValue} · 이전 ${previousValue}`);
      expect(within(table).getAllByRole('cell', { name: percent }).length).toBeGreaterThan(0);
    }
  });

  it.each([
    [0.01, 0.000001, '+999,900%', '이전 $0.000001'],
    [0, 1, '-100%', '현재 $0.00'],
    [1, 0, '신규', '이전 $0.00'],
    [0, 0, '변화 없음', '현재 $0.00'],
    [1, null, '비교 불가', '이전 가격 미확인'],
    [null, 1, '비교 불가', '현재 가격 미확인']
  ] as const)(
    'shows cost comparison %s vs %s using %s',
    (current, previous, change, comparisonValue) => {
      const dashboard = trendDashboard([
        usageEvent(currentDate, 100, current),
        usageEvent(previousDate, 100, previous)
      ]);
      render(<InsightsTrendPanel dashboard={dashboard} />);

      const tile = summaryText('30일 API 추정 비용');
      expect(tile).toContain(change);
      expect(tile).toContain(comparisonValue);
      expect(tile).not.toMatch(/Infinity|NaN/);
    }
  );

  it('labels known spend and leaves budget-window misses out of the selected-period pricing tile', () => {
    const dashboard = dashboardFixture();
    const insightCards = dashboard.insights.cards;
    render(
      <InsightsTrendPanel
        dashboard={{
          ...dashboard,
          insights: {
            ...dashboard.insights,
            cards: {
              ...insightCards,
              totals: {
                ...insightCards.totals,
                estimatedCostUsd: 205.24,
                knownEstimatedCostUsd: 205.24,
                unknownCostEvents: 0,
                unknownCostTokens: 0
              },
              unknownPricingImpact: {
                knownEstimatedCostUsd: 205.24,
                unknownCostEvents: 0,
                unknownCostTokens: 0,
                unknownTokenShare: 0
              },
              budgetPressure: {
                ...insightCards.budgetPressure,
                unknownCostEvents: 2,
                unknownCostTokens: 600
              }
            }
          }
        }}
      />
    );

    const tile = summaryText('가격 미확인 사용량');
    expect(tile).toContain('0건');
    expect(tile).toContain('0 토큰');
    expect(tile).not.toContain('2건');
    expect(tile).not.toContain('600 토큰');
    expect(tile).toContain('가격 확인분 추정 비용 $205.24');
    expect(screen.getByText('최근 7일 중 선택 UTC 기간에 포함된 기록')).toBeTruthy();
    expect(screen.getByText('전체 기록 기준')).toBeTruthy();
  });
});
