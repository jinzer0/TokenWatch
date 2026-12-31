// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ShareReportPanel } from '../../src/desktop/renderer/src/components/ShareReportPanel.js';
import type {
  DesktopShareReportRequestInput,
  DesktopShareReportResult
} from '../../src/desktop/shared/shareContracts.js';
import { assertDomTextPrivacy } from '../privacyOutput.js';
import {
  createDeferred,
  installTokenwatchApi,
  unsafePath,
  unsafeSql
} from './helpers/rendererFixtures.js';

const allDates = { from: null, to: null };
const activeDates = { from: '2026-06-01', to: '2026-06-07' };
const receipt = '123e4567-e89b-42d3-a456-426614174000';
const renderPanel = (
  disabled = false,
  filters: { from: string | null; to: string | null } = allDates
) => render(<ShareReportPanel disabled={disabled} filters={filters} />);

const choose = (name: string): void => {
  fireEvent.click(screen.getByRole('radio', { name }));
};
const save = (name = '파일로 저장'): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};
const statusText = (): string => screen.getByRole('status').textContent ?? '';

const saved = (format: DesktopShareReportResult['format']): DesktopShareReportResult => ({
  format,
  fileName: `tokenwatch-share.${format === 'markdown' ? 'md' : format}`,
  bytesWritten: 4096,
  status: 'written',
  receipt
});
const mockSuccessfulExport = () => {
  const exportReport = vi.fn(async (request: DesktopShareReportRequestInput) =>
    saved(request.format)
  );
  installTokenwatchApi({ exportReport });
  return exportReport;
};

afterEach(() => {
  cleanup();
  Reflect.deleteProperty(window, 'tokenwatch');
});

