import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const expectedMarker = 'tokenwatch_desktop_renderer_loaded\n';
const defaultInstalledExecutable = '/opt/TokenWatch/tokenwatch';
const defaultAppArmorProfilePath = '/etc/apparmor.d/tokenwatch';
const debArchiveMagic = '!<arch>\n';
const forbiddenOutputPattern =
  /api[_ -]?key|oauth|credential|secret|raw path|raw session|sql payload|stack trace|uncaught|preload.*error|better-sqlite3.*error|native module.*error/iu;
const nativeModuleErrorPattern =
  /better-sqlite3.*(?:error|fail|mismatch)|native module.*error|NODE_MODULE_VERSION|ERR_DLOPEN_FAILED/iu;
const sandboxErrorPattern =
  /suid sandbox|chrome-sandbox|no usable sandbox|setuid_sandbox_host|sandbox_linux|zygote_host_impl_linux|apparmor|unprivileged.*user.*namespace/iu;
const displayErrorPattern =
  /missing x server|cannot open display|unable to open x display|ozone_platform_x11|no display/iu;

export type LinuxDebStatusCode =
  | 'TW_LINUX_DEB_OK'
  | 'TW_LINUX_DEB_FAILED_INVALID_ARGS'
  | 'TW_LINUX_DEB_FAILED_MISSING_ARTIFACT'
  | 'TW_LINUX_DEB_FAILED_INVALID_DEB'
  | 'TW_LINUX_DEB_FAILED_CHECKSUM_MISMATCH'
  | 'TW_LINUX_DEB_FAILED_APPARMOR_PROFILE'
  | 'TW_LINUX_DEB_FAILED_EXECUTABLE_MISSING'
  | 'TW_LINUX_DEB_FAILED_NATIVE_MODULE'
  | 'TW_LINUX_DEB_FAILED_PRIVACY_VIOLATION'
  | 'TW_LINUX_DEB_FAILED_SANDBOX'
  | 'TW_LINUX_DEB_FAILED_DISPLAY'
  | 'TW_LINUX_DEB_FAILED_TIMEOUT'
  | 'TW_LINUX_DEB_FAILED_PROCESS_EXIT'
  | 'TW_LINUX_DEB_FAILED_MISSING_MARKER';

type LinuxDebVerifierInputs = {
  readonly artifactPath: string;
  readonly checksumPath: string | undefined;
  readonly executablePath: string;
  readonly appArmorProfilePath: string;
};

export type LinuxDebVerifierCommand = {
  readonly path: string;
  readonly arguments: readonly string[];
  readonly environment: NodeJS.ProcessEnv;
  readonly timeoutMs: number;
};

export type LinuxDebVerifierCommandResult = {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
  readonly signal?: NodeJS.Signals | null;
  readonly timedOut?: boolean;
  readonly spawnError?: boolean;
};

export type LinuxDebVerifierDependencies = {
  readonly environment: NodeJS.ProcessEnv;
  readonly exists: (path: string) => boolean;
  readonly isExecutable: (path: string) => boolean;
  readonly readText: (path: string) => string;
  readonly execute: (command: LinuxDebVerifierCommand) => LinuxDebVerifierCommandResult;
  readonly writeStatus: (status: LinuxDebStatusCode) => void;
};

export function runLinuxDebVerifier(
  commandArguments: readonly string[],
  dependencies: LinuxDebVerifierDependencies
): LinuxDebStatusCode {
  const argumentsWithoutSeparator =
    commandArguments[0] === '--' ? commandArguments.slice(1) : commandArguments;
  const inputs = parseInputs(argumentsWithoutSeparator);
  const status =
    inputs === null ? 'TW_LINUX_DEB_FAILED_INVALID_ARGS' : verifyDebPackage(inputs, dependencies);
  return report(status, dependencies);
}

function parseInputs(commandArguments: readonly string[]): LinuxDebVerifierInputs | null {
  let artifactPath: string | undefined;
  let checksumPath: string | undefined;
  let executablePath = defaultInstalledExecutable;
  let appArmorProfilePath = defaultAppArmorProfilePath;

  if (commandArguments.length === 0 || commandArguments.length % 2 !== 0) {
    return null;
  }

  for (let index = 0; index < commandArguments.length; index += 2) {
    const flag = commandArguments[index];
    const value = commandArguments[index + 1];
    if (value === undefined || value.length === 0) return null;

    switch (flag) {
      case '--artifact':
        artifactPath = value;
        break;
      case '--checksum':
        checksumPath = value;
        break;
      case '--executable':
        executablePath = value;
        break;
      case '--apparmor-profile':
        appArmorProfilePath = value;
        break;
      default:
        return null;
    }
  }

  if (artifactPath === undefined) return null;
  return { artifactPath, checksumPath, executablePath, appArmorProfilePath };
}

