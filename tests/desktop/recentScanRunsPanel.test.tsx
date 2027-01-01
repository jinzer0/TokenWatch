// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from '../../src/desktop/renderer/src/App.js';
import { containsPrivacySentinel } from '../helpers.js';
import {
  appStatus,
  installTokenwatchApi,
  populatedSnapshot,
  scanRunFixture,
  unsafePath,
  unsafeSql
} from './helpers/rendererFixtures.js';

const textOf = (element: HTMLElement): string => element.textContent ?? '';

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'tokenwatch');
});

describe('desktop recent scan runs panel', () => {
  it('renders completed failed and running scan runs as read-only safe summaries', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          recentScanRuns: [
            scanRunFixture(),
            scanRunFixture({
              startedAt: '2026-06-07T12:00:00.000Z',
              finishedAt: null,
              sourceName: 'safe-lab',
              parserName: 'claude-code',
              pathKind: 'default',
              status: 'failed',
              discoveredFiles: 2,
              parsedEvents: 1,
              insertedEvents: 1,
              skippedRecords: 1,
              rejectedRecords: 1,
              errorRecords: 1,
              warningCodes: ['privacy_rejected'],
              errorCode: 'parser_failed'
            }),
            scanRunFixture({
              startedAt: '2026-06-07T12:05:00.000Z',
              finishedAt: null,
              sourceName: 'safe-runner',
              parserName: null,
              pathKind: 'unknown',
              status: 'running',
              discoveredFiles: 1,
              parsedEvents: 0,
              insertedEvents: 0
            })
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '데이터 진단' }));

    const panel = await screen.findByLabelText('최근 수집 기록');
    expect(textOf(panel)).toContain('최근 수집 기록');
    const recentRunsLink = screen.getByRole('link', { name: '최근 수집 기록 보기' });
    expect(recentRunsLink.getAttribute('href')).toBe('#recent-scan-runs');
    expect(fireEvent.click(recentRunsLink)).toBe(false);
    expect(document.activeElement).toBe(
      within(panel).getByRole('heading', { name: '최근 수집 기록' })
    );
    expect(window.location.hash).toBe('');
    const sourceDetail = within(panel).getAllByText('safe-source-name')[0];
    expect(sourceDetail?.closest('details')?.open).toBe(false);
    if (sourceDetail) fireEvent.click(sourceDetail);
    expect(sourceDetail?.closest('details')?.open).toBe(true);
    expect(textOf(panel)).toContain('3회');
    expect(textOf(panel)).toContain('완료');
    expect(textOf(panel)).toContain('실패');
    expect(textOf(panel)).toContain('수집 중');
    expect(textOf(panel)).toContain('시작Jun 7, 2026, 11:00 UTC');
    expect(textOf(panel)).toContain('종료Jun 7, 2026, 11:00 UTC');
    expect(textOf(panel)).toContain('종료수집 중');
    expect(textOf(panel)).toContain('도구 이름safe-source-name');
    expect(textOf(panel)).toContain('파서codex');
    expect(textOf(panel)).toContain('수집 경로 유형직접 지정');
    expect(textOf(panel)).toContain('찾은 파일4');
    expect(textOf(panel)).toContain('읽은 이벤트3');
    expect(textOf(panel)).toContain('새로 저장한 이벤트2');
    expect(textOf(panel)).toContain('중복 이벤트1');
    expect(textOf(panel)).toContain('충돌 이벤트0');
    expect(textOf(panel)).toContain('건너뛴 레코드1');
    expect(textOf(panel)).toContain('거부된 레코드1');
    expect(textOf(panel)).toContain('오류 레코드1');
    expect(textOf(panel)).toContain('경고 코드privacy_rejected');
    expect(textOf(panel)).toContain('오류 코드parser_failed');
    expect(within(panel).queryByRole('button', { name: /수집 실행|가져오기/ })).toBeNull();
  });

  it('withholds unsafe scan labels without exposing scan action controls', async () => {
    const unsafePrompt = ['PROMPT', '_SENTINEL_DO_NOT_LEAK'].join('');
    const unsafeRawPath = ['RAW_PATH', '_SENTINEL_DO_NOT_LEAK'].join('');
    installTokenwatchApi({
      getSnapshot: vi.fn(async () =>
        populatedSnapshot({
          recentScanRuns: [
            scanRunFixture({
              sourceName: unsafePath,
              parserName: unsafePrompt,
              warningCodes: [unsafeRawPath],
              errorCode: unsafeSql
            })
          ]
        })
      ),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    const { container } = render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '데이터 진단' }));

    const panel = await screen.findByLabelText('최근 수집 기록');
    expect(textOf(panel)).toContain('withheld label');
    expect(container.textContent).not.toContain(unsafePath);
    expect(container.textContent).not.toContain(unsafePrompt);
    expect(container.textContent).not.toContain(unsafeRawPath);
    expect(container.textContent).not.toContain(unsafeSql);
    expect(containsPrivacySentinel(container.textContent)).toBe(false);
    expect(within(panel).queryByRole('button', { name: /수집 실행|가져오기/ })).toBeNull();
  });

  it('renders an empty scan-run state inside populated analytics', async () => {
    installTokenwatchApi({
      getSnapshot: vi.fn(async () => populatedSnapshot({ recentScanRuns: [] })),
      getStatus: vi.fn(async () => appStatus('ready'))
    });

    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: '데이터 진단' }));

    expect(textOf(await screen.findByLabelText('최근 수집 기록'))).toContain(
      '아직 수집을 실행한 기록이 없습니다.'
    );
  });
});
