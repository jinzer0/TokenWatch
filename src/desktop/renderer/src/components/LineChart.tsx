import type { KeyboardEvent, PointerEvent, ReactElement, ReactNode } from 'react';
import { useId, useState } from 'react';

import type { LineChartPoint } from '../types.js';
import {
  CHART_HEIGHT,
  CHART_PADDING,
  CHART_WIDTH,
  formatCoordinate,
  toPointX,
  toPointY
} from '../utils/charts.js';
import { formatUsd } from '../utils/formatters.js';
import { formatSafeLabel } from '../utils/privacyLabels.js';
import { TokenCount } from './TokenCount.js';

type LineChartProps = {
  readonly controls?: ReactNode;
  readonly emptyLabel: string;
  readonly footer: ReactNode;
  readonly heading: string;
  readonly points: readonly LineChartPoint[];
  readonly title: string;
  readonly valueLabel: string;
};

const DAY_MS = 86_400_000;
const UNOBSERVED_DATE = '관측된 기록 없음';
const dayIndex = (key: string): number =>
  /^\d{4}-\d{2}-\d{2}$/.test(key) ? Date.parse(`${key}T00:00:00.000Z`) / DAY_MS : NaN;
const dateAt = (day: number): string => new Date(day * DAY_MS).toISOString().slice(0, 10);

const renderPointDetail = (point: LineChartPoint): ReactNode =>
  point.value === 0 ? <>{point.detail} · 확인된 값 0</> : point.detail;

