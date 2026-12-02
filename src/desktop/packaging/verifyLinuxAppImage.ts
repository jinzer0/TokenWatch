import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const expectedMarker = 'tokenwatch_desktop_renderer_loaded\n';
const forbiddenOutputPattern =
  /api[_ -]?key|oauth|credential|secret|raw path|raw session|sql payload|stack trace|uncaught|preload.*error|better-sqlite3.*error|native module.*error/iu;
const nativeModuleErrorPattern =
  /better-sqlite3.*(?:error|fail|mismatch)|native module.*error|NODE_MODULE_VERSION|ERR_DLOPEN_FAILED/iu;
const sandboxErrorPattern =
  /suid sandbox|chrome-sandbox|no usable sandbox|setuid_sandbox_host|sandbox_linux|zygote_host_impl_linux|apparmor|unprivileged.*user.*namespace/iu;
const fuseErrorPattern =
  /libfuse|dlopen\(\): error loading libfuse|cannot mount appimage|fusermount|\bfuse:\s/iu;
const displayErrorPattern =
  /missing x server|cannot open display|unable to open x display|ozone_platform_x11|no display/iu;

export type LinuxStatusCode =
  | 'TW_LINUX_OK'
  | 'TW_LINUX_FAILED_INVALID_ARGS'
  | 'TW_LINUX_FAILED_MISSING_ARTIFACT'
  | 'TW_LINUX_FAILED_NOT_EXECUTABLE'
  | 'TW_LINUX_FAILED_INVALID_APPIMAGE'
  | 'TW_LINUX_FAILED_CHECKSUM_MISMATCH'
  | 'TW_LINUX_FAILED_NATIVE_MODULE'
  | 'TW_LINUX_FAILED_PRIVACY_VIOLATION'
  | 'TW_LINUX_FAILED_SANDBOX'
  | 'TW_LINUX_FAILED_FUSE'
  | 'TW_LINUX_FAILED_DISPLAY'
  | 'TW_LINUX_FAILED_TIMEOUT'
  | 'TW_LINUX_FAILED_PROCESS_EXIT'
  | 'TW_LINUX_FAILED_MISSING_MARKER';

type LinuxVerifierInputs = {
  readonly artifactPath: string;
  readonly checksumPath: string | undefined;
};

export type LinuxVerifierCommand = {
  readonly path: string;
  readonly arguments: readonly string[];
  readonly environment: NodeJS.ProcessEnv;
  readonly timeoutMs: number;
};

export type LinuxVerifierCommandResult = {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly signal?: NodeJS.Signals | null;
  readonly timedOut?: boolean;
  readonly spawnError?: boolean;
};

export type LinuxVerifierDependencies = {
  readonly environment: NodeJS.ProcessEnv;
  readonly exists: (path: string) => boolean;
  readonly isExecutable: (path: string) => boolean;
  readonly execute: (command: LinuxVerifierCommand) => LinuxVerifierCommandResult;
  readonly writeStatus: (status: LinuxStatusCode) => void;
};

export function runLinuxAppImageVerifier(
  commandArguments: readonly string[],
  dependencies: LinuxVerifierDependencies
): LinuxStatusCode {
  const argumentsWithoutSeparator =
    commandArguments[0] === '--' ? commandArguments.slice(1) : commandArguments;
  const inputs = parseInputs(argumentsWithoutSeparator);
  const status =
    inputs === null ? 'TW_LINUX_FAILED_INVALID_ARGS' : verifyAppImage(inputs, dependencies);
  return report(status, dependencies);
}

function parseInputs(commandArguments: readonly string[]): LinuxVerifierInputs | null {
  if (
    (commandArguments.length !== 2 && commandArguments.length !== 4) ||
    commandArguments[0] !== '--artifact' ||
    commandArguments[1] === undefined ||
    commandArguments[1].length === 0 ||
    (commandArguments.length === 4 && commandArguments[2] !== '--checksum')
  ) {
    return null;
  }
  return { artifactPath: commandArguments[1], checksumPath: commandArguments[3] };
}

