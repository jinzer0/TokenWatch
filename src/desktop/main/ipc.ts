import type {
  BrowserWindow,
  IpcMainInvokeEvent,
  SaveDialogOptions,
  SaveDialogReturnValue,
  Shell,
  WebContents,
  WebFrameMain
} from 'electron';
import { randomUUID } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, isAbsolute, join } from 'node:path';
import type { z } from 'zod';

import type { DesktopDbLifecycle } from './dbLifecycle.js';
import type { DesktopSubscriptionService } from '../../services/desktopSubscriptions.js';
import {
  desktopSubscriptionIpcChannels,
  desktopSubscriptionSnapshotSchema,
  type DesktopSubscriptionIpcChannel
} from '../shared/subscriptionContracts.js';
import {
  DESKTOP_APPEARANCE_SETTINGS_FILE,
  DesktopAppearanceSettingsStore
} from './appearanceSettings.js';
import {
  desktopAppearanceIpcChannels,
  desktopAppearanceSetThemeArgsSchema,
  desktopAppearanceSettingsSchema,
  type DesktopAppearanceIpcChannel
} from '../shared/appearanceContracts.js';
import {
  desktopAppStatusSchema,
  desktopAppVersionSchema,
  desktopDashboardIpcArgsSchema,
  desktopDashboardSnapshotSchema,
  desktopIpcChannels,
  desktopIpcNoArgsSchema,
  type DesktopAppStatus,
  type DesktopDashboardFilters,
  type DesktopDashboardSnapshot,
  type DesktopIpcChannel
} from '../shared/contracts.js';
import { TokenWatchDesktopIpcError, toDesktopIpcError } from '../shared/ipcErrors.js';
import {
  desktopSavedReportIpcArgsSchema,
  desktopShareIpcArgsSchema,
  desktopShareIpcChannels,
  desktopShareReportFileNameSchema,
  desktopShareReportResultSchema,
  type DesktopShareIpcChannel,
  type DesktopShareReportRequest
} from '../shared/shareContracts.js';
import { ShareReportError } from '../../services/shareReport.js';

const electronRequire = createRequire(import.meta.url);
const getElectronRuntime = (): typeof import('electron') =>
  electronRequire('electron') as typeof import('electron');
const getElectronApp = (): typeof import('electron').app => getElectronRuntime().app;
const getElectronDialog = (): typeof import('electron').dialog => getElectronRuntime().dialog;
const getElectronIpcMain = (): typeof import('electron').ipcMain => getElectronRuntime().ipcMain;
type DesktopMainIpcChannel =
  | DesktopIpcChannel
  | DesktopShareIpcChannel
  | DesktopAppearanceIpcChannel
  | DesktopSubscriptionIpcChannel;

