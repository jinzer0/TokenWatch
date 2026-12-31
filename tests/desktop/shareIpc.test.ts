import type { BrowserWindow } from 'electron';
import { mkdir, readFile, rename, symlink } from 'node:fs/promises';
import { join } from 'node:path';

import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getVersion: () => '0.1.0' },
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() }
}));

import { openDatabase, type TokenWatchDb } from '../../src/db/client.js';
import { UsageEventsRepository } from '../../src/db/repositories/usageEvents.js';
import { createDesktopDbLifecycle } from '../../src/desktop/main/dbLifecycle.js';
import { registerDesktopIpcHandlers as registerMainHandlers } from '../../src/desktop/main/ipc.js';
import type { DesktopIpcChannel } from '../../src/desktop/shared/contracts.js';
import type { DesktopAppearanceIpcChannel } from '../../src/desktop/shared/appearanceContracts.js';
import {
  desktopShareIpcChannels,
  type DesktopShareIpcChannel,
  type DesktopShareReportResult
} from '../../src/desktop/shared/shareContracts.js';
import { createTempDb, createTestEvent } from '../helpers.js';
import { assertExportFilePrivacy, assertIpcPayloadPrivacy } from '../privacyOutput.js';

type TestIpcChannel = DesktopIpcChannel | DesktopShareIpcChannel | DesktopAppearanceIpcChannel;
type RegisteredHandler = (_event: unknown, ...args: unknown[]) => unknown;
type RegisteredHandlers = Map<TestIpcChannel, RegisteredHandler>;

const mainFrame = {
  url: 'file:///Applications/TokenWatch.app/Contents/Resources/renderer/index.html'
};
const allowedWebContents = { id: 1, mainFrame };
const unauthorizedWebContents = { id: 2 };
const authorizedEvent = {
  sender: allowedWebContents,
  senderFrame: mainFrame
};
const unauthorizedEvent = {
  sender: unauthorizedWebContents,
  senderFrame: { url: 'file:///Applications/TokenWatch.app/Contents/Resources/renderer/index.html' }
};
const owner = {
  isDestroyed: () => false,
  webContents: allowedWebContents
} as unknown as BrowserWindow;
const registerDesktopIpcHandlers = (options: Parameters<typeof registerMainHandlers>[0]) =>
  registerMainHandlers({ getShareOwner: () => owner, ...options });

const selectedFile = (filePath: string) => ({ canceled: false, filePath });
const canceledSave = { canceled: true, filePath: '' };
const markdownRequest = { format: 'markdown', report: { kind: 'graph' } } as const;

const createIpcTarget = () => {
  const handlers: RegisteredHandlers = new Map();
  return {
    handlers,
    target: {
      handle: (channel: TestIpcChannel, listener: RegisteredHandler): void => {
        handlers.set(channel, listener);
      },
      removeHandler: (channel: TestIpcChannel): void => {
        handlers.delete(channel);
      }
    }
  };
};

const invoke = async (handlers: RegisteredHandlers, ...args: unknown[]) =>
  invokeWithEvent(handlers, authorizedEvent, ...args);

const invokeWithEvent = async (
  handlers: RegisteredHandlers,
  event: unknown,
  ...args: unknown[]
) => {
  const handler = handlers.get(desktopShareIpcChannels.shareExportReport);
  expect(handler).toBeDefined();
  return await Promise.resolve(handler?.(event, ...args));
};

const accessSaved = async (handlers: RegisteredHandlers, event: unknown, ...args: unknown[]) => {
  const handler = handlers.get(desktopShareIpcChannels.shareAccessSavedReport);
  expect(handler).toBeDefined();
  return await Promise.resolve(handler?.(event, ...args));
};

let cleanup: (() => void) | undefined;
let db: TokenWatchDb | undefined;

afterEach(() => {
  db?.close();
  cleanup?.();
  db = undefined;
  cleanup = undefined;
});

