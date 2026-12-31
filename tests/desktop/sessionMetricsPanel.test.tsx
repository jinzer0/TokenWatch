// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { SessionMetricsPanel } from '../../src/desktop/renderer/src/components/SessionMetricsPanel.js';
import {
  dashboardFixture,
  sessionIntervalFixture,
  unsafePath
} from './helpers/rendererFixtures.js';

afterEach(cleanup);

describe('session diagnostics', () => {
  it('opens the compact session disclosure to show the full safe hash and labeled timezones', async () => {
    const hash = 'a1234567'.repeat(7) + '0000abcd';
    const session = sessionIntervalFixture({
      sessionIdHash: hash,
      startedAt: '2026-06-07T10:00:00.000Z',
      endedAt: '2026-06-07T10:05:00.000Z',
      lastSeen: '2026-06-07T10:06:00.000Z',
      activeDurationMs: 650,
      estimatedCostUsd: null,
      knownEstimatedCostUsd: 0,
      unknownCostEvents: 1
    });
    render(<SessionMetricsPanel dashboard={dashboardFixture({ sessionIntervals: [session] })} />);

    const list = screen.getByRole('region', { name: '세션 목록' });
    expect(within(list).getByText(/컴퓨터의 현지 시간/)).toBeTruthy();
    expect(within(list).getByText('1초 미만')).toBeTruthy();
    const summary = within(list).getByText('a1234567…abcd').closest('summary');
    if (!summary) throw new Error('Missing native session disclosure');
    expect(within(list).queryByText(hash)).toBeNull();

    summary.focus();
    expect(document.activeElement).toBe(summary);
    fireEvent.click(summary);

    expect(await within(list).findByText(hash)).toBeTruthy();
    const times = within(list).getByRole('table', { name: '세션 기록 시각' });
    expect(within(times).getByRole('columnheader', { name: '현지 시간' })).toBeTruthy();
    expect(within(times).getByRole('columnheader', { name: 'UTC' })).toBeTruthy();
    expect(within(times).getByRole('rowheader', { name: '최근 기록' })).toBeTruthy();
    const start = within(times).getByRole('row', { name: /첫 기록/ });
    expect(start.querySelector('td:last-child time')?.getAttribute('datetime')).toBe(
      session.startedAt
    );
    expect(start.querySelector('td:last-child time')?.textContent).toContain('10:00:00');
    expect(within(list).getByText('$0.00 · 가격 확인분')).toBeTruthy();
    expect(within(list).getByText('가격 미확인 이벤트 1건')).toBeTruthy();
    expect(within(list).getByText('추론 토큰')).toBeTruthy();

    fireEvent.click(summary);
    await waitFor(() => expect(within(list).queryByText(hash)).toBeNull());
    expect(document.activeElement).toBe(summary);
  });

  it('keeps unsafe hash and source values out of the collapsed and expanded markup', async () => {
    const unsafeHash = 'RAW_SESSION_SENTINEL_DO_NOT_LEAK';
    const session = sessionIntervalFixture({ sessionIdHash: unsafeHash, source: unsafePath });
    const { container } = render(
      <SessionMetricsPanel dashboard={dashboardFixture({ sessionIntervals: [session] })} />
    );

    const list = screen.getByRole('region', { name: '세션 목록' });
    expect(within(list).getAllByText('표시할 수 없음')).toHaveLength(2);
    expect(container.innerHTML).not.toContain(unsafeHash);
    expect(container.innerHTML).not.toContain(unsafePath);

    const summary = list.querySelector('summary');
    if (!summary) throw new Error('Missing native session disclosure');
    fireEvent.click(summary);
    await within(list).findByRole('table', { name: '세션 기록 시각' });
    expect(within(list).getAllByText('표시할 수 없음')).toHaveLength(3);
    expect(container.innerHTML).not.toContain(unsafeHash);
    expect(container.innerHTML).not.toContain(unsafePath);
  });

  it('shows the filtered zero state instead of a scrollable empty table', () => {
    render(<SessionMetricsPanel dashboard={dashboardFixture({ sessionIntervals: [] })} />);

    const list = screen.getByRole('region', { name: '세션 목록' });
    expect(within(list).getByText('선택한 기간에 세션 기록이 없습니다.')).toBeTruthy();
    expect(within(list).queryByRole('list')).toBeNull();
  });
});
