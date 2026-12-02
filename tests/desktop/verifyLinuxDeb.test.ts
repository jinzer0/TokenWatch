import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import {
  runLinuxDebVerifier,
  type LinuxDebVerifierCommand,
  type LinuxDebVerifierCommandResult
} from '../../src/desktop/packaging/verifyLinuxDeb.js';

const marker = 'tokenwatch_desktop_renderer_loaded\n';
const validAppArmorProfile = `abi <abi/4.0>,
include <tunables/global>

profile "tokenwatch" "/opt/TokenWatch/tokenwatch" flags=(unconfined) {
  userns,
}
`;

type TestRunner = {
  readonly calls: LinuxDebVerifierCommand[];
  readonly exists: (path: string) => boolean;
  readonly isExecutable: (path: string) => boolean;
  readonly readText: (path: string) => string;
  readonly execute: (command: LinuxDebVerifierCommand) => LinuxDebVerifierCommandResult;
};

type RunnerOptions = {
  readonly artifactExists?: boolean;
  readonly profileExists?: boolean;
  readonly executableExists?: boolean;
  readonly executableMode?: boolean;
  readonly profileText?: string;
  readonly result?: LinuxDebVerifierCommandResult;
};

const successResult: LinuxDebVerifierCommandResult = {
  status: null,
  stdout: marker,
  stderr: marker
};

function createRunner(artifactPath: string, options: RunnerOptions = {}): TestRunner {
  const calls: LinuxDebVerifierCommand[] = [];
  return {
    calls,
    exists: (path) => {
      if (path === artifactPath) return options.artifactExists ?? true;
      if (path === '/etc/apparmor.d/tokenwatch') return options.profileExists ?? true;
      if (path === '/opt/TokenWatch/tokenwatch') return options.executableExists ?? true;
      return true;
    },
    isExecutable: () => options.executableMode ?? true,
    readText: () => options.profileText ?? validAppArmorProfile,
    execute: (command) => {
      calls.push(command);
      return options.result ?? successResult;
    }
  };
}

function createDebFixture(contents = Buffer.from('synthetic-deb-payload')): {
  readonly artifactPath: string;
  readonly checksumPath: string;
  readonly cleanup: () => void;
} {
  const directory = mkdtempSync(join(tmpdir(), 'tokenwatch-deb-test-'));
  const artifactPath = join(directory, 'TokenWatch-0.1.4-amd64.deb');
  const checksumPath = `${artifactPath}.sha256`;
  const header = Buffer.concat([Buffer.from('!<arch>\ndebian-binary   '), contents]);
  writeFileSync(artifactPath, header);
  const digest = createHash('sha256').update(header).digest('hex');
  writeFileSync(checksumPath, `${digest}  TokenWatch-0.1.4-amd64.deb\n`);
  return {
    artifactPath,
    checksumPath,
    cleanup: () => rmSync(directory, { force: true, recursive: true })
  };
}

function runVerifier(
  commandArguments: readonly string[],
  runner: TestRunner
): { readonly code: string; readonly output: readonly string[] } {
  const output: string[] = [];
  const code = runLinuxDebVerifier(commandArguments, {
    environment: { TOKENWATCH_DB_PATH: '/tmp/tokenwatch-deb-smoke.db' },
    exists: runner.exists,
    isExecutable: runner.isExecutable,
    readText: runner.readText,
    execute: runner.execute,
    writeStatus: (status) => output.push(status)
  });
  return { code, output };
}

