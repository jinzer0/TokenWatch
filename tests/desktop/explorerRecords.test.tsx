// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { BreakdownExplorer } from '../../src/desktop/renderer/src/components/BreakdownExplorer.js';
import { UsageRecords } from '../../src/desktop/renderer/src/components/UsageRecords.js';
import { breakdown, dashboardFixture, unsafePath } from './helpers/rendererFixtures.js';

afterEach(cleanup);

describe('desktop aggregate explorer', () => {
  it('opens the selected tool and searches the active dimension using safe labels', () => {
    const dashboard = dashboardFixture({
      byModel: [
        breakdown(unsafePath, 8, 9000),
        breakdown('safe-model-alpha', 4, 5000),
        breakdown('safe-model-beta', 2, 1000)
      ]
    });
    const { container } = render(
      <BreakdownExplorer dashboard={dashboard} initialTool="safe-source-alt" />
    );
    const detail = screen.getByRole('complementary', { name: '그룹 상세' });
    expect(within(detail).getByRole('heading', { name: 'safe-source-alt' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '도구' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getAllByRole('table')).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: '모델' }));
    const model = screen.getByRole('table', { name: '모델 집계' });
    const search = screen.getByRole('searchbox', { name: '그룹 검색' });
    expect(within(model).getByRole('button', { name: 'withheld label 상세 보기' })).toBeTruthy();
    expect(container.textContent).not.toContain(unsafePath);

    fireEvent.change(search, { target: { value: ' TOKENWATCH.DB ' } });
    expect(within(model).getByText('검색과 일치하는 그룹이 없습니다.')).toBeTruthy();
    expect(within(detail).getByText('상세를 표시할 그룹이 없습니다.')).toBeTruthy();

    fireEvent.change(search, { target: { value: ' BETA ' } });
    expect(
      within(model)
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent)
    ).toEqual(['safe-model-beta']);
    expect(within(detail).getByRole('heading', { name: 'safe-model-beta' })).toBeTruthy();
  });

  it('sorts known USD both ways with unknown last and exposes partial pricing coverage', () => {
    render(
      <BreakdownExplorer
        dashboard={dashboardFixture({
          byModel: [
            {
              ...breakdown('unknown-model', 3, 9000),
              estimatedCostUsd: null,
              knownEstimatedCostUsd: null,
              unknownCostEvents: 3,
              unknownCostTokens: 9000
            },
            {
              ...breakdown('partial-model', 5, 5000),
              estimatedCostUsd: null,
              knownEstimatedCostUsd: 2.25,
              unknownCostEvents: 2,
              unknownCostTokens: 4000
            },
            {
              ...breakdown('zero-model', 2, 1000),
              estimatedCostUsd: 0,
              knownEstimatedCostUsd: 0
            }
          ]
        })}
      />
    );
    const table = within(screen.getByRole('table', { name: '모델 집계' }));
    const costSort = table.getByRole('button', { name: 'API 환산 비용 기준 정렬' });
    fireEvent.click(costSort);
    expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'partial-model',
      'zero-model',
      'unknown-model'
    ]);
    expect(costSort.closest('th')?.getAttribute('aria-sort')).toBe('descending');

    fireEvent.click(costSort);
    expect(table.getAllByRole('rowheader').map((cell) => cell.textContent)).toEqual([
      'zero-model',
      'partial-model',
      'unknown-model'
    ]);
    expect(costSort.closest('th')?.getAttribute('aria-sort')).toBe('ascending');
    expect(table.getByRole('row', { name: /zero-model/ }).textContent).toContain('$0.00');
    expect(table.getByRole('row', { name: /unknown-model/ }).textContent).toContain('가격 미확인');

    fireEvent.click(table.getByRole('button', { name: 'partial-model 상세 보기' }));
    const detail = screen.getByRole('complementary', { name: '그룹 상세' });
    expect(detail.textContent).toContain('$2.25가격 확인분');
    expect(detail.textContent).toContain('이벤트 2건 · 토큰 4,000개');
    expect(
      table.getByRole('button', { name: 'partial-model 상세 보기' }).getAttribute('aria-pressed')
    ).toBe('true');
  });
});