type IpcMainHandleTarget = {
  handle: (
    channel: DesktopMainIpcChannel,
    listener: (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown | Promise<unknown>
  ) => void;
  removeHandler: (channel: DesktopMainIpcChannel) => void;
};

type ShowShareSaveDialog = (
  owner: BrowserWindow,
  options: SaveDialogOptions
) => Promise<SaveDialogReturnValue>;

type ShareFileIdentity = { dev: bigint; ino: bigint };
type SavedReport = {
  receipt: string;
  owner: BrowserWindow;
  frame: WebFrameMain;
  path: string;
  file: ShareFileIdentity;
};

type RegisterDesktopIpcHandlersOptions = {
  dbLifecycle: DesktopDbLifecycle;
  subscriptions?: Pick<DesktopSubscriptionService, 'getSnapshot' | 'refresh'>;
  appearanceSettings?: Pick<DesktopAppearanceSettingsStore, 'getSettings' | 'setTheme'>;
  ipcMainTarget?: IpcMainHandleTarget;
  getVersion?: () => string;
  getAllowedWebContents?: () => WebContents | unknown | null;
  getShareOwner?: (sender: WebContents) => BrowserWindow | null;
  showShareSaveDialog?: ShowShareSaveDialog;
  getShareShell?: () => Pick<Shell, 'openPath' | 'showItemInFolder'>;
  rendererUrl?: string;
};

type HandlerDefinition<T> = {
  channel: DesktopIpcChannel;
  responseSchema: z.ZodType<T>;
  read: (filters?: DesktopDashboardFilters) => T;
};

const createStatus = (snapshot: DesktopDashboardSnapshot): DesktopAppStatus => ({
  app: 'ready',
  database: { status: snapshot.status },
  privacy: { sanitized: true }
});

export const registerDesktopIpcHandlers = ({
  dbLifecycle,
  subscriptions,
  appearanceSettings,
  ipcMainTarget = getElectronIpcMain(),
  getVersion = () => getElectronApp().getVersion(),
  getAllowedWebContents = () => null,
  getShareOwner = (sender) => getElectronRuntime().BrowserWindow.fromWebContents(sender),
  showShareSaveDialog = (owner, options) => getElectronDialog().showSaveDialog(owner, options),
  getShareShell = () => getElectronRuntime().shell,
  rendererUrl = process.env['ELECTRON_RENDERER_URL']
}: RegisterDesktopIpcHandlersOptions): (() => void) => {
  let lastSavedReport: SavedReport | null = null;
  let exporting = false;
  let registered = true;
  const assertCurrentShareOwner = (
    event: IpcMainInvokeEvent,
    owner: BrowserWindow,
    frame: WebFrameMain
  ): void => {
    if (
      !registered ||
      owner.isDestroyed() ||
      owner.webContents !== event.sender ||
      assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl) !== frame
    ) {
      throw toDesktopIpcError(undefined);
    }
  };
  const getAppearanceSettings = () => {
    appearanceSettings ??= new DesktopAppearanceSettingsStore(
      join(getElectronApp().getPath('userData'), DESKTOP_APPEARANCE_SETTINGS_FILE)
    );
    return appearanceSettings;
  };
  const definitions: HandlerDefinition<unknown>[] = [
    {
      channel: desktopIpcChannels.dashboardGetSnapshot,
      responseSchema: desktopDashboardSnapshotSchema,
      read: (filters?: DesktopDashboardFilters) => dbLifecycle.readDashboard(filters)
    },
    {
      channel: desktopIpcChannels.dashboardRefresh,
      responseSchema: desktopDashboardSnapshotSchema,
      read: (filters?: DesktopDashboardFilters) => dbLifecycle.readDashboard(filters)
    },
    {
      channel: desktopIpcChannels.appGetStatus,
      responseSchema: desktopAppStatusSchema,
      read: () => createStatus(dbLifecycle.readDashboard())
    },
    {
      channel: desktopIpcChannels.appGetVersion,
      responseSchema: desktopAppVersionSchema,
      read: getVersion
    }
  ];
  for (const definition of definitions) {
    ipcMainTarget.handle(definition.channel, (event, ...args) => {
      try {
        assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl);
        const [filters] = parseArgs(definition.channel, args);
        return definition.responseSchema.parse(definition.read(filters));
      } catch (error) {
        throw toDesktopIpcError(error);
      }
    });
  }

  ipcMainTarget.handle(desktopShareIpcChannels.shareExportReport, async (event, ...args) => {
    try {
      const frame = assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl);
      const [request] = desktopShareIpcArgsSchema.parse(args);
      const owner = getShareOwner(event.sender);
      if (!owner || exporting) throw toDesktopIpcError(undefined);
      assertCurrentShareOwner(event, owner, frame);
      exporting = true;
      lastSavedReport = null;
      try {
        const filter = shareDialogFilter(request.format);
        const { canceled, filePath } = await showShareSaveDialog(owner, {
          title: 'TokenWatch 보고서 저장',
          defaultPath: `tokenwatch-share.${filter.extensions[0]}`,
          filters: [filter]
        });
        if (canceled) {
          return desktopShareReportResultSchema.parse({
            format: request.format,
            fileName: null,
            bytesWritten: 0,
            status: 'cancelled'
          });
        }
        assertCurrentShareOwner(event, owner, frame);
        if (!isAbsolute(filePath)) throw new ShareReportError('invalid_output_path');
        const result = await dbLifecycle.writeShareReport(request, filePath);
        const fileName = desktopShareReportFileNameSchema.safeParse(result.fileName);
        const file = filter.extensions.includes(extname(filePath).slice(1).toLowerCase())
          ? await readShareFileIdentity(filePath)
          : null;
        assertCurrentShareOwner(event, owner, frame);
        const receipt = file && result.status === 'written' ? randomUUID() : undefined;
        const response = desktopShareReportResultSchema.parse({
          ...result,
          fileName: fileName.data ?? null,
          ...(receipt ? { receipt } : {})
        });
        if (receipt && file) lastSavedReport = { receipt, owner, frame, path: filePath, file };
        return response;
      } finally {
        exporting = false;
      }
    } catch (error) {
      throw toShareIpcError(error);
    }
  });

  ipcMainTarget.handle(desktopShareIpcChannels.shareAccessSavedReport, async (event, ...args) => {
    try {
      const frame = assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl);
      const [receipt, action] = desktopSavedReportIpcArgsSchema.parse(args);
      const saved = lastSavedReport;
      if (!saved || saved.receipt !== receipt || saved.frame !== frame) {
        throw toDesktopIpcError(undefined);
      }
      const currentFile = await readShareFileIdentity(saved.path);
      assertCurrentShareOwner(event, saved.owner, frame);
      if (
        saved !== lastSavedReport ||
        !currentFile ||
        currentFile.dev !== saved.file.dev ||
        currentFile.ino !== saved.file.ino
      ) {
        throw toDesktopIpcError(undefined);
      }
      const shell = getShareShell();
      if (action === 'reveal') {
        shell.showItemInFolder(saved.path);
      } else if ((await shell.openPath(saved.path)) !== '') {
        throw toDesktopIpcError(undefined);
      }
    } catch (error) {
      throw toDesktopIpcError(error);
    }
  });

  ipcMainTarget.handle(desktopAppearanceIpcChannels.getSettings, async (event, ...args) => {
    try {
      assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl);
      desktopIpcNoArgsSchema.parse(args);
      return desktopAppearanceSettingsSchema.parse(await getAppearanceSettings().getSettings());
    } catch (error) {
      throw toDesktopIpcError(error);
    }
  });

  ipcMainTarget.handle(desktopAppearanceIpcChannels.setTheme, async (event, ...args) => {
    try {
      assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl);
      const [theme] = desktopAppearanceSetThemeArgsSchema.parse(args);
      return desktopAppearanceSettingsSchema.parse(await getAppearanceSettings().setTheme(theme));
    } catch (error) {
      throw toDesktopIpcError(error);
    }
  });

  for (const channel of Object.values(desktopSubscriptionIpcChannels)) {
    ipcMainTarget.handle(channel, async (event, ...args) => {
      try {
        assertAuthorizedSender(event, getAllowedWebContents(), rendererUrl);
        desktopIpcNoArgsSchema.parse(args);
        if (!subscriptions)
          throw new TokenWatchDesktopIpcError({
            code: 'desktop_ipc_failed',
            message: 'error: desktop_ipc_failed'
          });
        const result =
          channel === desktopSubscriptionIpcChannels.refresh
            ? await subscriptions.refresh()
            : subscriptions.getSnapshot();
        return desktopSubscriptionSnapshotSchema.parse(result);
      } catch (error) {
        throw toDesktopIpcError(error);
      }
    });
  }

  return () => {
    registered = false;
    lastSavedReport = null;
    for (const definition of definitions) {
      ipcMainTarget.removeHandler(definition.channel);
    }
    for (const channel of Object.values(desktopShareIpcChannels)) {
      ipcMainTarget.removeHandler(channel);
    }
    ipcMainTarget.removeHandler(desktopAppearanceIpcChannels.getSettings);
    ipcMainTarget.removeHandler(desktopAppearanceIpcChannels.setTheme);
    for (const channel of Object.values(desktopSubscriptionIpcChannels)) {
      ipcMainTarget.removeHandler(channel);
    }
  };
};

