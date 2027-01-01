import { contextBridge, ipcRenderer } from 'electron';

import {
  desktopIpcChannels,
  type DesktopAppStatus,
  type DesktopDashboardFilterInput,
  type DesktopDashboardSnapshot
} from './shared/contracts.js';
import type { TokenWatchDesktopApi } from './shared/api.js';
import {
  desktopSubscriptionIpcChannels,
  desktopSubscriptionSnapshotSchema
} from './shared/subscriptionContracts.js';
import {
  desktopAppearanceIpcChannels,
  desktopAppearanceSetThemeArgsSchema,
  desktopAppearanceSettingsSchema,
  type DesktopAppearanceSettings,
  type DesktopTheme
} from './shared/appearanceContracts.js';
import { toDesktopIpcError } from './shared/ipcErrors.js';
import {
  desktopSavedReportIpcArgsSchema,
  desktopShareIpcChannels,
  desktopShareReportResultSchema,
  type DesktopSavedReportAction,
  type DesktopShareReportRequestInput,
  type DesktopShareReportResult
} from './shared/shareContracts.js';

const invokeNoArgs = async <T>(channel: string): Promise<T> => {
  try {
    return (await ipcRenderer.invoke(channel)) as T;
  } catch (error) {
    throw toDesktopIpcError(error);
  }
};

const invokeDashboard = async (
  channel: string,
  filters?: DesktopDashboardFilterInput
): Promise<DesktopDashboardSnapshot> => {
  try {
    return filters === undefined
      ? ((await ipcRenderer.invoke(channel)) as DesktopDashboardSnapshot)
      : ((await ipcRenderer.invoke(channel, filters)) as DesktopDashboardSnapshot);
  } catch (error) {
    throw toDesktopIpcError(error);
  }
};

const invokeShareExport = async (
  request: DesktopShareReportRequestInput
): Promise<DesktopShareReportResult> => {
  try {
    return desktopShareReportResultSchema.parse(
      await ipcRenderer.invoke(desktopShareIpcChannels.shareExportReport, request)
    );
  } catch (error) {
    throw toDesktopIpcError(error);
  }
};

const accessSavedReport = async (
  receipt: string,
  action: DesktopSavedReportAction
): Promise<void> => {
  try {
    const args = desktopSavedReportIpcArgsSchema.parse([receipt, action]);
    await ipcRenderer.invoke(desktopShareIpcChannels.shareAccessSavedReport, ...args);
  } catch (error) {
    throw toDesktopIpcError(error);
  }
};

const getAppearanceSettings = async (): Promise<DesktopAppearanceSettings> => {
  try {
    return desktopAppearanceSettingsSchema.parse(
      await ipcRenderer.invoke(desktopAppearanceIpcChannels.getSettings)
    );
  } catch (error) {
    throw toDesktopIpcError(error);
  }
};

const setAppearanceTheme = async (theme: DesktopTheme): Promise<DesktopAppearanceSettings> => {
  try {
    const [validatedTheme] = desktopAppearanceSetThemeArgsSchema.parse([theme]);
    return desktopAppearanceSettingsSchema.parse(
      await ipcRenderer.invoke(desktopAppearanceIpcChannels.setTheme, validatedTheme)
    );
  } catch (error) {
    throw toDesktopIpcError(error);
  }
};

const tokenwatchApi: TokenWatchDesktopApi = Object.freeze({
  subscription: Object.freeze({
    getSnapshot: () => invokeSubscription(desktopSubscriptionIpcChannels.getSnapshot),
    refresh: () => invokeSubscription(desktopSubscriptionIpcChannels.refresh)
  }),
  appearance: Object.freeze({
    getSettings: getAppearanceSettings,
    setTheme: setAppearanceTheme
  }),
  dashboard: Object.freeze({
    getSnapshot: (filters?: DesktopDashboardFilterInput) =>
      invokeDashboard(desktopIpcChannels.dashboardGetSnapshot, filters),
    refresh: (filters?: DesktopDashboardFilterInput) =>
      invokeDashboard(desktopIpcChannels.dashboardRefresh, filters)
  }),
  app: Object.freeze({
    getStatus: () => invokeNoArgs<DesktopAppStatus>(desktopIpcChannels.appGetStatus),
    getVersion: () => invokeNoArgs<string>(desktopIpcChannels.appGetVersion)
  }),
  share: Object.freeze({
    exportReport: invokeShareExport,
    accessSavedReport
  })
});

contextBridge.exposeInMainWorld('tokenwatch', tokenwatchApi);

async function invokeSubscription(channel: string) {
  try {
    return desktopSubscriptionSnapshotSchema.parse(await ipcRenderer.invoke(channel));
  } catch (error) {
    throw toDesktopIpcError(error);
  }
}
