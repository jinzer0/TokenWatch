import type { ReactElement } from 'react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { type DesktopTheme, desktopThemes } from '../../../shared/appearanceContracts.js';
import { useTokenDisplayPreference } from './TokenCount.js';
import '../appearance.css';

const names: Record<DesktopTheme, string> = {
  graphite: 'Graphite',
  paper: 'Paper',
  slate: 'Slate',
  'amber-night': 'Amber Night'
};
const numberFormats = [
  { value: 'exact', label: '상세', example: '100,003' },
  { value: 'compact', label: '축약', example: '100k' }
] as const;
type AppearanceStatus = 'loading' | 'default' | 'saved' | 'saving' | 'load-failed' | 'save-failed';
const messages: Record<AppearanceStatus, string> = {
  loading: '화면 설정 불러오는 중',
  default: '기본 테마',
  saved: '저장됨',
  saving: '저장 중',
  'load-failed': '화면 설정을 불러오지 못했습니다',
  'save-failed': '이번 실행에만 적용'
};

export const AppearanceSettings = (): ReactElement => {
  const tokenDisplay = useTokenDisplayPreference();
  const [theme, setTheme] = useState<DesktopTheme>('graphite');
  const [status, setStatus] = useState<AppearanceStatus>('loading');
  const [open, setOpen] = useState(false);
  const generation = useRef(0);
  const active = useRef(false);
  const opener = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const focusReturn = useRef<HTMLElement | null>(null);

  useEffect(() => {
    active.current = true;
    const request = ++generation.current;
    const load = async (): Promise<void> => {
      try {
        const settings = await window.tokenwatch.appearance.getSettings();
        if (!active.current || request !== generation.current) return;
        setTheme(settings.theme);
        setStatus(settings.status === 'unavailable' ? 'load-failed' : settings.status);
      } catch {
        if (active.current && request === generation.current) {
          setStatus('load-failed');
        }
      }
    };
    void load();
    return () => {
      active.current = false;
      generation.current += 1;
    };
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme === 'paper' ? 'light' : 'dark';
  }, [theme]);

  useEffect(() => {
    const openSettings = (event: KeyboardEvent): void => {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.key !== ',' ||
        !event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      ) {
        return;
      }
      event.preventDefault();
      if (open) return;
      const focused = document.activeElement;
      focusReturn.current =
        focused instanceof HTMLElement && focused !== document.body ? focused : null;
      setOpen(true);
    };
    document.addEventListener('keydown', openSettings);
    return () => document.removeEventListener('keydown', openSettings);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const frame = document.querySelector('.dashboard-frame');
    frame?.setAttribute('inert', '');
    const focusSelected = (): void => {
      dialog.current?.querySelector<HTMLInputElement>('input:checked')?.focus();
    };
    focusSelected();
    const keepFocus = (event: FocusEvent): void => {
      if (event.target instanceof Node && !dialog.current?.contains(event.target)) focusSelected();
    };
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setOpen(false);
      } else if (event.key === 'Tab') {
        const controls = Array.from(
          dialog.current?.querySelectorAll<HTMLElement>('input:checked, select, button') ?? []
        );
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    document.addEventListener('focusin', keepFocus);
    return () => {
      document.removeEventListener('keydown', handleKey);
      document.removeEventListener('focusin', keepFocus);
      frame?.removeAttribute('inert');
      const target = focusReturn.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
      if (!target || document.activeElement !== target)
        opener.current?.focus({ preventScroll: true });
    };
  }, [open]);

  const selectTheme = async (next: DesktopTheme): Promise<void> => {
    const request = ++generation.current;
    setTheme(next);
    setStatus('saving');
    try {
      const settings = await window.tokenwatch.appearance.setTheme(next);
      if (!active.current || request !== generation.current) return;
      setStatus(settings.status === 'saved' ? 'saved' : 'save-failed');
    } catch {
      if (active.current && request === generation.current) {
        setStatus('save-failed');
      }
    }
  };

  return (
    <>
      <button
        ref={opener}
        className="settings-button"
        type="button"
        aria-label="화면 설정"
        aria-haspopup="dialog"
        aria-keyshortcuts="Meta+,"
        onClick={(event) => {
          focusReturn.current = event.currentTarget;
          setOpen(true);
        }}
      >
        설정
      </button>
      {open
        ? createPortal(
            <div className="appearance-overlay">
              <div
                ref={dialog}
                className="appearance-panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby="appearance-title"
              >
                <header className="appearance-panel-header">
                  <h2 id="appearance-title">화면 설정</h2>
                </header>
                <section className="appearance-section" aria-labelledby="appearance-theme-title">
                  <div className="appearance-section-heading">
                    <h3 id="appearance-theme-title">테마</h3>
                    <p className="appearance-feedback" data-status={status} role="status">
                      {messages[status]}
                    </p>
                  </div>
                  <div
                    className="appearance-theme-options"
                    role="radiogroup"
                    aria-labelledby="appearance-theme-title"
                  >
                    {desktopThemes.map((choice, index) => (
                      <label
                        key={choice}
                        className="appearance-theme-option"
                        data-preview-theme={choice}
                      >
                        <span className="appearance-theme-preview" aria-hidden="true">
                          <span className="appearance-preview-header" />
                          <span className="appearance-preview-sidebar" />
                          <span className="appearance-preview-content">
                            <span />
                            <span />
                            <span />
                            <span />
                          </span>
                        </span>
                        <span className="appearance-theme-name">
                          {names[choice]}
                          <input
                            type="radio"
                            aria-label={names[choice]}
                            name="desktop-theme"
                            value={choice}
                            checked={theme === choice}
                            onChange={() => void selectTheme(choice)}
                            onKeyDown={(event) => {
                              const direction =
                                event.key === 'ArrowRight' || event.key === 'ArrowDown'
                                  ? 1
                                  : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                                    ? -1
                                    : 0;
                              if (!direction) return;
                              event.preventDefault();
                              const next =
                                desktopThemes[
                                  (index + direction + desktopThemes.length) % desktopThemes.length
                                ];
                              if (!next) return;
                              void selectTheme(next);
                              dialog.current
                                ?.querySelector<HTMLInputElement>(`input[value="${next}"]`)
                                ?.focus();
                            }}
                          />
                        </span>
                      </label>
                    ))}
                  </div>
                </section>
                {tokenDisplay ? (
                  <section className="appearance-section" aria-labelledby="appearance-number-title">
                    <div className="appearance-section-heading">
                      <h3 id="appearance-number-title">
                        <label htmlFor="appearance-number-format">토큰 표시</label>
                      </h3>
                      <select
                        id="appearance-number-format"
                        className="appearance-format-select"
                        value={tokenDisplay.format}
                        onChange={(event) =>
                          tokenDisplay.setFormat(
                            event.currentTarget.value === 'compact' ? 'compact' : 'exact'
                          )
                        }
                      >
                        {numberFormats.map(({ value, label, example }) => (
                          <option key={value} value={value}>
                            {label} ({example})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="appearance-number-preview" aria-hidden="true">
                      {numberFormats.map(({ value, label, example }) => (
                        <div key={value} data-current={tokenDisplay.format === value}>
                          <span>{label}</span>
                          <span>{example}</span>
                        </div>
                      ))}
                    </div>
                    {tokenDisplay.saveFailed ? (
                      <p className="appearance-feedback" data-status="save-failed" role="status">
                        토큰 표시 형식은 이번 실행에만 적용됩니다.
                      </p>
                    ) : null}
                  </section>
                ) : null}
                <footer className="appearance-panel-footer">
                  <button className="settings-button" type="button" onClick={() => setOpen(false)}>
                    돌아가기
                  </button>
                </footer>
              </div>
            </div>,
            document.body
          )
        : null}
    </>
  );
};
