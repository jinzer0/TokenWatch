import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: { getVersion: () => '0.1.0' },
  ipcMain: { handle: vi.fn(), removeHandler: vi.fn() }
}));

import { openDatabase, type TokenWatchDb } from '../../src/db/client.js';
import { UsageEventsRepository } from '../../src/db/repositories/usageEvents.js';
import {
  createDesktopDbLifecycle,
  type DesktopDbLifecycle
} from '../../src/desktop/main/dbLifecycle.js';
import { registerDesktopIpcHandlers as registerMainHandlers } from '../../src/desktop/main/ipc.js';
import { desktopIpcChannels, type DesktopIpcChannel } from '../../src/desktop/shared/contracts.js';
import { desktopSubscriptionIpcChannels } from '../../src/desktop/shared/subscriptionContracts.js';
import {
  desktopShareIpcChannels,
  type DesktopShareIpcChannel
} from '../../src/desktop/shared/shareContracts.js';
import {
  desktopAppearanceIpcChannels,
  type DesktopAppearanceIpcChannel
} from '../../src/desktop/shared/appearanceContracts.js';
import { TokenWatchDesktopIpcError } from '../../src/desktop/shared/ipcErrors.js';
import { containsPrivacySentinel, createTempDb, createTestEvent } from '../helpers.js';

type RegisteredHandler = (_event: unknown, ...args: unknown[]) => unknown;
type RegisteredHandlers = Map<string, RegisteredHandler>;

const mainFrame = {
  url: 'file:///Applications/TokenWatch.app/Contents/Resources/renderer/index.html'
};
const allowedWebContents = { id: 1, mainFrame };
const authorizedEvent = {
  sender: allowedWebContents,
  senderFrame: mainFrame
};
const registerDesktopIpcHandlers = (options: Parameters<typeof registerMainHandlers>[0]) =>
  registerMainHandlers({ getAllowedWebContents: () => allowedWebContents, ...options });

const createIpcTarget = () => {
  const handlers: RegisteredHandlers = new Map();
  return {
    handlers,
    target: {
      handle: (channel: string, listener: RegisteredHandler): void => {
        handlers.set(channel, listener);
      },
      removeHandler: (channel: string): void => {
        handlers.delete(channel);
      }
    }
  };
};

const invoke = async (
  handlers: RegisteredHandlers,
  channel: DesktopIpcChannel | DesktopShareIpcChannel | DesktopAppearanceIpcChannel,
  ...args: unknown[]
) => {
  const handler = handlers.get(channel);
  expect(handler).toBeDefined();
  return await Promise.resolve(handler?.(authorizedEvent, ...args));
};

let cleanup: (() => void) | undefined;
let db: TokenWatchDb | undefined;

afterEach(() => {
  db?.close();
  cleanup?.();
  db = undefined;
  cleanup = undefined;
});