describe('Linux deb verifier', () => {
  it('runs a sandboxed deb smoke with isolated state and AppArmor profile validation', () => {
    // Given
    const fixture = createDebFixture();
    const runner = createRunner(fixture.artifactPath);

    // When
    const result = runVerifier(
      ['--', '--artifact', fixture.artifactPath, '--checksum', fixture.checksumPath],
      runner
    );

    // Then
    try {
      expect(result).toEqual({ code: 'TW_LINUX_DEB_OK', output: ['TW_LINUX_DEB_OK'] });
      expect(runner.calls).toEqual([
        expect.objectContaining({
          path: '/opt/TokenWatch/tokenwatch',
          arguments: [],
          timeoutMs: 30000,
          environment: expect.objectContaining({
            TOKENWATCH_DB_PATH: '/tmp/tokenwatch-deb-smoke.db',
            TOKENWATCH_DESKTOP_SMOKE_LOG: '1'
          })
        })
      ]);
    } finally {
      fixture.cleanup();
    }
  });

  it('rejects invalid CLI arguments before launch', () => {
    // Given
    const runner = createRunner('release/missing.deb');

    // When
    const result = runVerifier(['--bad-flag'], runner);

    // Then
    expect(result).toEqual({
      code: 'TW_LINUX_DEB_FAILED_INVALID_ARGS',
      output: ['TW_LINUX_DEB_FAILED_INVALID_ARGS']
    });
    expect(runner.calls).toHaveLength(0);
  });

  it.each([
    ['missing artifact', { artifactExists: false }, 'TW_LINUX_DEB_FAILED_MISSING_ARTIFACT'],
    ['missing AppArmor profile', { profileExists: false }, 'TW_LINUX_DEB_FAILED_APPARMOR_PROFILE'],
    [
      'AppArmor profile without userns',
      { profileText: 'profile "tokenwatch" "/opt/TokenWatch/tokenwatch" {}\n' },
      'TW_LINUX_DEB_FAILED_APPARMOR_PROFILE'
    ],
    [
      'AppArmor profile without abi 4.0',
      { profileText: 'profile "tokenwatch" "/opt/TokenWatch/tokenwatch" { userns, }\n' },
      'TW_LINUX_DEB_FAILED_APPARMOR_PROFILE'
    ],
    [
      'missing installed executable',
      { executableExists: false },
      'TW_LINUX_DEB_FAILED_EXECUTABLE_MISSING'
    ],
    ['non-executable binary', { executableMode: false }, 'TW_LINUX_DEB_FAILED_EXECUTABLE_MISSING']
  ] as const)(
    'fails before launch for %s with a privacy-safe diagnostic code',
    (_name, options, expectedCode) => {
      // Given
      const fixture = createDebFixture();
      const runner = createRunner(fixture.artifactPath, options);

      // When
      const result = runVerifier(['--artifact', fixture.artifactPath], runner);

      // Then
      try {
        expect(result).toEqual({ code: expectedCode, output: [expectedCode] });
        expect(runner.calls).toHaveLength(0);
      } finally {
        fixture.cleanup();
      }
    }
  );

  it('rejects a non-deb file before launch', () => {
    // Given
    const directory = mkdtempSync(join(tmpdir(), 'tokenwatch-fake-deb-test-'));
    const fakeArtifactPath = join(directory, 'TokenWatch-0.1.4-amd64.deb');
    writeFileSync(fakeArtifactPath, 'not a debian archive\n');
    const runner = createRunner(fakeArtifactPath);

    // When
    const result = runVerifier(['--artifact', fakeArtifactPath], runner);

    // Then
    try {
      expect(result).toEqual({
        code: 'TW_LINUX_DEB_FAILED_INVALID_DEB',
        output: ['TW_LINUX_DEB_FAILED_INVALID_DEB']
      });
      expect(runner.calls).toHaveLength(0);
    } finally {
      rmSync(directory, { force: true, recursive: true });
    }
  });

  it('rejects a mismatched checksum before launch', () => {
    // Given
    const fixture = createDebFixture();
    writeFileSync(fixture.checksumPath, `${'0'.repeat(64)}  TokenWatch-0.1.4-amd64.deb\n`);
    const runner = createRunner(fixture.artifactPath);

    // When
    const result = runVerifier(
      ['--artifact', fixture.artifactPath, '--checksum', fixture.checksumPath],
      runner
    );

    // Then
    try {
      expect(result).toEqual({
        code: 'TW_LINUX_DEB_FAILED_CHECKSUM_MISMATCH',
        output: ['TW_LINUX_DEB_FAILED_CHECKSUM_MISMATCH']
      });
      expect(runner.calls).toHaveLength(0);
    } finally {
      fixture.cleanup();
    }
  });

  it.each([
    [
      'missing stdout marker',
      { status: 0, stdout: 'extra\n', stderr: marker },
      'TW_LINUX_DEB_FAILED_MISSING_MARKER'
    ],
    [
      'native module error',
      { status: 0, stdout: marker, stderr: 'better-sqlite3 error\n' },
      'TW_LINUX_DEB_FAILED_NATIVE_MODULE'
    ],
    [
      'privacy sentinel',
      { status: 0, stdout: marker, stderr: 'oauth token leaked\n' },
      'TW_LINUX_DEB_FAILED_PRIVACY_VIOLATION'
    ],
    [
      'sandbox failure',
      { status: null, signal: 'SIGTRAP', stdout: '', stderr: 'No usable sandbox!\n' },
      'TW_LINUX_DEB_FAILED_SANDBOX'
    ],
    [
      'display failure',
      { status: 1, stdout: '', stderr: 'Missing X server or $DISPLAY\n' },
      'TW_LINUX_DEB_FAILED_DISPLAY'
    ],
    [
      'timeout without marker',
      { status: null, signal: 'SIGTERM', timedOut: true, stdout: '', stderr: '' },
      'TW_LINUX_DEB_FAILED_TIMEOUT'
    ],
    [
      'non-zero process exit',
      { status: 1, stdout: marker, stderr: marker },
      'TW_LINUX_DEB_FAILED_PROCESS_EXIT'
    ]
  ] satisfies Array<[string, LinuxDebVerifierCommandResult, string]>)(
    'distinguishes failure cause for %s without leaking raw output',
    (_name, result, expectedCode) => {
      // Given
      const fixture = createDebFixture();
      const runner = createRunner(fixture.artifactPath, { result });

      // When
      const verifierResult = runVerifier(['--artifact', fixture.artifactPath], runner);

      // Then
      try {
        expect(verifierResult).toEqual({ code: expectedCode, output: [expectedCode] });
      } finally {
        fixture.cleanup();
      }
    }
  );

  it('emits only the privacy-safe failure code through the process boundary', () => {
    // When
    const result = spawnSync(
      join(process.cwd(), 'node_modules/.bin/tsx'),
      ['src/desktop/packaging/verifyLinuxDeb.ts', '--artifact', 'release/missing.deb'],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        shell: false
      }
    );

    // Then
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toBe('TW_LINUX_DEB_FAILED_MISSING_ARTIFACT\n');
  });
});
