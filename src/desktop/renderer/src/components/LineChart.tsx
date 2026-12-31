import type { ReactElement, ReactNode } from 'react';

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
  readonly heading: string;
  readonly points: readonly LineChartPoint[];
  readonly title: string;
  readonly valueLabel: string;
};

const DAY_MS = 86_400_000;
const dayIndex = (key: string): number =>
  /^\d{4}-\d{2}-\d{2}$/.test(key) ? Date.parse(`${key}T00:00:00.000Z`) / DAY_MS : NaN;

export const LineChart = ({
  controls,
  emptyLabel,
  heading,
  points,
  title,
  valueLabel
}: LineChartProps): ReactElement => {
  const days = points.map((point) => dayIndex(point.key));
  const start = days[0] ?? 0;
  const calendar = days.every(
    (day, index) => Number.isFinite(day) && (index === 0 || day > (days[index - 1] ?? day))
  );
  const positions = calendar ? days.map((day) => day - start) : points.map((_, index) => index);
  const total = (positions.at(-1) ?? 0) + 1;
  const knownPoints = points
    .map((point, index) => ({
      ...point,
      index,
      position: positions[index] ?? index
    }))
    .filter(
      (point): point is typeof point & { readonly value: number } => typeof point.value === 'number'
    );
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
          const date = new Date((start + position) * DAY_MS).toISOString().slice(0, 10);
          return { date, position };
        })
      : [];
  const renderTick = (value: number): ReactNode =>
    valueLabel.startsWith('USD') ? formatUsd(value) : <TokenCount value={Math.round(value)} />;
  const unknownPoints = points.filter((point) => point.unknown).length;
  const chartDescription =
    knownPoints.length > 0
      ? `${title} · 확인된 값 ${knownPoints.length}개${
          unknownPoints > 0 ? ` · 가격 미확인 데이터 ${unknownPoints}개 포함` : ''
        }.`
      : emptyLabel;

  return (
    <section aria-label={`${title} region`} className="workspace-section">
      <div className="workspace-chart-heading">
        <h3>{heading}</h3>
        {controls}
      </div>
      <p className="workspace-muted workspace-chart-units">{valueLabel}</p>
      <div className="workspace-chart">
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
          role="img"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          preserveAspectRatio={knownPoints.length > 0 ? 'none' : undefined}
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
          {knownPoints.map((point) => (
            <circle
              className="chart-point"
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
      <details className="workspace-chart-data">
        <summary>차트 수치 보기</summary>
        <div className="chart-labels" aria-label={`${title} data`}>
          {points.length === 0 ? <span>{emptyLabel}</span> : null}
          {points.map((point) => (
            <span className={point.unknown ? 'unknown' : undefined} key={point.key}>
              {formatSafeLabel(point.key)}: {point.detail}
            </span>
          ))}
          {unknownPoints > 0 ? (
            <span className="unknown">미확인 비용이 포함된 날이 있습니다</span>
          ) : null}
        </div>
      </details>
    </section>
  );
};
