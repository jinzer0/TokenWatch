import type { FormEvent, ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';

import type { Dashboard, DashboardFilterInput } from '../types.js';
import { WorkspaceIcon } from './WorkspaceIcon.js';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

const presets = [
  { label: '오늘', days: 1 },
  { label: '7일', days: 7 },
  { label: '30일', days: 30 },
  { label: '전체', days: null }
] as const;

const utcWindow = (now: Date, days: number | null): DashboardFilterInput => {
  if (days === null) return {};
  const from = new Date(now);
  from.setUTCDate(from.getUTCDate() - days + 1);
  return {
    from: from.toISOString().slice(0, 10),
    to: now.toISOString().slice(0, 10)
  };
};

const rangeLabel = ({ from, to }: Dashboard['filters']): string => {
  if (from && to) return from === to ? from : `${from} ~ ${to}`;
  if (from) return `${from}부터`;
  if (to) return `${to}까지`;
  return '전체 기간';
};

const validDate = (date: string): boolean =>
  date === '' || (DATE_ONLY.test(date) && Number.isFinite(Date.parse(date)));

export const DateFilterPanel = ({
  disabled,
  filters,
  onApply
}: {
  readonly disabled: boolean;
  readonly filters: Dashboard['filters'];
  readonly onApply: (filters: DashboardFilterInput) => Promise<boolean>;
}): ReactElement => {
  const [from, setFrom] = useState(filters.from ?? '');
  const [to, setTo] = useState(filters.to ?? '');
  const [open, setOpen] = useState(false);
  const [validation, setValidation] = useState<string | null>(null);
  const customButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setFrom(filters.from ?? '');
    setTo(filters.to ?? '');
  }, [filters.from, filters.to]);

  const closeCustom = (): void => {
    setOpen(false);
    setValidation(null);
    customButton.current?.focus();
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!validDate(from) || !validDate(to)) {
      setValidation('날짜를 연도 네 자리, 월 두 자리, 일 두 자리로 입력하세요.');
      return;
    }
    if (from && to && from > to) {
      setValidation('시작일이 종료일보다 늦습니다.');
      return;
    }
    setValidation(null);
    if (await onApply({ from: from || undefined, to: to || undefined })) closeCustom();
  };

  const today = new Date();

  return (
    <section className="workspace-filter" aria-label="UTC 날짜 필터">
      <div className="workspace-filter-bar">
        <p className="workspace-period-label" role="status">
          <WorkspaceIcon name="daily" />
          <span>{rangeLabel(filters)}</span>
          <abbr title="협정 세계시">UTC</abbr>
        </p>
        <div className="workspace-range-actions">
          <div className="workspace-presets" role="group" aria-label="기간 빠른 선택">
            {presets.map(({ days, label }) => {
              const range = utcWindow(today, days);
              return (
                <button
                  aria-pressed={
                    (range.from ?? null) === filters.from && (range.to ?? null) === filters.to
                  }
                  disabled={disabled}
                  key={label}
                  onClick={() => {
                    setOpen(false);
                    setValidation(null);
                    void onApply(utcWindow(new Date(), days));
                  }}
                  type="button"
                >
                  {label}
                </button>
              );
            })}
          </div>
          <button
            aria-controls="workspace-custom-period"
            aria-disabled={disabled}
            aria-expanded={open}
            className="workspace-action"
            onClick={() => {
              if (disabled) return;
              setFrom(filters.from ?? '');
              setTo(filters.to ?? '');
              setValidation(null);
              setOpen(!open);
            }}
            ref={customButton}
            type="button"
          >
            <WorkspaceIcon name="filter" />
            기간 직접 선택
          </button>
        </div>
      </div>
      <div className="workspace-custom-period" hidden={!open} id="workspace-custom-period">
        <form className="date-filter-form" onSubmit={(event) => void submit(event)}>
          <div className="date-filter-fields">
            <label>
              <span>시작일 (UTC)</span>
              <input
                type="date"
                value={from}
                onChange={(event) => setFrom(event.currentTarget.value)}
              />
            </label>
            <label>
              <span>종료일 (UTC)</span>
              <input
                type="date"
                value={to}
                onChange={(event) => setTo(event.currentTarget.value)}
              />
            </label>
          </div>
          {validation ? (
            <p className="date-filter-validation" role="alert">
              {validation}
            </p>
          ) : null}
          <div className="date-filter-actions">
            <button className="workspace-action" disabled={disabled} type="submit">
              기간 적용
            </button>
            <button className="workspace-link" onClick={closeCustom} type="button">
              닫기
            </button>
          </div>
        </form>
      </div>
    </section>
  );
};