export const LineChart = ({
  controls,
  emptyLabel,
  footer,
  heading,
  points,
  title,
  valueLabel
}: LineChartProps): ReactElement => {
  const [selection, setSelection] = useState<{ key: string; keyboard: boolean } | null>(null);
  const readoutId = useId();
  const guideId = `${readoutId}-guide`;
  const days = points.map((point) => dayIndex(point.key));
  const start = days[0] ?? 0;
  const calendar = days.every(
    (day, index) => Number.isFinite(day) && (index === 0 || day > (days[index - 1] ?? day))
  );
  const positions = calendar ? days.map((day) => day - start) : points.map((_, index) => index);
  const total = (positions.at(-1) ?? 0) + 1;
  const plottedPoints = points.map((point, index) => ({
    ...point,
    index,
    position: positions[index] ?? index
  }));
  const knownPoints = plottedPoints.filter(
    (point): point is typeof point & { readonly value: number } => typeof point.value === 'number'
  );
  const activePoint = plottedPoints.find((point) => point.key === selection?.key);
  const hasGaps = calendar && plottedPoints.length > 0 && total > plottedPoints.length;
  const gapPosition = selection && !activePoint && hasGaps ? dayIndex(selection.key) - start : NaN;
  const selectedGap = selection && gapPosition >= 0 && gapPosition < total;
  const activePosition = activePoint?.position ?? (selectedGap ? gapPosition : undefined);
  const readout = selectedGap
    ? { key: selection.key, detail: UNOBSERVED_DATE, value: null }
    : (activePoint ?? plottedPoints.at(-1));

  const selectFromPointer = (event: PointerEvent<SVGSVGElement>): void => {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (bounds.width === 0 || plottedPoints.length === 0) return;
    const cursor = ((event.clientX - bounds.left) / bounds.width) * CHART_WIDTH;
    if (!Number.isFinite(cursor)) return;
    const fraction = (cursor - CHART_PADDING) / (CHART_WIDTH - CHART_PADDING * 2);
    const position = Math.round(Math.min(1, Math.max(0, fraction)) * (total - 1));
    const key = calendar ? dateAt(start + position) : plottedPoints[position]?.key;
    if (!key) return;
    setSelection((previous) =>
      previous?.key === key && !previous.keyboard ? previous : { key, keyboard: false }
    );
  };

  const selectFromKeyboard = (event: KeyboardEvent<HTMLDivElement>): void => {
    const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
    if (!keys.includes(event.key) || plottedPoints.length === 0) return;
    event.preventDefault();
    const current = activePoint ? plottedPoints.indexOf(activePoint) : plottedPoints.length - 1;
    const targets: Record<string, number> = {
      ArrowLeft: Math.max(0, current - 1),
      ArrowRight: Math.min(plottedPoints.length - 1, current + 1),
      Home: 0,
      End: plottedPoints.length - 1
    };
    const point = plottedPoints[targets[event.key] ?? current];
    if (point) setSelection({ key: point.key, keyboard: true });
  };

  const maxValue = knownPoints.reduce((max, point) => Math.max(max, point.value), 0);
  const floor = CHART_HEIGHT - CHART_PADDING;
  const segments = knownPoints.reduce<(typeof knownPoints)[]>((result, point) => {
    const segment = result.at(-1);
    const previous = segment?.at(-1);
    if (
      segment &&
      previous &&
      previous.index + 1 === point.index &&
      previous.position + 1 === point.position
    ) {
      segment.push(point);
    } else {
      result.push([point]);
    }
    return result;
  }, []);
  const path = segments
    .map((segment) =>
      segment
        .map(
          (point, index) =>
            `${index === 0 ? 'M' : 'L'} ${formatCoordinate(
              toPointX(point.position, total)
            )} ${formatCoordinate(toPointY(point.value, maxValue))}`
        )
        .join(' ')
    )
    .join(' ');
  const dateTicks =
    calendar && points.length > 0
      ? Array.from({ length: Math.min(total, 5) }, (_, index) => {
          const tickCount = Math.min(total, 5);
          const position =
            tickCount === 1 ? 0 : Math.round((index * (total - 1)) / (tickCount - 1));
          const date = dateAt(start + position);
          return { date, position };
        })
      : [];
  const renderTick = (value: number): ReactNode =>
    valueLabel.startsWith('USD') ? formatUsd(value) : <TokenCount value={Math.round(value)} />;
  const unknownPoints = points.filter((point) => point.unknown).length;
  const hasMissingValues = points.some((point) => point.value === null);
  const gapGuide = hasGaps
    ? hasMissingValues
      ? '빈 날짜는 관측 기록이 없거나 가격이 미확인된 날입니다.'
      : '빈 날짜에는 관측된 기록이 없습니다.'
    : hasMissingValues
      ? '가격 미확인 날짜는 비용 값이 비어 있습니다.'
      : '';
  const zeroGuide = knownPoints.some((point) => point.value === 0)
    ? '확인된 값 0은 점으로 표시합니다.'
    : '';
  const guide = [gapGuide, zeroGuide].filter(Boolean).join(' ');
  const chartDescription = [
    knownPoints.length > 0
      ? `${title} · 확인된 값 ${knownPoints.length}개${
          unknownPoints > 0 ? ` · 가격 미확인 데이터 ${unknownPoints}개 포함` : ''
        }.`
      : emptyLabel,
    guide
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section aria-label={`${title} region`} className="workspace-section">
      <div className="workspace-chart-heading">
        <h3>{heading}</h3>
        {controls}
      </div>
      <div className="workspace-chart-readout" id={readoutId}>
        <span>{valueLabel}</span>
        {readout ? (
          <p>
            <strong>{formatSafeLabel(readout.key)}</strong> {renderPointDetail(readout)}
          </p>
        ) : null}
      </div>
      <div className="workspace-chart-announcement" role="status">
        {activePoint && selection?.keyboard ? (
          <>
            {formatSafeLabel(activePoint.key)} {renderPointDetail(activePoint)}
          </>
        ) : null}
      </div>
      <div
        aria-describedby={
          plottedPoints.length > 0 ? `${readoutId}${guide ? ` ${guideId}` : ''}` : undefined
        }
        aria-label={
          plottedPoints.length > 0
            ? '일별 데이터 탐색. 방향키로 기록이 있는 날짜를 이동합니다.'
            : undefined
        }
        className="workspace-chart"
        onBlur={() => setSelection(null)}
        onKeyDown={selectFromKeyboard}
        role={plottedPoints.length > 0 ? 'group' : undefined}
        tabIndex={plottedPoints.length > 0 ? 0 : undefined}
      >
        {knownPoints.length > 0 ? (
          <div className="workspace-y-ticks" aria-hidden="true">
            {maxValue > 0 ? <span>{renderTick(maxValue)}</span> : null}
            {maxValue > 0 ? <span>{renderTick(maxValue / 2)}</span> : null}
            <span>{renderTick(0)}</span>
          </div>
        ) : null}
        <svg
          aria-label={title}
          className="line-chart workspace-plot"
          onPointerLeave={() => setSelection((previous) => (previous?.keyboard ? previous : null))}
          onPointerMove={selectFromPointer}
          role="img"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio={plottedPoints.length > 0 ? 'none' : undefined}
        >
          <title>{title}</title>
          <desc>{chartDescription}</desc>
          {knownPoints.length > 0
            ? [CHART_PADDING, CHART_HEIGHT / 2, floor].map((y) => (
                <line
                  className="chart-axis"
                  key={y}
                  x1={CHART_PADDING}
                  x2={CHART_WIDTH - CHART_PADDING}
                  y1={y}
                  y2={y}
                />
              ))
            : null}
          {segments.map((segment) => {
            const first = segment[0];
            const last = segment.at(-1);
            if (!first || !last || first === last) {
              return null;
            }
            const line = segment
              .map(
                (point) => `${toPointX(point.position, total)} ${toPointY(point.value, maxValue)}`
              )
              .join(' L ');
            return (
              <path
                className="workspace-chart-fill"
                d={`M ${line} L ${toPointX(last.position, total)} ${floor} L ${toPointX(
                  first.position,
                  total
                )} ${floor} Z`}
                key={first.key}
              />
            );
          })}
          {path ? <path className="chart-line" d={path} /> : null}
          {activePosition !== undefined ? (
            <line
              className="workspace-chart-cursor"
              x1={toPointX(activePosition, total)}
              x2={toPointX(activePosition, total)}
              y1={CHART_PADDING}
              y2={floor}
            />
          ) : null}
          {knownPoints.map((point) => (
            <circle
              className="chart-point"
              data-active={activePoint?.key === point.key || undefined}
              cx={formatCoordinate(toPointX(point.position, total))}
              cy={formatCoordinate(toPointY(point.value, maxValue))}
              key={point.key}
              r="2"
            />
          ))}
          {knownPoints.length === 0 ? (
            <text className="chart-empty" x={CHART_WIDTH / 2} y={CHART_HEIGHT / 2}>
              {emptyLabel}
            </text>
          ) : null}
        </svg>
        {dateTicks.length > 0 ? (
          <div className="workspace-x-ticks" aria-hidden="true">
            {dateTicks.map(({ date, position }) => (
              <time
                dateTime={date}
                key={date}
                style={{
                  left: `${(toPointX(position, total) / CHART_WIDTH) * 100}%`
                }}
              >
                {date.slice(5)}
              </time>
            ))}
          </div>
        ) : null}
      </div>
      {guide ? (
        <p className="workspace-muted" id={guideId}>
          {guide}
        </p>
      ) : null}
      <div className="workspace-chart-footer">
        <details className="workspace-chart-data">
          <summary>차트 수치 보기</summary>
          <div className="chart-labels" aria-label={`${title} data`}>
            {points.length === 0 ? <span>{emptyLabel}</span> : null}
            {points.map((point) => (
              <span className={point.unknown ? 'unknown' : undefined} key={point.key}>
                {formatSafeLabel(point.key)}: {renderPointDetail(point)}
              </span>
            ))}
            {unknownPoints > 0 ? (
              <span className="unknown">미확인 비용이 포함된 날이 있습니다</span>
            ) : null}
          </div>
        </details>
        {footer}
      </div>
    </section>
  );
};
