import type { FormEvent, ReactElement } from 'react';
import { useEffect, useId, useRef, useState } from 'react';

import type {
  DesktopSavedReportAction,
  DesktopShareReportRequestInput,
  DesktopShareReportResult
} from '../../../shared/shareContracts.js';
import type { Dashboard } from '../types.js';
import { formatCount } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import '../shareReport.css';

type ShareFormat = DesktopShareReportRequestInput['format'];
type ShareReportKind = DesktopShareReportRequestInput['report']['kind'];
type SavedReportAccess = {
  readonly action: DesktopSavedReportAction;
  readonly status: 'pending' | 'failed';
};
type ShareState =
  | { readonly kind: 'idle' | 'exporting' | 'cancelled' }
  | {
      readonly kind: 'written';
      readonly result: DesktopShareReportResult;
      readonly access?: SavedReportAccess;
    }
  | { readonly kind: 'failed'; readonly message: string };

const REPORTS = [
  { kind: 'graph', label: '일별 토큰 사용량', detail: '날짜별 토큰을 그래프로 확인' },
  { kind: 'insights', label: '사용량 인사이트', detail: '캐시 활용도와 비용 요인 분석' },
  { kind: 'trend', label: '주간 변화 비교', detail: '토큰·비용의 증감과 캐시 활용도' },
  { kind: 'wrapped', label: '연간 요약', detail: '월별 사용량과 주요 모델·도구 요약' }
] as const;

const FORMATS = {
  markdown: { label: 'Markdown', detail: '문서와 메모에 붙여 넣기' },
  png: { label: 'PNG', detail: '이미지로 첨부하기' },
  json: { label: 'JSON', detail: '다른 도구에서 분석하기' }
} as const;

const FORMAT_ORDER = ['markdown', 'png', 'json'] as const;

const allowsPng = (kind: ShareReportKind): boolean => kind === 'graph' || kind === 'wrapped';

const dateRangeLabel = ({ from, to }: Dashboard['filters']): string => {
  if (from && to && from === to) return from;
  if (from && to) return `${from} ~ ${to}`;
  if (from) return `${from}부터`;
  if (to) return `${to}까지`;
  return '전체 기간';
};

const reportSelection = (
  kind: ShareReportKind,
  year: number
): DesktopShareReportRequestInput['report'] => {
  switch (kind) {
    case 'graph':
      return { kind, bucket: 'day', metric: 'tokens' };
    case 'insights':
    case 'trend':
      return { kind, window: '7d' };
    case 'wrapped':
      return { kind, year };
  }
};

const reportScope = (
  kind: ShareReportKind,
  filters: Dashboard['filters'],
  year: number
): string => {
  const period = dateRangeLabel(filters);
  const filtered = Boolean(filters.from || filters.to);
  switch (kind) {
    case 'graph':
      return `${period} (UTC)`;
    case 'insights':
      return filtered
        ? `저장 시점 기준 최근 7일 중 선택 기간과 겹치는 기록 · ${period} (UTC)`
        : '저장 시점 기준 최근 7일';
    case 'trend':
      return '전체 기록에서 저장 시점 기준 최근 7일과 그 직전 7일 비교';
    case 'wrapped':
      return filtered
        ? `${year}년 중 선택 기간과 겹치는 기록 · ${period} (UTC)`
        : `${year}년 전체 (UTC)`;
  }
};

const shareRequest = (
  format: ShareFormat,
  filters: Dashboard['filters'],
  kind: ShareReportKind,
  year: number
): DesktopShareReportRequestInput => {
  const report = reportSelection(kind, year);
  if (kind === 'trend' || (!filters.from && !filters.to)) return { format, report };
  const { from, to } = filters;
  return { format, filters: { ...(from ? { from } : {}), ...(to ? { to } : {}) }, report };
};