describe('desktop share report panel', () => {
  it('keeps choosing a report or format separate from saving', async () => {
    const exportReport = mockSuccessfulExport();
    const { container } = renderPanel();

    expect(screen.getByRole('radio', { name: '일별 토큰 사용량' })).toHaveProperty('checked', true);
    expect(screen.getByRole('radio', { name: 'Markdown' })).toHaveProperty('checked', true);
    expect(screen.getByText('전체 기간 (UTC)')).toBeTruthy();

    choose('JSON');
    choose('PNG');
    expect(screen.getByRole('radio', { name: 'PNG' })).toHaveProperty('checked', true);
    expect(exportReport).not.toHaveBeenCalled();

    save();
    await waitFor(() => expect(statusText()).toContain('보고서를 저장했습니다.'));
    expect(exportReport).toHaveBeenCalledExactlyOnceWith({
      format: 'png',
      report: { kind: 'graph', bucket: 'day', metric: 'tokens' }
    });
    expect(statusText()).toContain('tokenwatch-share.png · PNG · 4,096바이트');
    assertDomTextPrivacy(container.textContent ?? '');
  });

  it('describes the dates and sends UTC filters for a graph report', async () => {
    const exportReport = mockSuccessfulExport();
    renderPanel(false, activeDates);

    expect(screen.getByText('2026-06-01 ~ 2026-06-07 (UTC)')).toBeTruthy();
    choose('JSON');
    save();

    await waitFor(() => expect(statusText()).toContain('tokenwatch-share.json'));
    expect(exportReport).toHaveBeenCalledExactlyOnceWith({
      format: 'json',
      filters: activeDates,
      report: { kind: 'graph', bucket: 'day', metric: 'tokens' }
    });
  });

  it('keeps insights within the active dates and compares full rolling weeks for trend', async () => {
    const exportReport = mockSuccessfulExport();
    renderPanel(false, activeDates);

    choose('PNG');
    choose('사용량 인사이트');
    expect(screen.queryByRole('radio', { name: 'PNG' })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Markdown' })).toHaveProperty('checked', true);
    expect(
      screen.getByText(
        '저장 시점 기준 최근 7일 중 선택 기간과 겹치는 기록 · 2026-06-01 ~ 2026-06-07 (UTC)'
      )
    ).toBeTruthy();
    expect(exportReport).not.toHaveBeenCalled();

    save();
    await waitFor(() => expect(statusText()).toContain('tokenwatch-share.md'));
    expect(exportReport).toHaveBeenLastCalledWith({
      format: 'markdown',
      filters: activeDates,
      report: { kind: 'insights', window: '7d' }
    });

    choose('주간 변화 비교');
    expect(statusText()).toBe('');
    expect(screen.queryByRole('radio', { name: 'PNG' })).toBeNull();
    expect(
      screen.getByText('전체 기록에서 저장 시점 기준 최근 7일과 그 직전 7일 비교')
    ).toBeTruthy();
    expect(screen.getByText('예산 정보는 이번 달 기준입니다.')).toBeTruthy();
    choose('JSON');
    save();

    await waitFor(() => expect(statusText()).toContain('tokenwatch-share.json'));
    expect(exportReport).toHaveBeenLastCalledWith({
      format: 'json',
      report: { kind: 'trend', window: '7d' }
    });
  });

  it('combines the current UTC year with an open-ended filter for an annual PNG report', async () => {
    const year = new Date().getUTCFullYear();
    const exportReport = mockSuccessfulExport();
    renderPanel(false, { from: `${year}-06-01`, to: null });

    choose('연간 요약');
    expect(
      screen.getByText(`${year}년 중 선택 기간과 겹치는 기록 · ${year}-06-01부터 (UTC)`)
    ).toBeTruthy();
    choose('PNG');
    save();

    await waitFor(() => expect(statusText()).toContain('tokenwatch-share.png'));
    expect(exportReport).toHaveBeenCalledExactlyOnceWith({
      format: 'png',
      filters: { from: `${year}-06-01` },
      report: { kind: 'wrapped', year }
    });
  });

  it('withholds unsafe returned file names from successful export status text', async () => {
    const unsafeFileName = [
      'RAW_PATH_SENTINEL_DO_NOT_LEAK',
      'SQL_PAYLOAD_SENTINEL_DO_NOT_LEAK',
      'STACK_TRACE_SENTINEL_DO_NOT_LEAK at save (/tmp/raw.ts:1:2)'
    ].join('-');
    installTokenwatchApi({
      exportReport: vi.fn(async () => ({ ...saved('markdown'), fileName: unsafeFileName }))
    });
    const { container } = renderPanel();

    save();

    await waitFor(() => expect(statusText()).toContain('보고서를 저장했습니다.'));
    expect(statusText()).toContain('파일 이름 숨김');
    expect(statusText()).not.toContain(unsafeFileName);
    assertDomTextPrivacy(container.textContent ?? '');
  });

  it('keeps the selection and allows another save after dialog cancellation', async () => {
    const exportReport = vi
      .fn<() => Promise<DesktopShareReportResult>>()
      .mockResolvedValueOnce({
        format: 'png',
        fileName: null,
        bytesWritten: 0,
        status: 'cancelled'
      })
      .mockResolvedValueOnce(saved('png'));
    installTokenwatchApi({ exportReport });
    const { container } = renderPanel();

    choose('PNG');
    save();

    await waitFor(() => expect(statusText()).toContain('저장을 취소했습니다.'));
    expect(screen.getByRole('radio', { name: 'PNG' })).toHaveProperty('checked', true);
    expect(screen.queryByRole('button', { name: '파일 열기' })).toBeNull();
    save();

    await waitFor(() => expect(statusText()).toContain('보고서를 저장했습니다.'));
    expect(exportReport).toHaveBeenCalledTimes(2);
    assertDomTextPrivacy(container.textContent ?? '');
  });

  it('shows a safe failure and retries the same report and format', async () => {
    const unsafeSentinel = ['STACK_TRACE', '_SENTINEL_DO_NOT_LEAK'].join('');
    const error = new Error(
      `failed ${unsafePath} ${unsafeSql} ${unsafeSentinel} at writeShare (/tmp/x.ts:1:2)`
    );
    const exportReport = vi
      .fn<() => Promise<DesktopShareReportResult>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(saved('json'));
    installTokenwatchApi({ exportReport });
    const { container } = renderPanel();

    choose('사용량 인사이트');
    choose('JSON');
    save();

    await waitFor(() =>
      expect(statusText()).toBe('보고서를 저장하지 못했습니다. 다시 시도해 주세요.')
    );
    assertDomTextPrivacy(container.textContent ?? '');
    save('다시 저장');

    const request = { format: 'json', report: { kind: 'insights', window: '7d' } };
    await waitFor(() => expect(statusText()).toContain('tokenwatch-share.json'));
    expect(exportReport).toHaveBeenCalledTimes(2);
    expect(exportReport).toHaveBeenNthCalledWith(1, request);
    expect(exportReport).toHaveBeenNthCalledWith(2, request);
  });

  it('puts keyboard focus on the saved file action and accesses it only when requested', async () => {
    const exportReport = vi.fn(async () => saved('markdown'));
    const accessSavedReport = vi.fn(async () => undefined);
    installTokenwatchApi({ exportReport, accessSavedReport });
    const { container } = renderPanel();
    expect(screen.queryByRole('button', { name: '파일 열기' })).toBeNull();
    screen.getByRole('button', { name: '파일로 저장' }).focus();
    save();

    const open = await screen.findByRole('button', { name: '파일 열기' });
    expect(document.activeElement).toBe(open);
    expect(statusText()).toContain('tokenwatch-share.md · Markdown · 4,096바이트');
    expect(container.textContent).not.toContain(receipt);
    expect(accessSavedReport).not.toHaveBeenCalled();
    fireEvent.click(open);
    await waitFor(() => expect(open).toHaveProperty('textContent', '파일 열기'));
    expect(accessSavedReport).toHaveBeenCalledExactlyOnceWith(receipt, 'open');
    expect(exportReport).toHaveBeenCalledTimes(1);
  });

  it('keeps the success message and offers folder access if opening fails', async () => {
    const accessSavedReport = vi
      .fn(async () => undefined)
      .mockRejectedValueOnce(new Error(`failed ${unsafePath}`));
    installTokenwatchApi({ exportReport: vi.fn(async () => saved('markdown')), accessSavedReport });
    const { container } = renderPanel();
    save();
    fireEvent.click(await screen.findByRole('button', { name: '파일 열기' }));

    await waitFor(() => expect(statusText()).toContain('파일을 열 수 없습니다.'));
    expect(statusText()).toContain('보고서를 저장했습니다.');
    assertDomTextPrivacy(container.textContent ?? '');
    fireEvent.click(screen.getByRole('button', { name: '폴더에서 보기' }));
    await waitFor(() => expect(statusText()).not.toContain('파일을 열 수 없습니다.'));
    expect(accessSavedReport.mock.calls).toEqual([
      [receipt, 'open'],
      [receipt, 'reveal']
    ]);
  });

  it('disables the options and save action while refreshing or saving', async () => {
    const pendingExport = createDeferred<DesktopShareReportResult>();
    const exportReport = vi.fn(() => pendingExport.promise);
    installTokenwatchApi({ exportReport });
    const { rerender } = renderPanel(true);

    expect(screen.getByRole('button', { name: '파일로 저장' })).toHaveProperty('disabled', true);
    for (const radio of screen.getAllByRole('radio')) expect(radio.matches(':disabled')).toBe(true);
    expect(statusText()).toContain('사용량을 갱신하는 중입니다.');
    expect(exportReport).not.toHaveBeenCalled();

    rerender(<ShareReportPanel disabled={false} filters={allDates} />);
    choose('PNG');
    save();

    expect(screen.getByRole('button', { name: '저장 중…' })).toHaveProperty('disabled', true);
    for (const radio of screen.getAllByRole('radio')) expect(radio.matches(':disabled')).toBe(true);
    expect(statusText()).toContain('저장 창에서 파일 이름과 위치를 선택하세요.');

    const unavailable = '현재 사용량 데이터를 확인한 뒤 파일을 저장할 수 있습니다.';
    rerender(<ShareReportPanel disabled disabledReason={unavailable} filters={allDates} />);
    expect(statusText()).toContain('저장 창에서 파일 이름과 위치를 선택하세요.');

    pendingExport.resolve(saved('png'));
    await waitFor(() => expect(statusText()).toContain('4,096바이트'));
    expect(screen.getByText(unavailable)).toBeTruthy();
    expect(screen.getByRole('button', { name: '파일로 저장' })).toHaveProperty('disabled', true);

    rerender(<ShareReportPanel disabled={false} filters={allDates} />);
    await waitFor(() => expect(statusText()).toContain('4,096바이트'));
    expect(screen.getByRole('button', { name: '파일로 저장' })).toHaveProperty('disabled', false);
    expect(exportReport).toHaveBeenCalledTimes(1);
  });
});
