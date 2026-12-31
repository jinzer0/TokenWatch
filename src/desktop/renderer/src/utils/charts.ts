export const CHART_WIDTH = 320;
export const CHART_HEIGHT = 160;
export const CHART_PADDING = 24;

export const toPointX = (index: number, total: number): number => {
  if (total <= 1) return CHART_WIDTH / 2;
  const plotWidth = CHART_WIDTH - CHART_PADDING * 2;
  return CHART_PADDING + (plotWidth * index) / (total - 1);
};

export const toPointY = (value: number, maxValue: number): number => {
  const baseline = CHART_HEIGHT - CHART_PADDING;
  if (maxValue <= 0) return baseline;
  const plotHeight = CHART_HEIGHT - CHART_PADDING * 2;
  return baseline - (value / maxValue) * plotHeight;
};

export const formatCoordinate = (value: number): string => {
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2);
};