const safeShareError = (error: unknown): string => {
  if (error instanceof Error && 'code' in error) {
    switch (error.code) {
      case 'desktop_dashboard_unavailable':
        return '사용량 데이터를 읽을 수 없습니다. 새로고침한 뒤 다시 시도해 주세요.';
      case 'validation_failed':
        return '보고서를 저장하지 못했습니다. 다른 파일 이름이나 저장 위치로 다시 시도해 주세요.';
    }
  }
  return '보고서를 저장하지 못했습니다. 다시 시도해 주세요.';
};

const displayedFileName = (fileName: string | null): string => {
  if (fileName === null) return '파일 이름 숨김';
  const cleanName = fileName.trim();
  if (!cleanName || /[/\\]/.test(cleanName) || formatSafeLabel(cleanName) !== cleanName) {
    return '파일 이름 숨김';
  }
  return cleanName;
};

const statusContent = (state: ShareState) => {
  switch (state.kind) {
    case 'idle':
      return '';
    case 'exporting':
      return '저장 창에서 파일 이름과 위치를 선택하세요.';
    case 'written': {
      const { bytesWritten, fileName, format } = state.result;
      return (
        <>
          <strong>보고서를 저장했습니다.</strong>{' '}
          <span className="report-export-result-details">
            {displayedFileName(fileName)} · {FORMATS[format].label} · {formatCount(bytesWritten)}
            바이트
          </span>
          {state.access?.status === 'failed' ? (
            <span className="report-export-action-error">
              {state.access.action === 'open'
                ? '파일을 열 수 없습니다. 폴더에서 찾아보세요.'
                : '저장한 파일을 찾을 수 없습니다. 저장 위치를 확인해 주세요.'}
            </span>
          ) : null}
        </>
      );
    }
    case 'cancelled':
      return '저장을 취소했습니다. 같은 설정으로 다시 저장할 수 있습니다.';
    case 'failed':
      return state.message;
  }
};

