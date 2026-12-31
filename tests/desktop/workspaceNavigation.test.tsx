// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { DesktopDashboardSnapshot } from '../../src/desktop/shared/contracts.js';
import { App } from '../../src/desktop/renderer/src/App.js';
import {
  appStatus,
  breakdown,
  createDeferred,
  installTokenwatchApi,
  populatedSnapshot
} from './helpers/rendererFixtures.js';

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
    const range = within(await screen.findByLabelText('UTC 날짜 필터'));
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
    expect(screen.getByLabelText('모델 집계')).toBeTruthy();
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
    fireEvent.click(screen.getByRole('button', { name: '보고서 저장 옵션' }));
    expect(screen.getByRole('form', { name: '보고서 저장 설정' })).toBeTruthy();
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
    expect(summary.textContent).toContain('가격 확인분 · API 가격표 기준 추정치');
    expect(summary.textContent).not.toContain('$0.00');
    fireEvent.click(screen.getByRole('button', { name: 'API 비용' }));
    const costs = screen.getByLabelText('일별 API 환산 비용 추이 data');
    expect(costs.textContent).toContain('$4.25 · 가격 확인분');
    expect(costs.textContent).not.toContain('확인된 가격 기록이 없습니다');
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
      name: '일별 토큰 추이'
    });
    expect(chart.querySelector('path.chart-line')?.getAttribute('d')).toBe(
      'M 24 24 M 205.33 24 L 296 24'
    );
    const explorer = screen.getByRole('group', { name: /일별 데이터 탐색/ });
    explorer.focus();
    fireEvent.keyDown(explorer, { key: 'Home' });
    expect(chart.querySelector('.workspace-chart-cursor')?.getAttribute('x1')).toBe('24');
    fireEvent.keyDown(explorer, { key: 'ArrowRight' });
    expect(Number(chart.querySelector('.workspace-chart-cursor')?.getAttribute('x1'))).toBeCloseTo(
      205.33
    );
    expect(document.activeElement).toBe(explorer);
  });

  it('opens a tool directly and retains the selected tool while visiting quotas', async () => {
    installTokenwatchApi({
      getSnapshot: async () =>
        populatedSnapshot({
          bySource: [breakdown('claude', 12, 12000), breakdown('codex', 8, 8000)]
        }),
      getStatus: async () => appStatus('ready')
    });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: 'codex' }));
    expect(screen.getByRole('heading', { name: '도구·모델' })).toBe(document.activeElement);
    expect(
      screen.getByRole('button', { name: '도구', exact: true }).getAttribute('aria-pressed')
    ).toBe('true');
    expect(
      within(screen.getByLabelText('그룹 상세')).getByRole('heading', { name: 'codex' })
    ).toBeTruthy();

    const nav = within(screen.getByRole('navigation', { name: '사용량 탐색' }));
    fireEvent.click(nav.getByRole('button', { name: '구독 한도' }));
    expect(screen.queryByRole('region', { name: 'UTC 날짜 필터' })).toBeNull();
    fireEvent.click(nav.getByRole('button', { name: '도구·모델' }));
    expect(
      within(screen.getByLabelText('그룹 상세')).getByRole('heading', { name: 'codex' })
    ).toBeTruthy();
  });

  it('retains the last applied dates and retries the failed range request', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-06-09T02:00:00Z'));
    const getSnapshot = vi
      .fn()
      .mockResolvedValueOnce(populatedSnapshot())
      .mockRejectedValueOnce(new Error('private failure'))
      .mockResolvedValueOnce(
        populatedSnapshot({
          filters: { from: '2026-06-09', to: '2026-06-09' },
          totals: { events: 0, tokens: 0 }
        })
      )
      .mockResolvedValueOnce(populatedSnapshot());
    installTokenwatchApi({ getSnapshot, getStatus: async () => appStatus('ready') });
    render(<App />);

    fireEvent.click(await screen.findByRole('button', { name: '오늘' }));
    const error = await screen.findByLabelText('로컬 데이터 오류');
    expect(error.textContent).toContain('마지막으로 불러온 데이터를 표시하고 있습니다.');
    expect(error.textContent).not.toContain('private failure');
    expect(screen.getByRole('button', { name: '전체' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByLabelText('선택 기간 사용량 요약')).toBeTruthy();

    fireEvent.click(within(error).getByRole('button', { name: '다시 시도' }));
    expect(
      await screen.findByRole('heading', { name: '선택한 기간에 사용 기록이 없습니다' })
    ).toBeTruthy();
    expect(getSnapshot.mock.calls.slice(1)).toEqual([
      [{ from: '2026-06-09', to: '2026-06-09' }],
      [{ from: '2026-06-09', to: '2026-06-09' }]
    ]);
    expect(screen.queryByLabelText('선택 기간 사용량 요약')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '전체 기록 보기' }));
    expect(await screen.findByLabelText('선택 기간 사용량 요약')).toBeTruthy();
    expect(getSnapshot).toHaveBeenLastCalledWith({});
  });

  it('returns focus to custom range after a delayed apply', async () => {
    const pending = createDeferred<DesktopDashboardSnapshot>();
    const getSnapshot = vi
      .fn()
      .mockResolvedValueOnce(populatedSnapshot())
      .mockReturnValueOnce(pending.promise);
    installTokenwatchApi({ getSnapshot, getStatus: async () => appStatus('ready') });
    render(<App />);

    const customRange = await screen.findByRole('button', { name: '기간 직접 선택' });
    fireEvent.click(customRange);
    fireEvent.change(screen.getByLabelText('시작일 (UTC)'), {
      target: { value: '2026-06-07' }
    });
    const apply = screen.getByRole('button', { name: '기간 적용' });
    apply.focus();
    fireEvent.click(apply);
    expect(customRange.getAttribute('aria-disabled')).toBe('true');

    await act(async () => {
      pending.resolve(populatedSnapshot({ filters: { from: '2026-06-07', to: null } }));
    });
    expect(customRange.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(customRange);
  });
});