describe('desktop daily records', () => {
  it('pages through exact UTC usage and returns to the newest records when the date range changes', () => {
    const days = Array.from({ length: 23 }, (_, index) => {
      const key = `2026-06-${String(index + 1).padStart(2, '0')}`;
      const cost = index === 20 ? null : index === 21 ? 4.25 : index === 19 ? 0.000123 : 0;
      return {
        key,
        tokens: 1234567 + index,
        events: 1000 + index,
        inputTokens: 1000000 + index,
        outputTokens: 234567,
        cachedTokens: index === 21 ? 987 : 0,
        estimatedCostUsd: index === 21 ? null : cost,
        knownEstimatedCostUsd: cost,
        unknownCostEvents: index === 20 || index === 21 ? 1 : 0,
        unknownCostTokens: index === 20 || index === 21 ? 100 : 0
      };
    });
    const { rerender } = render(
      <UsageRecords dashboard={dashboardFixture({ usageSeries: days })} />
    );
    const table = () => within(screen.getByRole('table', { name: '일별 토큰과 API 환산 비용' }));
    const detail = screen.getByRole('complementary', { name: '날짜 상세' });
    const previous = () => screen.getByRole('button', { name: '이전' });
    const next = () => screen.getByRole('button', { name: '다음' });
    const barWidth = (date: RegExp) =>
      table().getByRole('row', { name: date }).querySelector<HTMLElement>('.usage-records-bar-fill')
        ?.style.inlineSize;
    const dates = () =>
      table()
        .getAllByRole('rowheader')
        .map((cell) => cell.textContent);

    expect(previous()).toHaveProperty('disabled', true);
    expect(barWidth(/2026-06-23/)).toBe('100%');
    expect(dates()).toHaveLength(10);
    expect(dates()[0]).toBe('2026-06-23');
    expect(table().getByRole('row', { name: '2026-06-23 1,234,589 1,022 $0.00' })).toBeTruthy();
    expect(table().getByRole('row', { name: /2026-06-22/ }).textContent).toContain(
      '$4.25가격 확인분'
    );
    expect(table().getByRole('row', { name: /2026-06-21/ }).textContent).toContain('가격 미확인');
    expect(within(detail).getByRole('heading', { name: '2026-06-23' })).toBeTruthy();
    expect(within(detail).getByText('$0.00')).toBeTruthy();

    const partialDay = table().getByRole('button', { name: '2026-06-22' });
    partialDay.focus();
    fireEvent.click(partialDay);
    expect(document.activeElement).toBe(partialDay);
    expect(partialDay.getAttribute('aria-controls')).toBe(detail.id);
    expect(partialDay.getAttribute('aria-pressed')).toBe('true');
    expect(within(detail).getByRole('heading', { name: '2026-06-22' })).toBeTruthy();
    expect(detail.textContent).toContain('총 토큰1,234,588');
    expect(detail.textContent).toContain('입력 토큰1,000,021');
    expect(detail.textContent).toContain('출력 토큰234,567');
    expect(detail.textContent).toContain('캐시 토큰987');
    expect(detail.textContent).toContain('사용 이벤트1,021건');
    expect(detail.textContent).toContain('API 환산 비용$4.25');
    expect(detail.textContent).toContain('가격 확인분 · API 가격표 기준 추정치');
    expect(detail.textContent).toContain('가격 미확인 이벤트 1건 · 토큰 100개');

    fireEvent.click(table().getByRole('button', { name: '2026-06-21' }));
    expect(within(detail).getByText('가격 미확인')).toBeTruthy();
    expect(detail.textContent).not.toContain('$0.00');

    const smallCostDay = within(table().getByRole('row', { name: /2026-06-20/ }));
    fireEvent.click(smallCostDay.getByRole('cell', { name: '<$0.01' }));
    expect(
      smallCostDay.getByRole('button', { name: '2026-06-20' }).getAttribute('aria-pressed')
    ).toBe('true');
    expect(within(detail).getByRole('heading', { name: '2026-06-20' })).toBeTruthy();
    expect(within(detail).getByText('$0.000123')).toBeTruthy();

    fireEvent.click(next());
    expect(dates()[0]).toBe('2026-06-13');
    expect(within(detail).getByRole('heading', { name: '2026-06-13' })).toBeTruthy();
    expect(Number.parseFloat(barWidth(/2026-06-13/) ?? '')).toBeCloseTo(
      (1234579 / 1234589) * 100,
      6
    );
    fireEvent.click(next());
    expect(dates()).toEqual(['2026-06-03', '2026-06-02', '2026-06-01']);
    expect(next()).toHaveProperty('disabled', true);

    rerender(
      <UsageRecords
        dashboard={dashboardFixture({
          filters: { from: '2026-06-10', to: null },
          usageSeries: days.slice(9)
        })}
      />
    );
    expect(dates()[0]).toBe('2026-06-23');
    expect(
      within(screen.getByRole('complementary', { name: '날짜 상세' })).getByRole('heading', {
        name: '2026-06-23'
      })
    ).toBeTruthy();
    expect(previous()).toHaveProperty('disabled', true);
    fireEvent.click(next());
    expect(dates()).toEqual(['2026-06-13', '2026-06-12', '2026-06-11', '2026-06-10']);
  });
});