describe('desktop IPC handlers', () => {
  it('registers only the allowlisted request-response channels', () => {
    const { handlers, target } = createIpcTarget();
    const unregister = registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    expect([...handlers.keys()].sort()).toEqual(
      [
        desktopIpcChannels.appGetStatus,
        desktopIpcChannels.appGetVersion,
        desktopIpcChannels.dashboardGetSnapshot,
        desktopIpcChannels.dashboardRefresh,
        desktopAppearanceIpcChannels.getSettings,
        desktopAppearanceIpcChannels.setTheme,
        desktopSubscriptionIpcChannels.getSnapshot,
        desktopSubscriptionIpcChannels.refresh,
        desktopShareIpcChannels.shareExportReport,
        desktopShareIpcChannels.shareAccessSavedReport
      ].sort()
    );

    unregister();

    expect(handlers.size).toBe(0);
  });

  it('returns a sanitized dashboard snapshot from a temp database', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insert(createTestEvent({ id: 'desktop-ipc-event' }));
    db.close();
    db = undefined;

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    const snapshot = await invoke(handlers, desktopIpcChannels.dashboardGetSnapshot);

    expect(snapshot).toMatchObject({
      status: 'ready',
      privacy: { sanitized: true },
      dashboard: { totals: { events: 1 }, privacy: { sanitized: true } }
    });
    expect(containsPrivacySentinel(snapshot)).toBe(false);
    expect(JSON.stringify(snapshot)).not.toContain(temp.dbPath);
    expect(JSON.stringify(snapshot)).not.toContain(temp.dir);
  });

  it('parses UTC date-only dashboard filters before reading the database', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;
    db = openDatabase(temp.dbPath);
    new UsageEventsRepository(db).insertMany([
      createTestEvent({
        timestamp: '2026-05-01T00:00:00.000Z',
        rawIdHash: 'raw-ipc-included-start',
        inputTokens: 4,
        outputTokens: 6,
        totalTokens: 10
      }),
      createTestEvent({
        timestamp: '2026-05-01T23:59:59.999Z',
        rawIdHash: 'raw-ipc-included-end',
        inputTokens: 8,
        outputTokens: 12,
        totalTokens: 20
      }),
      createTestEvent({
        timestamp: '2026-05-02T00:00:00.000Z',
        rawIdHash: 'raw-ipc-excluded',
        inputTokens: 500,
        outputTokens: 499,
        totalTokens: 999
      })
    ]);
    db.close();
    db = undefined;

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    const snapshot = await invoke(handlers, desktopIpcChannels.dashboardGetSnapshot, {
      from: '2026-05-01',
      to: '2026-05-01'
    });

    expect(snapshot).toMatchObject({
      status: 'ready',
      dashboard: {
        filters: { from: '2026-05-01', to: '2026-05-01' },
        totals: { events: 2, tokens: 30 },
        dateRange: {
          start: '2026-05-01T00:00:00.000Z',
          end: '2026-05-01T23:59:59.999Z'
        }
      }
    });
    expect(JSON.stringify(snapshot)).not.toContain('raw-ipc-excluded');
  });

  it('rejects invalid date filter ranges with a stable sanitized error', async () => {
    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    try {
      await invoke(handlers, desktopIpcChannels.dashboardRefresh, {
        from: '2026-05-02',
        to: '2026-05-01'
      });
      expect.unreachable('invalid date range should be rejected');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'validation_failed',
        message: 'error: validation_failed'
      });
      expect(containsPrivacySentinel(error)).toBe(false);
    }
  });

  it('returns setup-needed status without raw missing database paths', async () => {
    const temp = createTempDb();
    cleanup = temp.cleanup;

    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ env: { TOKENWATCH_DB_PATH: temp.dbPath } }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    await expect(invoke(handlers, desktopIpcChannels.dashboardRefresh)).resolves.toEqual({
      status: 'setup-needed',
      dashboard: null,
      privacy: { sanitized: true }
    });
    await expect(invoke(handlers, desktopIpcChannels.appGetStatus)).resolves.toEqual({
      app: 'ready',
      database: { status: 'setup-needed' },
      privacy: { sanitized: true }
    });

    const status = await invoke(handlers, desktopIpcChannels.appGetStatus);
    expect(JSON.stringify(status)).not.toContain(temp.dbPath);
    expect(JSON.stringify(status)).not.toContain(temp.dir);
  });

  it('rejects unexpected renderer payload arguments with a stable sanitized error', async () => {
    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    try {
      await invoke(handlers, desktopIpcChannels.dashboardGetSnapshot, {
        path: '/tmp/TOKENWATCH_PATH_SENTINEL_DO_NOT_LEAK'
      });
      expect.unreachable('unexpected renderer payload should be rejected');
    } catch (error) {
      expect(error).toMatchObject({
        code: 'validation_failed',
        message: 'error: validation_failed'
      });
      expect(containsPrivacySentinel(error)).toBe(false);
      expect(JSON.stringify(error)).not.toMatch(/TOKENWATCH_PATH_SENTINEL_DO_NOT_LEAK|\/tmp/);
    }
  });

  it('sanitizes thrown errors without leaking raw paths or sentinel text', async () => {
    const { handlers, target } = createIpcTarget();
    const dbLifecycle = {
      readDashboard: () => {
        throw new Error('/tmp/TOKENWATCH_PATH_SENTINEL_DO_NOT_LEAK select * from usage_events');
      }
    } as DesktopDbLifecycle;

    registerDesktopIpcHandlers({ dbLifecycle, ipcMainTarget: target, getVersion: () => '0.1.0' });

    await expect(invoke(handlers, desktopIpcChannels.dashboardRefresh)).rejects.toBeInstanceOf(
      TokenWatchDesktopIpcError
    );

    try {
      await invoke(handlers, desktopIpcChannels.dashboardRefresh);
    } catch (error) {
      expect(error).toMatchObject({
        code: 'desktop_ipc_failed',
        message: 'error: desktop_ipc_failed'
      });
      expect(containsPrivacySentinel(error)).toBe(false);
      expect(JSON.stringify(error)).not.toContain('/tmp/');
      expect(JSON.stringify(error)).not.toContain('select *');
    }
  });

  it('returns only the sanitized version string for app:getVersion', async () => {
    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      getVersion: () => '0.1.0'
    });

    await expect(invoke(handlers, desktopIpcChannels.appGetVersion)).resolves.toBe('0.1.0');
  });

  it('reads and writes validated appearance without opening the usage database', async () => {
    const { handlers, target } = createIpcTarget();
    const readDashboard = vi.fn();
    const getSettings = vi.fn(async () => ({ theme: 'paper' as const, status: 'saved' as const }));
    const setTheme = vi.fn(async () => ({ theme: 'slate' as const, status: 'saved' as const }));
    registerDesktopIpcHandlers({
      dbLifecycle: { readDashboard } as unknown as DesktopDbLifecycle,
      ipcMainTarget: target,
      appearanceSettings: { getSettings, setTheme }
    });
    await expect(invoke(handlers, desktopAppearanceIpcChannels.getSettings)).resolves.toEqual({
      theme: 'paper',
      status: 'saved'
    });
    await expect(invoke(handlers, desktopAppearanceIpcChannels.setTheme, 'slate')).resolves.toEqual(
      {
        theme: 'slate',
        status: 'saved'
      }
    );
    expect(setTheme).toHaveBeenCalledWith('slate');
    expect(readDashboard).not.toHaveBeenCalled();
    for (const args of [[], ['unknown'], [null], ['paper', 'extra'], [{ theme: 'paper' }]]) {
      await expect(
        invoke(handlers, desktopAppearanceIpcChannels.setTheme, ...args)
      ).rejects.toMatchObject({
        code: 'validation_failed'
      });
    }
    await expect(
      invoke(handlers, desktopAppearanceIpcChannels.getSettings, {})
    ).rejects.toMatchObject({
      code: 'validation_failed'
    });
    expect(setTheme).toHaveBeenCalledTimes(1);
  });

  it('rejects missing owners, foreign senders and subframes before changing appearance', async () => {
    const { handlers, target } = createIpcTarget();
    const setTheme = vi.fn(async () => ({ theme: 'paper' as const, status: 'saved' as const }));
    const appearanceSettings = {
      getSettings: vi.fn(async () => ({ theme: 'graphite' as const, status: 'default' as const })),
      setTheme
    };
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      appearanceSettings
    });
    const handler = handlers.get(desktopAppearanceIpcChannels.setTheme)!;
    for (const event of [
      { sender: { id: 2, mainFrame }, senderFrame: mainFrame },
      { sender: allowedWebContents, senderFrame: { ...mainFrame } },
      { sender: allowedWebContents, senderFrame: null }
    ]) {
      await expect(Promise.resolve().then(() => handler(event, 'paper'))).rejects.toMatchObject({
        code: 'desktop_ipc_failed'
      });
    }
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      appearanceSettings,
      getAllowedWebContents: () => null
    });
    await expect(
      invoke(handlers, desktopAppearanceIpcChannels.setTheme, 'paper')
    ).rejects.toMatchObject({
      code: 'desktop_ipc_failed'
    });
    expect(setTheme).not.toHaveBeenCalled();
  });

  it('rejects unsanitized appearance output and hides write failure details', async () => {
    const { handlers, target } = createIpcTarget();
    registerDesktopIpcHandlers({
      dbLifecycle: createDesktopDbLifecycle({ existsSync: () => false }),
      ipcMainTarget: target,
      appearanceSettings: {
        getSettings: vi.fn(async () => ({
          theme: 'paper' as const,
          status: 'saved' as const,
          path: '/tmp/TOKENWATCH_PATH_SENTINEL_DO_NOT_LEAK'
        })),
        setTheme: vi.fn(async () => {
          throw new Error('/tmp/TOKENWATCH_PATH_SENTINEL_DO_NOT_LEAK');
        })
      }
    });
    await expect(invoke(handlers, desktopAppearanceIpcChannels.getSettings)).rejects.toMatchObject({
      code: 'validation_failed'
    });
    try {
      await invoke(handlers, desktopAppearanceIpcChannels.setTheme, 'paper');
      expect.unreachable('write failure must reject');
    } catch (error) {
      expect(error).toMatchObject({ code: 'desktop_ipc_failed', stack: undefined });
      expect(containsPrivacySentinel(error)).toBe(false);
    }
  });
});