function verifyAppImage(
  inputs: LinuxVerifierInputs,
  dependencies: LinuxVerifierDependencies
): LinuxStatusCode {
  if (!dependencies.exists(inputs.artifactPath)) return 'TW_LINUX_FAILED_MISSING_ARTIFACT';
  if (!dependencies.isExecutable(inputs.artifactPath)) return 'TW_LINUX_FAILED_NOT_EXECUTABLE';
  if (!isAppImage(inputs.artifactPath)) return 'TW_LINUX_FAILED_INVALID_APPIMAGE';
  if (
    inputs.checksumPath !== undefined &&
    !checksumMatches(inputs.artifactPath, inputs.checksumPath)
  ) {
    return 'TW_LINUX_FAILED_CHECKSUM_MISMATCH';
  }

  const result = dependencies.execute({
    path: inputs.artifactPath,
    arguments: [],
    environment: {
      ...dependencies.environment,
      APPIMAGE_EXTRACT_AND_RUN: '1',
      TOKENWATCH_DB_PATH:
        dependencies.environment.TOKENWATCH_DB_PATH ?? '/tmp/tokenwatch-appimage-smoke.db',
      TOKENWATCH_DESKTOP_SMOKE_LOG: '1',
      TOKENWATCH_DESKTOP_SMOKE_MARKER_PATH:
        dependencies.environment.TOKENWATCH_DESKTOP_SMOKE_MARKER_PATH ??
        '/tmp/tokenwatch-appimage-smoke-marker.log'
    },
    timeoutMs: 30000
  });

  return classifyCommandResult(result);
}

function classifyCommandResult(result: LinuxVerifierCommandResult): LinuxStatusCode {
  const combinedOutput = `${result.stdout}\n${result.stderr}`;

  if (nativeModuleErrorPattern.test(combinedOutput)) {
    return 'TW_LINUX_FAILED_NATIVE_MODULE';
  }
  if (forbiddenOutputPattern.test(result.stdout) || forbiddenOutputPattern.test(result.stderr)) {
    return 'TW_LINUX_FAILED_PRIVACY_VIOLATION';
  }
  if (
    result.spawnError !== true &&
    (result.status === 0 || result.status === null) &&
    result.stdout.includes(expectedMarker) &&
    result.stderr.includes(expectedMarker)
  ) {
    return 'TW_LINUX_OK';
  }
  if (sandboxErrorPattern.test(combinedOutput) || result.signal === 'SIGTRAP') {
    return 'TW_LINUX_FAILED_SANDBOX';
  }
  if (fuseErrorPattern.test(combinedOutput)) {
    return 'TW_LINUX_FAILED_FUSE';
  }
  if (displayErrorPattern.test(combinedOutput)) {
    return 'TW_LINUX_FAILED_DISPLAY';
  }
  if (result.timedOut === true) {
    return 'TW_LINUX_FAILED_TIMEOUT';
  }
  if (
    result.spawnError === true ||
    (result.status !== 0 && result.status !== null) ||
    (result.signal !== null && result.signal !== undefined)
  ) {
    return 'TW_LINUX_FAILED_PROCESS_EXIT';
  }
  return 'TW_LINUX_FAILED_MISSING_MARKER';
}

function isAppImage(artifactPath: string): boolean {
  try {
    const header = readFileSync(artifactPath).subarray(8, 11);
    return header[0] === 0x41 && header[1] === 0x49 && (header[2] === 0x01 || header[2] === 0x02);
  } catch {
    return false;
  }
}

function checksumMatches(artifactPath: string, checksumPath: string): boolean {
  try {
    const expected = readFileSync(checksumPath, 'utf8').trim().split(/\s+/)[0];
    if (expected === undefined || !/^[a-f0-9]{64}$/u.test(expected)) return false;
    const actual = createHash('sha256').update(readFileSync(artifactPath)).digest('hex');
    return actual === expected;
  } catch {
    return false;
  }
}

function report(status: LinuxStatusCode, dependencies: LinuxVerifierDependencies): LinuxStatusCode {
  dependencies.writeStatus(status);
  return status;
}

function isExecutable(path: string): boolean {
  try {
    return (statSync(path).mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

function execute(command: LinuxVerifierCommand): LinuxVerifierCommandResult {
  const result = spawnSync(command.path, command.arguments, {
    encoding: 'utf8',
    env: command.environment,
    shell: false,
    timeout: command.timeoutMs
  });
  const errorCode = (result.error as NodeJS.ErrnoException | undefined)?.code;
  const timedOut = errorCode === 'ETIMEDOUT';
  const spawnError = result.error !== undefined && !timedOut;
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
    signal: result.signal,
    timedOut,
    spawnError
  };
}

function runCli(): void {
  const status = runLinuxAppImageVerifier(process.argv.slice(2), {
    environment: process.env,
    exists: existsSync,
    isExecutable,
    execute,
    writeStatus: (value) => {
      const stream = value === 'TW_LINUX_OK' ? process.stdout : process.stderr;
      stream.write(`${value}\n`);
    }
  });
  process.exitCode = status === 'TW_LINUX_OK' ? 0 : 1;
}

const invokedScript = process.argv[1];
if (invokedScript !== undefined && resolve(invokedScript) === fileURLToPath(import.meta.url)) {
  runCli();
}