export const ShareReportPanel = ({
  disabled,
  disabledReason,
  filters
}: {
  readonly disabled: boolean;
  readonly disabledReason?: string | undefined;
  readonly filters: Dashboard['filters'];
}): ReactElement => {
  const id = useId();
  const [kind, setKind] = useState<ShareReportKind>('graph');
  const [format, setFormat] = useState<ShareFormat>('markdown');
  const [state, setState] = useState<ShareState>({ kind: 'idle' });
  const saveButton = useRef<HTMLButtonElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const exporting = state.kind === 'exporting';
  const written = state.kind === 'written' ? state : null;
  const pendingAccess = written?.access?.status === 'pending' ? written.access.action : null;
  const busy = disabled || exporting || pendingAccess !== null;
  const disabledMessage =
    disabled && !exporting ? (disabledReason ?? '사용량을 갱신하는 중입니다.') : null;
  const year = new Date().getUTCFullYear();
  const formats = allowsPng(kind) ? FORMAT_ORDER : FORMAT_ORDER.filter((item) => item !== 'png');

  useEffect(() => {
    if (exporting || !restoreFocus.current) return;
    restoreFocus.current = false;
    if (document.activeElement === document.body || document.activeElement === saveButton.current) {
      (openButton.current ?? saveButton.current)?.focus();
    }
  }, [exporting]);

  const selectReport = (selectedKind: ShareReportKind): void => {
    setKind(selectedKind);
    if (format === 'png' && !allowsPng(selectedKind)) setFormat('markdown');
    setState({ kind: 'idle' });
  };

  const saveReport = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    restoreFocus.current = document.activeElement === saveButton.current;
    setState({ kind: 'exporting' });
    try {
      const result = await window.tokenwatch.share.exportReport(
        shareRequest(format, filters, kind, year)
      );
      setState(result.status === 'cancelled' ? { kind: 'cancelled' } : { kind: 'written', result });
    } catch (error) {
      setState({ kind: 'failed', message: safeShareError(error) });
    }
  };

  const accessSavedReport = async (action: DesktopSavedReportAction): Promise<void> => {
    if (!written?.result.receipt || pendingAccess) return;
    setState({ ...written, access: { action, status: 'pending' } });
    try {
      await window.tokenwatch.share.accessSavedReport(written.result.receipt, action);
      setState({ kind: 'written', result: written.result });
    } catch {
      setState({ ...written, access: { action, status: 'failed' } });
    }
  };

  return (
    <form
      aria-label="보고서 저장 설정"
      className="report-export"
      onSubmit={(event) => void saveReport(event)}
    >
      <fieldset className="report-export-field" disabled={busy}>
        <legend>보고서 종류</legend>
        <div className="report-export-list report-export-reports">
          {REPORTS.map((report) => (
            <label className="report-export-option" key={report.kind}>
              <input
                aria-describedby={`${id}-${report.kind}-detail`}
                aria-labelledby={`${id}-${report.kind}`}
                checked={kind === report.kind}
                name={`${id}-report`}
                onChange={() => selectReport(report.kind)}
                type="radio"
                value={report.kind}
              />
              <span>
                <strong id={`${id}-${report.kind}`}>{report.label}</strong>
                <small id={`${id}-${report.kind}-detail`}>{report.detail}</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="report-export-review">
        <div className="report-export-review-body">
          <dl className="report-export-scope">
            <dt>집계 범위</dt>
            <dd id={`${id}-scope`}>{reportScope(kind, filters, year)}</dd>
            {kind === 'insights' || kind === 'trend' ? (
              <dd className="report-export-hint">예산 정보는 이번 달 기준입니다.</dd>
            ) : null}
          </dl>
          <fieldset className="report-export-field" disabled={busy}>
            <legend>파일 형식</legend>
            <div className="report-export-list report-export-formats">
              {formats.map((item) => (
                <label className="report-export-option" key={item}>
                  <input
                    aria-describedby={`${id}-${item}-detail`}
                    aria-labelledby={`${id}-${item}`}
                    checked={format === item}
                    name={`${id}-format`}
                    onChange={() => {
                      setFormat(item);
                      setState({ kind: 'idle' });
                    }}
                    type="radio"
                    value={item}
                  />
                  <span>
                    <strong id={`${id}-${item}`}>{FORMATS[item].label}</strong>
                    <small id={`${id}-${item}-detail`}>{FORMATS[item].detail}</small>
                  </span>
                </label>
              ))}
            </div>
            {!allowsPng(kind) ? (
              <p className="report-export-hint">
                PNG는 일별 토큰 사용량과 연간 요약에서 선택할 수 있습니다.
              </p>
            ) : null}
          </fieldset>
        </div>
        <div className="report-export-footer">
          <p className="report-export-hint">
            {disabledMessage && written
              ? disabledMessage
              : '프롬프트와 응답을 제외한 사용량 집계만 로컬에 저장합니다.'}
          </p>
          <button
            aria-describedby={`${id}-scope`}
            className="report-export-save"
            disabled={busy}
            ref={saveButton}
            type="submit"
          >
            {exporting ? '저장 중…' : state.kind === 'failed' ? '다시 저장' : '파일로 저장'}
          </button>
        </div>
        <div
          className="report-export-feedback"
          data-state={disabledMessage && !written ? 'idle' : state.kind}
        >
          <p aria-atomic="true" className="report-export-status" role="status">
            {written ? statusContent(written) : (disabledMessage ?? statusContent(state))}
          </p>
          {written?.result.receipt ? (
            <div className="report-export-actions">
              <button
                aria-disabled={pendingAccess !== null}
                className="report-export-open"
                onClick={() => void accessSavedReport('open')}
                ref={openButton}
                type="button"
              >
                {pendingAccess === 'open' ? '파일 여는 중…' : '파일 열기'}
              </button>
              <button
                aria-disabled={pendingAccess !== null}
                onClick={() => void accessSavedReport('reveal')}
                type="button"
              >
                {pendingAccess === 'reveal' ? '폴더 여는 중…' : '폴더에서 보기'}
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </form>
  );
};