function verifyDebPackage(
  inputs: LinuxDebVerifierInputs,
  dependencies: LinuxDebVerifierDependencies
): LinuxDebStatusCode {
  if (!dependencies.exists(inputs.artifactPath)) return 'TW_LINUX_DEB_FAILED_MISSING_ARTIFACT';
  if (!isDebArchive(inputs.artifactPath)) return 'TW_LINUX_DEB_FAILED_INVALID_DEB';
  if (
    inputs.checksumPath !== undefined &&
    !checksumMatches(inputs.artifactPath, inputs.checksumPath)
  ) {
    return 'TW_LINUX_DEB_FAILED_CHECKSUM_MISMATCH';
  }
  if (!hasValidAppArmorProfile(inputs.appArmorProfilePath, inputs.executablePath, dependencies)) {
    return 'TW_LINUX_DEB_FAILED_APPARMOR_PROFILE';
  }
  if (
    !dependencies.exists(inputs.executablePath) ||
    !dependencies.isExecutable(inputs.executablePath)
  ) {
    return 'TW_LINUX_DEB_FAILED_EXECUTABLE_MISSING';
  }

  const result = dependencies.execute({
    path: inputs.executablePath,
    arguments: [],
    environment: {
      ...dependencies.environment,
      TOKENWATCH_DB_PATH:
        dependencies.environment.TOKENWATCH_DB_PATH ?? '/tmp/tokenwatch-deb-smoke.db',
      TOKENWATCH_DESKTOP_SMOKE_LOG: '1',
      TOKENWATCH_DESKTOP_SMOKE_MARKER_PATH:
        dependencies.environment.TOKENWATCH_DESKTOP_SMOKE_MARKER_PATH ??
        '/tmp/tokenwatch-deb-smoke-marker.log'
    },
    timeoutMs: 30000
  });

  return classifyCommandResult(result);
}

function isDebArchive(artifactPath: string): boolean {
  try {
    const header = readFileSync(artifactPath).subarray(0, 64).toString('utf8');
    return header.startsWith(debArchiveMagic) && header.includes('debian-binary');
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

function hasValidAppArmorProfile(
  profilePath: string,
  executablePath: string,
  dependencies: LinuxDebVerifierDependencies
): boolean {
  if (!dependencies.exists(profilePath)) return false;
  try {
    const profile = dependencies.readText(profilePath);
    return (
      profile.includes('abi <abi/4.0>,') &&
      profile.includes('userns,') &&
      profile.includes(executablePath)
    );
  } catch {
    return false;
  }
}

function classifyCommandResult(result: LinuxDebVerifierCommandResult): LinuxDebStatusCode {
  const combinedOutput = `${result.stdout}\n${result.stderr}`;

  if (nativeModuleErrorPattern.test(combinedOutput)) {
    return 'TW_LINUX_DEB_FAILED_NATIVE_MODULE';
  }
  if (forbiddenOutputPattern.test(result.stdout) || forbiddenOutputPattern.test(result.stderr)) {
    return 'TW_LINUX_DEB_FAILED_PRIVACY_VIOLATION';
  }
  if (
    result.spawnError !== true &&
    (result.status === 0 || result.status === null) &&
    result.stdout.includes(expectedMarker) &&
    result.stderr.includes(expectedMarker)
  ) {
    return 'TW_LINUX_DEB_OK';
  }
  if (sandboxErrorPattern.test(combinedOutput) || result.signal === 'SIGTRAP') {
    return 'TW_LINUX_DEB_FAILED_SANDBOX';
  }
  if (displayErrorPattern.test(combinedOutput)) {
    return 'TW_LINUX_DEB_FAILED_DISPLAY';
  }
  if (result.timedOut === true) {
    return 'TW_LINUX_DEB_FAILED_TIMEOUT';
  }
  if (
    result.spawnError === true ||
    (result.status !== 0 && result.status !== null) ||
    (result.signal !== null && result.signal !== undefined)
  ) {
    return 'TW_LINUX_DEB_FAILED_PROCESS_EXIT';
  }
  return 'TW_LINUX_DEB_FAILED_MISSING_MARKER';
}

function report(
  status: LinuxDebStatusCode,
  dependencies: LinuxDebVerifierDependencies
): LinuxDebStatusCode {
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

function execute(command: LinuxDebVerifierCommand): LinuxDebVerifierCommandResult {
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
  const status = runLinuxDebVerifier(process.argv.slice(2), {
    environment: process.env,
    exists: existsSync,
    isExecutable,
    readText: (path) => readFileSync(path, 'utf8'),
    execute,
    writeStatus: (value) => {
      const stream = value === 'TW_LINUX_DEB_OK' ? process.stdout : process.stderr;
      stream.write(`${value}\n`);
    }
  });
  process.exitCode = status === 'TW_LINUX_DEB_OK' ? 0 : 1;
}

const invokedScript = process.argv[1];
if (invokedScript !== undefined && resolve(invokedScript) === fileURLToPath(import.meta.url)) {
  runCli();
}
