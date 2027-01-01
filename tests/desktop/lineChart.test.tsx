// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { LineChart } from '../../src/desktop/renderer/src/components/LineChart.js';

afterEach(cleanup);

describe('desktop daily chart', () => {
  it('makes a confirmed zero, an unpriced observation and a calendar gap distinct', () => {
    render(
      <LineChart
        emptyLabel="확인된 가격 기록이 없습니다"
        footer={null}
        heading="일별 추이"
        points={[
          { key: '2026-06-01', value: 0, detail: '$0.00' },
          { key: '2026-06-03', value: null, detail: '가격 미확인 · 이벤트 1개', unknown: true },
          { key: '2026-06-04', value: 1.25, detail: '$1.25' }
        ]}
        title="일별 API 환산 비용 추이"
        valueLabel="USD · UTC"
      />
    );

    const explorer = screen.getByRole('group', { name: /일별 데이터 탐색/ });
    const chart = screen.getByRole('img', { name: '일별 API 환산 비용 추이' });
    expect(
      screen.getByText(/빈 날짜는 관측 기록이 없거나 가격이 미확인된 날/, { selector: 'p' })
    ).toBeTruthy();
    expect(chart.querySelectorAll('.chart-point')).toHaveLength(2);
    expect(chart.querySelector('.chart-line')?.getAttribute('d')).toBe('M 24 136 M 296 24');

    explorer.focus();
    fireEvent.keyDown(explorer, { key: 'Home' });
    expect(screen.getByRole('status').textContent).toContain('2026-06-01 $0.00 · 확인된 값 0');
    fireEvent.keyDown(explorer, { key: 'ArrowRight' });
    expect(screen.getByRole('status').textContent).toContain('2026-06-03 가격 미확인 · 이벤트 1개');
    expect(document.activeElement).toBe(explorer);

    vi.spyOn(chart, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 320, 160));
    fireEvent(chart, new MouseEvent('pointermove', { bubbles: true, clientX: 115 }));
    expect(
      screen.getByRole('group', {
        name: /일별 데이터 탐색/,
        description: /2026-06-02 관측된 기록 없음/
      })
    ).toBe(explorer);
  });
});
