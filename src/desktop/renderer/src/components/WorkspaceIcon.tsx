import type { ReactElement } from 'react';

const strokes = {
  overview: 'M4 18h16M6 13l4-4 4 2 4-6',
  breakdowns: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  daily:
    'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-1 5h16M8 2v4m8-4v4m-7 8h6m-6 3h4',
  quotas: 'M4 17a8 8 0 1 1 16 0H4Zm8 0 4-6',
  health: 'M3 12h4l3-7 4 14 3-7h4',
  exports: 'M12 3v12m-4-4 4 4 4-4M4 15v5h16v-5',
  refresh: 'M20 11a8 8 0 0 0-14-5L4 8m0-5v5h5m-5 5a8 8 0 0 0 14 5l2-2m0 5v-5h-5',
  chevron: 'm9 6 6 6-6 6',
  filter: 'M4 7h16m-12 5h8m-6 5h4',
  chart: 'M4 19h16M6 15v-4m6 4V5m6 10V8',
  arrow: 'M4 12h15m-6-6 6 6-6 6'
} as const;

export const WorkspaceIcon = ({ name }: { readonly name: keyof typeof strokes }): ReactElement => (
  <svg aria-hidden="true" className="workspace-icon" viewBox="0 0 24 24">
    <path d={strokes[name]} />
  </svg>
);