function parseArgs(
  channel: DesktopIpcChannel,
  args: unknown[]
): [DesktopDashboardFilters | undefined] {
  if (
    channel === desktopIpcChannels.dashboardGetSnapshot ||
    channel === desktopIpcChannels.dashboardRefresh
  ) {
    const parsed = desktopDashboardIpcArgsSchema.parse(args);
    return [parsed[0]];
  }
  desktopIpcNoArgsSchema.parse(args);
  return [undefined];
}

async function readShareFileIdentity(path: string): Promise<ShareFileIdentity | null> {
  try {
    const file = await lstat(path, { bigint: true });
    return file.isFile() && (file.mode & 0o111n) === 0n ? { dev: file.dev, ino: file.ino } : null;
  } catch {
    return null;
  }
}

function shareDialogFilter(format: DesktopShareReportRequest['format']) {
  switch (format) {
    case 'json':
      return { name: 'JSON', extensions: ['json'] };
    case 'markdown':
      return { name: 'Markdown', extensions: ['md'] };
    case 'png':
      return { name: 'PNG', extensions: ['png'] };
    default:
      return assertNever(format);
  }
}

function assertAuthorizedSender(
  event: IpcMainInvokeEvent,
  allowedWebContents: WebContents | unknown | null,
  rendererUrl: string | undefined
): WebFrameMain {
  if (allowedWebContents === null || event.sender !== allowedWebContents) {
    throw new TokenWatchDesktopIpcError({
      code: 'desktop_ipc_failed',
      message: 'error: desktop_ipc_failed'
    });
  }
  const senderFrame = event.senderFrame;
  if (
    !senderFrame ||
    senderFrame !== event.sender.mainFrame ||
    !isAllowedDesktopRendererUrl(senderFrame.url, rendererUrl)
  ) {
    throw new TokenWatchDesktopIpcError({
      code: 'desktop_ipc_failed',
      message: 'error: desktop_ipc_failed'
    });
  }
  return senderFrame;
}

export function isAllowedDesktopRendererUrl(url: string, rendererUrl: string | undefined): boolean {
  if (url.startsWith('file://') && url.endsWith('/renderer/index.html')) return true;
  if (!rendererUrl) return false;
  try {
    return new URL(url).origin === new URL(rendererUrl).origin;
  } catch {
    return false;
  }
}

function toShareIpcError(error: unknown): TokenWatchDesktopIpcError {
  if (error instanceof ShareReportError) {
    return new TokenWatchDesktopIpcError({
      code: 'validation_failed',
      message: 'error: validation_failed'
    });
  }
  return toDesktopIpcError(error);
}

function assertNever(_value: never): never {
  throw new TokenWatchDesktopIpcError({
    code: 'desktop_ipc_failed',
    message: 'error: desktop_ipc_failed'
  });
}