describe('desktop safe-share IPC handler', () => {
  it('writes JSON safe-share exports with a basename-only result payload', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insert(createTestEvent({ id: 'desktop-share-json-event' }));
    db.close();
    db = undefined;
    const outputPath = join(temp.dir, 'desktop-share.json');

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0',
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog: async () => selectedFile(outputPath)
    });

    const result = await invoke(handlers, {
      format: 'json',
      report: { kind: 'graph', bucket: 'day', metric: 'tokens' }
    });

    expect(result).toEqual({
      format: 'json',
      fileName: 'desktop-share.json',
      bytesWritten: expect.any(Number),
      status: 'written',
      receipt: expect.any(String)
    });
    expect(JSON.stringify(result)).not.toContain(temp.dir);
    expect(JSON.stringify(result)).not.toContain(outputPath);
    assertIpcPayloadPrivacy(result);
    const contents = await readFile(outputPath, 'utf8');
    expect(contents).toContain('"kind": "graph"');
    assertExportFilePrivacy(contents);
  });

  it('accepts active filter input and writes a filtered safe-share export', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insert(
      createTestEvent({ id: 'desktop-share-filtered-event', timestamp: '2026-06-03T12:00:00.000Z' })
    );
    db.close();
    db = undefined;
    const outputPath = join(temp.dir, 'desktop-share-filtered.json');

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0',
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog: async () => selectedFile(outputPath)
    });

    const result = await invoke(handlers, {
      format: 'json',
      filters: { from: '2026-06-01', to: '2026-06-07' },
      report: { kind: 'graph', bucket: 'day', metric: 'tokens' }
    });

    expect(result).toEqual({
      format: 'json',
      fileName: 'desktop-share-filtered.json',
      bytesWritten: expect.any(Number),
      status: 'written',
      receipt: expect.any(String)
    });
    expect(JSON.stringify(result)).not.toContain(temp.dir);
    expect(JSON.stringify(result)).not.toContain(outputPath);
    assertIpcPayloadPrivacy(result);
    const contents = await readFile(outputPath, 'utf8');
    expect(contents).toContain('"from": "2026-06-01T00:00:00.000Z"');
    expect(contents).toContain('"to": "2026-06-07T23:59:59.999Z"');
    assertExportFilePrivacy(contents);
  });

  it('writes Markdown and PNG safe-share formats through the same IPC contract', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insert(createTestEvent({ id: 'desktop-share-formats-event' }));
    db.close();
    db = undefined;
    const outputDir = join(temp.dir, 'exports');
    await mkdir(outputDir);
    const outputPaths = [join(outputDir, 'desktop-share.md'), join(outputDir, 'desktop-share.png')];

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0',
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog: async () => selectedFile(outputPaths.shift() ?? '')
    });

    await expect(
      invoke(handlers, { format: 'markdown', report: { kind: 'wrapped', year: 2026 } })
    ).resolves.toMatchObject({
      format: 'markdown',
      fileName: 'desktop-share.md',
      status: 'written'
    });
    await expect(
      invoke(handlers, {
        format: 'png',
        report: { kind: 'graph', bucket: 'day', metric: 'events' }
      })
    ).resolves.toMatchObject({ format: 'png', fileName: 'desktop-share.png', status: 'written' });
  });

  it('returns a sanitized cancelled safe-share result when the save dialog is cancelled', async () => {
    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0',
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog: async () => canceledSave
    });

    await expect(invoke(handlers, { format: 'json', report: { kind: 'graph' } })).resolves.toEqual({
      format: 'json',
      fileName: null,
      bytesWritten: 0,
      status: 'cancelled'
    });
  });

  it('rejects invalid safe-share payloads and output paths with sanitized errors', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insert(
      createTestEvent({ id: 'desktop-share-invalid-path-event' })
    );
    db.close();
    db = undefined;

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0',
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog: async () => selectedFile('')
    });

    await expect(
      invoke(handlers, {
        format: 'html',
        report: { kind: 'graph' },
        outputPath: '/tmp/TOKENWATCH_PATH_SENTINEL_DO_NOT_LEAK'
      })
    ).rejects.toMatchObject({ code: 'validation_failed', message: 'error: validation_failed' });

    await expect(
      invoke(handlers, { format: 'json', report: { kind: 'graph' } })
    ).rejects.toMatchObject({ code: 'validation_failed', message: 'error: validation_failed' });
  });

  it('rejects safe-share requests from unauthorized senders and origins', async () => {
    const { handlers, target } = createIpcTarget();
    const showShareSaveDialog = vi.fn(async () => canceledSave);
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0',
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog
    });

    await expect(
      invokeWithEvent(handlers, unauthorizedEvent, { format: 'json', report: { kind: 'graph' } })
    ).rejects.toMatchObject({ code: 'desktop_ipc_failed', message: 'error: desktop_ipc_failed' });

    await expect(
      invokeWithEvent(
        handlers,
        { sender: allowedWebContents, senderFrame: { url: 'https://evil.example/' } },
        { format: 'json', report: { kind: 'graph' } }
      )
    ).rejects.toMatchObject({ code: 'desktop_ipc_failed', message: 'error: desktop_ipc_failed' });
    expect(showShareSaveDialog).not.toHaveBeenCalled();
  });

  it('parents the Markdown save dialog to the sender’s live owning window', async () => {
    const { handlers, target } = createIpcTarget();
    const showShareSaveDialog = vi.fn(async () => canceledSave);
    const getShareOwner = vi.fn<() => BrowserWindow | null>().mockReturnValueOnce(owner);
    getShareOwner.mockReturnValueOnce(null).mockReturnValueOnce({
      isDestroyed: () => true,
      webContents: allowedWebContents
    } as unknown as BrowserWindow);
    getShareOwner.mockReturnValueOnce({
      isDestroyed: () => false,
      webContents: unauthorizedWebContents
    } as unknown as BrowserWindow);
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getAllowedWebContents: () => allowedWebContents,
      getShareOwner,
      showShareSaveDialog
    });

    await expect(invoke(handlers, markdownRequest)).resolves.toMatchObject({ status: 'cancelled' });
    for (let attempt = 0; attempt < 3; attempt++) {
      await expect(invoke(handlers, markdownRequest)).rejects.toMatchObject({
        code: 'desktop_ipc_failed'
      });
    }
    expect(getShareOwner).toHaveBeenLastCalledWith(allowedWebContents);
    expect(showShareSaveDialog).toHaveBeenCalledExactlyOnceWith(owner, {
      title: 'TokenWatch 보고서 저장',
      defaultPath: 'tokenwatch-share.md',
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
  });

  it('opens or reveals only the last successfully written report after an explicit request', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insert(createTestEvent());
    db.close();
    db = undefined;
    const firstPath = join(temp.dir, 'first.md');
    const secondPath = join(temp.dir, 'second.md');
    const showShareSaveDialog = vi
      .fn(async () => canceledSave)
      .mockResolvedValueOnce(selectedFile(firstPath))
      .mockResolvedValueOnce(canceledSave)
      .mockResolvedValueOnce(selectedFile(secondPath))
      .mockResolvedValueOnce(selectedFile(join(temp.dir, 'missing-directory', 'report.md')));
    const openPath = vi.fn(async () => '');
    const showItemInFolder = vi.fn();
    const { handlers, target } = createIpcTarget();
    const dbLifecycle = createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } });
    cleanup = () => {
      dbLifecycle.close();
      temp.cleanup();
    };
    registerDesktopIpcHandlers({
      dbLifecycle,
      ipcMainTarget: target,
      getAllowedWebContents: () => allowedWebContents,
      showShareSaveDialog,
      getShareShell: () => ({ openPath, showItemInFolder })
    });

    const first = (await invoke(handlers, markdownRequest)) as DesktopShareReportResult;
    assertIpcPayloadPrivacy(first);
    expect(first).toMatchObject({ receipt: expect.any(String), fileName: 'first.md' });
    expect(JSON.stringify(first)).not.toContain(firstPath);
    expect(openPath).not.toHaveBeenCalled();
    expect(showItemInFolder).not.toHaveBeenCalled();
    await expect(
      accessSaved(handlers, unauthorizedEvent, first.receipt, 'open')
    ).rejects.toMatchObject({
      code: 'desktop_ipc_failed'
    });
    for (const args of [
      [firstPath, 'open'],
      [first.receipt, 'launch'],
      [first.receipt, 'open', firstPath]
    ]) {
      await expect(accessSaved(handlers, authorizedEvent, ...args)).rejects.toMatchObject({
        code: 'validation_failed'
      });
    }
    await expect(
      accessSaved(handlers, authorizedEvent, first.receipt, 'open')
    ).resolves.toBeUndefined();
    expect(openPath).toHaveBeenCalledExactlyOnceWith(firstPath);
    await expect(invoke(handlers, markdownRequest)).resolves.toMatchObject({ status: 'cancelled' });
    await expect(
      accessSaved(handlers, authorizedEvent, first.receipt, 'open')
    ).rejects.toMatchObject({
      code: 'desktop_ipc_failed'
    });

    const second = (await invoke(handlers, markdownRequest)) as DesktopShareReportResult;
    expect(second.receipt).toEqual(expect.any(String));
    expect(second.receipt).not.toBe(first.receipt);
    openPath.mockResolvedValueOnce(`Unable to open ${secondPath}`);
    try {
      await accessSaved(handlers, authorizedEvent, second.receipt, 'open');
      expect.unreachable('open failure must reject');
    } catch (error) {
      expect(error).toMatchObject({ code: 'desktop_ipc_failed', stack: undefined });
      expect((error as Error).message).not.toContain(secondPath);
      assertIpcPayloadPrivacy(error);
    }
    await expect(
      accessSaved(handlers, authorizedEvent, second.receipt, 'reveal')
    ).resolves.toBeUndefined();
    expect(showItemInFolder).toHaveBeenCalledExactlyOnceWith(secondPath);
    await expect(invoke(handlers, markdownRequest)).rejects.toMatchObject({
      code: 'validation_failed'
    });
    await expect(
      accessSaved(handlers, authorizedEvent, second.receipt, 'reveal')
    ).rejects.toMatchObject({
      code: 'desktop_ipc_failed'
    });
    expect(openPath).toHaveBeenCalledTimes(2);
    expect(showItemInFolder).toHaveBeenCalledTimes(1);
  });

  it('does not open a symlink substituted for a saved report or reveal a report after the window changed', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    db.close();
    db = undefined;
    const outputPath = join(temp.dir, 'report.md');
    const retiredPath = join(temp.dir, 'retired-report.md');
    const openPath = vi.fn(async () => '');
    const showItemInFolder = vi.fn();
    const { handlers, target } = createIpcTarget();
    const dbLifecycle = createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } });
    cleanup = () => {
      dbLifecycle.close();
      temp.cleanup();
    };
    let allowedSender: unknown = allowedWebContents;
    registerDesktopIpcHandlers({
      dbLifecycle,
      ipcMainTarget: target,
      getAllowedWebContents: () => allowedSender,
      showShareSaveDialog: async () => selectedFile(outputPath),
      getShareShell: () => ({ openPath, showItemInFolder })
    });

    const saved = (await invoke(handlers, markdownRequest)) as DesktopShareReportResult;
    expect(saved.receipt).toEqual(expect.any(String));
    await rename(outputPath, retiredPath);
    await symlink(retiredPath, outputPath);
    await expect(
      accessSaved(handlers, authorizedEvent, saved.receipt, 'open')
    ).rejects.toMatchObject({
      code: 'desktop_ipc_failed'
    });
    const newFrame = { ...mainFrame };
    const newSender = { id: 3, mainFrame: newFrame };
    allowedSender = newSender;
    await expect(
      accessSaved(handlers, { sender: newSender, senderFrame: newFrame }, saved.receipt, 'reveal')
    ).rejects.toMatchObject({ code: 'desktop_ipc_failed' });
    expect(openPath).not.toHaveBeenCalled();
    expect(showItemInFolder).not.toHaveBeenCalled();
  });
});
