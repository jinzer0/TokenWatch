import type { FormEvent, ReactElement } from 'react';
import { useEffect, useState } from 'react';

import type { Dashboard, DashboardFilterInput } from '../types.js';

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const presets = [
  { label: '전체', days: null },
  { label: '오늘', days: 1 },
  { label: '7일', days: 7 },
  { label: '30일', days: 30 }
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

const normalizeDate = (value: string): string | undefined => (value.trim() ? value : undefined);

const validateRange = (from: string, to: string): string | null => {
  if (from && !DATE_ONLY_PATTERN.test(from)) {
    return 'From date must use YYYY-MM-DD.';
  }
  if (to && !DATE_ONLY_PATTERN.test(to)) {
    return 'To date must use YYYY-MM-DD.';
  }
  if (from && to && from > to) {
    return 'From date must be on or before to date.';
  }
  return null;
};

export const DateFilterPanel = ({
  disabled,
  filters,
  onApply
}: {
  readonly disabled: boolean;
  readonly filters: Dashboard['filters'];
  readonly onApply: (filters: DashboardFilterInput) => void;
}): ReactElement => {
  const [from, setFrom] = useState(filters.from ?? '');
  const [to, setTo] = useState(filters.to ?? '');
  const [validation, setValidation] = useState<string | null>(null);

  useEffect(() => {
    setFrom(filters.from ?? '');
    setTo(filters.to ?? '');
  }, [filters.from, filters.to]);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const message = validateRange(from, to);
    setValidation(message);
    if (message) return;
    onApply({ from: normalizeDate(from), to: normalizeDate(to) });
  };

  const today = new Date();

  return (
    <section className="workspace-filter" aria-label="UTC date filters">
      <div className="workspace-filter-bar">
        <span className="workspace-period-label">
          UTC ·{' '}
          {filters.from || filters.to
            ? `${filters.from ?? 'start'} to ${filters.to ?? 'end'}`
            : '전체 기간'}
        </span>
        <div className="workspace-presets" aria-label="기간 빠른 선택" role="group">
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
                  setValidation(null);
                  onApply(utcWindow(new Date(), days));
                }}
                type="button"
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
      <details className="workspace-custom-period">
        <summary>기간 직접 선택</summary>
        <form className="date-filter-form" onSubmit={submit}>
          <div className="date-filter-fields">
            <label>
              <span>From date UTC</span>
              <input
                aria-label="From date UTC"
                type="date"
                value={from}
                onChange={(event) => setFrom(event.currentTarget.value)}
              />
            </label>
            <label>
              <span>To date UTC</span>
              <input
                aria-label="To date UTC"
                type="date"
                value={to}
                onChange={(event) => setTo(event.currentTarget.value)}
              />
            </label>
          </div>
          {validation ? (
            <p className="date-filter-validation" aria-label="UTC filter validation">
              {validation}
            </p>
          ) : null}
          <div className="date-filter-actions">
            <button className="refresh-button" disabled={disabled} type="submit">
              Apply UTC date filter
            </button>
            <button
              className="date-filter-clear"
              disabled={disabled}
              type="button"
              onClick={() => {
                setFrom('');
                setTo('');
                setValidation(null);
                onApply({});
              }}
            >
              Clear filter
            </button>
          </div>
        </form>
      </details>
    </section>
  );
};
