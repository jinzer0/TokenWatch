// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../src/desktop/renderer/src/App.js';
import { appStatus, installTokenwatchApi, populatedSnapshot } from './helpers/rendererFixtures.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  Reflect.deleteProperty(window, 'tokenwatch');
});

describe('desktop usage workspace', () => {
  it('computes the UTC preset at activation and shares it across all destinations', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-08T23:59:59.000Z'));
    const getSnapshot = vi
      .fn()
      .mockResolvedValueOnce(populatedSnapshot())
      .mockResolvedValueOnce(
        populatedSnapshot({
          filters: { from: '2026-06-03', to: '2026-06-09' },
          totals: { tokens: 5000 },
          usageSeries: [
            {
              key: '2026-06-07',
              events: 3,
              tokens: 5000,
              inputTokens: 3000,
              outputTokens: 2000,
              cachedTokens: 0,
              estimatedCostUsd: 1.5,
              knownEstimatedCostUsd: 1.5,
              unknownCostEvents: 0,
              unknownCostTokens: 0
            }
          ]
        })
      );
    installTokenwatchApi({
      getSnapshot,
      getStatus: async () => appStatus('ready')
    });
    render(<App />);

    const nav = within(screen.getByRole('navigation', { name: '사용량 탐색' }));
    const range = within(await screen.findByLabelText('UTC date filters'));
    const overview = nav.getByRole('button', { name: '사용량 개요' });
    expect(overview.getAttribute('aria-current')).toBe('page');
    vi.setSystemTime(new Date('2026-06-09T00:00:01.000Z'));
    fireEvent.click(range.getByRole('button', { name: '7일' }));
    await waitFor(() =>
      expect(screen.getByLabelText('선택 기간 사용량 요약').textContent).toContain('5,000')
    );
    const breakdowns = nav.getByRole('button', { name: '도구·모델' });
    fireEvent.click(breakdowns);
    expect(breakdowns.getAttribute('aria-current')).toBe('page');
    expect(screen.getByLabelText('By Model breakdown table')).toBeTruthy();
    expect(screen.queryByLabelText('선택 기간 사용량 요약')).toBeNull();

    fireEvent.click(nav.getByRole('button', { name: '일별 기록' }));
    const daily = screen.getByRole('table', {
      name: '일별 토큰과 API 환산 비용'
    });
    expect(
      within(daily).getByRole('row', {
        name: /2026-06-07 5,000 3 \$1\.50/
      })
    ).toBeTruthy();
    expect(screen.getByLabelText('Export local report')).toBeTruthy();
    expect(range.getByRole('button', { name: '7일' }).getAttribute('aria-pressed')).toBe('true');
    expect(getSnapshot.mock.calls).toEqual([
      [],
      [
        {
          from: '2026-06-03',
          to: '2026-06-09'
        }
      ]
    ]);

    fireEvent.click(overview);
    expect(screen.getByLabelText('선택 기간 사용량 요약').textContent).toContain('5,000');
  });

  it('distinguishes a partial API estimate from unknown or zero cost', async () => {
    installTokenwatchApi({
      getSnapshot: async () =>
        populatedSnapshot({
          totals: {
            estimatedCostUsd: null,
            knownEstimatedCostUsd: 4.25,
            unknownCostEvents: 1
          },
          costSeries: [
            {
              key: '2026-06-08',
              estimatedCostUsd: null,
              knownEstimatedCostUsd: 4.25,
              unknownCostEvents: 1,
              unknownCostTokens: 1000
            }
          ]
        }),
      getStatus: async () => appStatus('ready')
    });

    render(<App />);

    const summary = await screen.findByLabelText('선택 기간 사용량 요약');
    expect(summary.textContent).toContain('$4.25');
    expect(summary.textContent).toContain('가격 확인분 · 실제 결제액 아님');
    expect(summary.textContent).not.toContain('$0.00');
    fireEvent.click(screen.getByRole('button', { name: '일별 기록' }));
    const costs = screen.getByLabelText('Cost over time chart data');
    expect(costs.textContent).toContain('$4.25 estimated · 가격 확인분');
    expect(costs.textContent).not.toContain('No known cost data available');
  });

  it('does not draw a continuous usage line across an unobserved day', async () => {
    const point = {
      events: 1,
      tokens: 1000,
      inputTokens: 750,
      outputTokens: 250,
      cachedTokens: 0,
      estimatedCostUsd: 1,
      knownEstimatedCostUsd: 1,
      unknownCostEvents: 0,
      unknownCostTokens: 0
    };
    installTokenwatchApi({
      getSnapshot: async () =>
        populatedSnapshot({
          usageSeries: [
            { ...point, key: '2026-06-05' },
            { ...point, key: '2026-06-07' },
            { ...point, key: '2026-06-08' }
          ]
        }),
      getStatus: async () => appStatus('ready')
    });

    render(<App />);

    const chart = await screen.findByRole('img', {
      name: 'Usage over time chart'
    });
    expect(chart.querySelector('path.chart-line')?.getAttribute('d')).toBe(
      'M 24 24 M 205.33 24 L 296 24'
    );
  });
});
