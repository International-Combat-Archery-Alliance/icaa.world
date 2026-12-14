/**
 * Shared helpers for the E2E stack lifecycle scripts.
 *
 * Rules of engagement:
 * - Only start what is missing; if a port is occupied, verify the service is
 *   healthy and expected, otherwise fail with a clear message.
 * - Never stop a process/container this run did not start.
 * - `docker compose down/rm` is never used.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  config,
  hostUrlForContainer,
  portFromUrl,
} from '../../e2e/support/config';

export type BackendKind = 'event' | 'articles';

export interface BackendDefinition {
  kind: BackendKind;
  label: string;
  backendDir: string;
  binaryPath: string;
  baseUrl: string;
  hostPort: number;
  tableName: string;
  healthPath: string;
}

export interface RunningProcess {
  name: string;
  proc: Bun.Subprocess;
}

const BIN_DIR = path.join(config.repoRoot, '.e2e', 'bin');
const EVENT_TABLE = 'event-registration-e2e';
const ARTICLES_TABLE = 'articles-api-e2e';
const BACKEND_CONTAINER_PORT = 3000;

export function log(scope: string, message: string): void {
  console.log(`[e2e:${scope}] ${message}`);
}

export function backendDefinition(kind: BackendKind): BackendDefinition {
  if (kind === 'event') {
    return {
      kind,
      label: 'event-registration',
      backendDir: config.eventBackendDir,
      binaryPath: path.join(BIN_DIR, 'event-api'),
      baseUrl: config.eventApiUrl,
      hostPort: portFromUrl(config.eventApiUrl),
      tableName: EVENT_TABLE,
      healthPath: '/events/v1',
    };
  }
  return {
    kind,
    label: 'articles-api',
    backendDir: config.articlesBackendDir,
    binaryPath: path.join(BIN_DIR, 'articles-api'),
    baseUrl: config.articlesApiUrl,
    hostPort: portFromUrl(config.articlesApiUrl),
    tableName: ARTICLES_TABLE,
    healthPath: '/articles/v1?limit=1',
  };
}

export function runSync(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {},
): void {
  const result = spawnSync(command, args, {
    cwd: options.cwd,
    env: { ...process.env, ...options.env },
    stdio: 'inherit',
  });
  if (result.error) {
    throw new Error(`${command} failed to start: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} exited with ${result.status ?? 'signal'}`,
    );
  }
}

function runCapture(
  command: string,
  args: string[],
): { status: number | null; output: string } {
  const result = spawnSync(command, args, {
    env: process.env,
    encoding: 'utf8',
  });
  return {
    status: result.status,
    output: `${result.stdout ?? ''}${result.stderr ?? ''}`,
  };
}

export async function isPortOpen(
  host: string,
  port: number,
  timeoutMs = 500,
): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = net.connect({ host, port });
    const finish = (open: boolean) => {
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
  });
}

export async function waitForPort(
  host: string,
  port: number,
  timeoutMs: number,
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await isPortOpen(host, port)) return true;
    await Bun.sleep(250);
  }
  return false;
}

async function fetchWithTimeout(url: string): Promise<Response | null> {
  try {
    return await fetch(url, { signal: AbortSignal.timeout(5_000) });
  } catch {
    return null;
  }
}

export async function waitForHttp(
  url: string,
  check: (response: Response) => Promise<boolean> | boolean,
  timeoutMs: number,
  label: string,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let last = 'no response';
  while (Date.now() < deadline) {
    const response = await fetchWithTimeout(url);
    if (response) {
      try {
        if (await check(response)) return;
      } catch {
        // Retry malformed/partial responses during startup.
      }
      last = `HTTP ${response.status}`;
    }
    await Bun.sleep(250);
  }
  throw new Error(
    `${label} did not become healthy at ${url} within ${Math.round(
      timeoutMs / 1000,
    )}s (last: ${last}).`,
  );
}

export async function checkAuthStub(
  baseUrl = config.authStubUrl,
): Promise<boolean> {
  const response = await fetchWithTimeout(`${baseUrl}/health`);
  if (!response?.ok) return false;
  try {
    const body = (await response.json()) as { status?: string; kid?: string };
    return body.status === 'ok' && body.kid === 'user-e2e';
  } catch {
    return false;
  }
}

export async function checkEventApi(
  baseUrl = config.eventApiUrl,
): Promise<boolean> {
  const response = await fetchWithTimeout(`${baseUrl}/events/v1`);
  if (!response?.ok) return false;
  try {
    const body = (await response.json()) as {
      data?: unknown;
      hasNextPage?: unknown;
    };
    return Array.isArray(body.data) && typeof body.hasNextPage === 'boolean';
  } catch {
    return false;
  }
}

export async function checkArticlesApi(
  baseUrl = config.articlesApiUrl,
): Promise<boolean> {
  const response = await fetchWithTimeout(`${baseUrl}/articles/v1?limit=1`);
  if (!response?.ok) return false;
  try {
    const body = (await response.json()) as {
      data?: unknown;
      hasNextPage?: unknown;
    };
    return Array.isArray(body.data) && typeof body.hasNextPage === 'boolean';
  } catch {
    return false;
  }
}

export async function checkFrontend(
  baseUrl = config.frontendUrl,
): Promise<boolean> {
  const response = await fetchWithTimeout(baseUrl);
  if (!response?.ok) return false;
  const html = await response.text();
  return html.includes('id="root"') && html.includes('ICAA');
}

export async function checkBackend(kind: BackendKind): Promise<boolean> {
  return kind === 'event' ? checkEventApi() : checkArticlesApi();
}

export async function mintStubToken(): Promise<string> {
  const response = await fetch(`${config.authStubUrl}/test-token?roles=ADMIN`);
  if (!response.ok) {
    throw new Error(
      `auth stub /test-token failed with HTTP ${response.status}`,
    );
  }
  const body = (await response.json()) as { token?: string };
  if (!body.token) throw new Error('auth stub /test-token returned no token');
  return body.token;
}

/**
 * Proves the running backend actually trusts the current stub key by hitting
 * an admin-only endpoint. A valid token yields 200 (event test-email) or 200
 * (articles admin list); a foreign/older JWKS yields 401/403.
 */
export async function backendTrustsStub(kind: BackendKind): Promise<boolean> {
  const token = await mintStubToken();
  const response =
    kind === 'event'
      ? await fetch(`${config.eventApiUrl}/events/v1/admin/test-email`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ email: 'e2e-probe@icaa.world' }),
          signal: AbortSignal.timeout(5_000),
        })
      : await fetch(`${config.articlesApiUrl}/articles/v1/admin?limit=1`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5_000),
        });
  return response.ok;
}

export async function ensureInfra(): Promise<void> {
  log(
    'infra',
    'ensuring shared DynamoDB + Jaeger containers (docker compose up -d)',
  );
  // Jaeger is not required for persistence, but the backends force-flush spans
  // after every request. Pointing the exporter at a live local collector keeps
  // API responses fast; without it each response waits for the 3s flush
  // timeout. Never `down`/`rm` here.
  runSync('docker', ['compose', 'up', '-d', 'dynamodb', 'jaeger'], {
    cwd: config.repoRoot,
  });
  await waitForHttp(
    config.dynamoEndpoint,
    () => true,
    45_000,
    'DynamoDB Local',
  );
  if (!(await waitForPort('localhost', 4317, 30_000))) {
    throw new Error(
      'Jaeger OTLP port 4317 did not open. Backend E2E responses would stall ' +
        'on trace flushes. Check `docker compose up -d jaeger`.',
    );
  }

  const network = runCapture('docker', ['network', 'inspect', 'icaa-shared']);
  if (network.status !== 0) {
    throw new Error(
      'Docker network "icaa-shared" is missing. Run ' +
        '`bun run run-shared-infra` from the icaa.world repo and retry.',
    );
  }

  createTable(EVENT_TABLE);
  createTable(ARTICLES_TABLE);
}

function createTable(tableName: string): void {
  const args = [
    'run',
    '--rm',
    '--network',
    'icaa-shared',
    '-e',
    'AWS_ACCESS_KEY_ID=local',
    '-e',
    'AWS_SECRET_ACCESS_KEY=local',
    '-e',
    'AWS_DEFAULT_REGION=us-east-1',
    'amazon/aws-cli',
    'dynamodb',
    'create-table',
    '--endpoint-url',
    'http://dynamodb:8000',
    '--region',
    'us-east-1',
    '--table-name',
    tableName,
    '--billing-mode',
    'PAY_PER_REQUEST',
    '--attribute-definitions',
    'AttributeName=PK,AttributeType=S',
    'AttributeName=SK,AttributeType=S',
    'AttributeName=GSI1PK,AttributeType=S',
    'AttributeName=GSI1SK,AttributeType=S',
    'AttributeName=GSI2PK,AttributeType=S',
    'AttributeName=GSI2SK,AttributeType=S',
    '--key-schema',
    'AttributeName=PK,KeyType=HASH',
    'AttributeName=SK,KeyType=RANGE',
    '--global-secondary-indexes',
    JSON.stringify([
      {
        IndexName: 'GSI1',
        KeySchema: [
          { AttributeName: 'GSI1PK', KeyType: 'HASH' },
          { AttributeName: 'GSI1SK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
      {
        IndexName: 'GSI2',
        KeySchema: [
          { AttributeName: 'GSI2PK', KeyType: 'HASH' },
          { AttributeName: 'GSI2SK', KeyType: 'RANGE' },
        ],
        Projection: { ProjectionType: 'ALL' },
      },
    ]),
  ];

  let lastOutput = '';
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    const result = runCapture('docker', args);
    const output = result.output;
    lastOutput = output;
    if (result.status === 0) {
      log('infra', `table ${tableName} ready`);
      return;
    }
    if (output.includes('ResourceInUseException')) {
      log('infra', `table ${tableName} already exists`);
      return;
    }
    if (
      !output.includes('Connection refused') &&
      !output.includes('could not connect') &&
      !output.includes('Cannot connect')
    ) {
      break;
    }
    Bun.sleepSync(500);
  }
  throw new Error(
    `failed to create DynamoDB table ${tableName}:\n${lastOutput.trim()}`,
  );
}

export function buildBackend(definition: BackendDefinition): void {
  if (!fs.existsSync(path.join(definition.backendDir, 'go.mod'))) {
    throw new Error(
      `Backend checkout for ${definition.label} not found at ` +
        `${definition.backendDir}. Set ${
          definition.kind === 'event'
            ? 'E2E_EVENT_BACKEND_DIR'
            : 'E2E_ARTICLES_BACKEND_DIR'
        } to a valid checkout.`,
    );
  }
  fs.mkdirSync(BIN_DIR, { recursive: true });
  log(
    'build',
    `building ${definition.label} from ${definition.backendDir} -> ${definition.binaryPath}`,
  );
  runSync('go', ['build', '-o', definition.binaryPath, './cmd'], {
    cwd: definition.backendDir,
    env: { CGO_ENABLED: '0' },
  });
  if (!fs.existsSync(definition.binaryPath)) {
    throw new Error(`go build did not produce ${definition.binaryPath}`);
  }
}

function containerName(kind: string): string {
  return `icaa-e2e-${kind}-${process.pid}-${Date.now().toString(36)}`;
}

function jwksUrlForContainer(): string {
  return new URL(
    '/login/.well-known/jwks.json',
    hostUrlForContainer(config.authStubUrl),
  ).toString();
}

export function startBackendContainer(
  definition: BackendDefinition,
): RunningProcess {
  const name = containerName(definition.kind);
  const containerBinary = `/app/${definition.kind}-api`;
  const args = [
    'run',
    '--rm',
    '--name',
    name,
    '--network',
    'icaa-shared',
    '--add-host',
    'host.docker.internal:host-gateway',
    '-p',
    `${definition.hostPort}:${BACKEND_CONTAINER_PORT}`,
    '-e',
    'AWS_SAM_LOCAL=true',
    '-e',
    'HOST=0.0.0.0',
    '-e',
    `PORT=${BACKEND_CONTAINER_PORT}`,
    '-e',
    `DYNAMO_TABLE_NAME=${definition.tableName}`,
    '-e',
    'AWS_REGION=us-east-1',
    '-e',
    'AWS_ACCESS_KEY_ID=local',
    '-e',
    'AWS_SECRET_ACCESS_KEY=local',
    '-e',
    `LOGIN_JWKS_URL=${jwksUrlForContainer()}`,
    // Live local collector: keeps the backend's per-request trace flush fast.
    '-e',
    'OTEL_EXPORTER_OTLP_ENDPOINT=jaeger:4317',
    '-e',
    'NEW_RELIC_LICENSE_KEY=',
    '-v',
    `${definition.binaryPath}:${containerBinary}:ro`,
    'alpine:3.22',
    containerBinary,
  ];
  log(
    'docker',
    `starting ${definition.label} as ${name} (host :${definition.hostPort})`,
  );
  const proc = Bun.spawn(['docker', ...args], {
    stdout: 'inherit',
    stderr: 'inherit',
  });
  return { name, proc };
}

export function startProcess(
  command: string[],
  cwd = config.repoRoot,
  label = command[0],
): RunningProcess {
  log('spawn', `${label}: ${command.join(' ')}`);
  const proc = Bun.spawn(command, {
    cwd,
    stdout: 'inherit',
    stderr: 'inherit',
    env: process.env,
  });
  return { name: label, proc };
}

export async function stopContainer(name: string): Promise<void> {
  runCapture('docker', ['stop', '--time', '5', name]);
}

export async function stopProcess(running: RunningProcess): Promise<void> {
  if (running.proc.exitCode !== null) return;
  running.proc.kill('SIGTERM');
  const exited = await Promise.race([
    running.proc.exited.then(() => 'exited' as const),
    Bun.sleep(5_000).then(() => 'timeout' as const),
  ]);
  if (exited === 'timeout') {
    running.proc.kill('SIGKILL');
  }
}

export async function waitForBackend(
  definition: BackendDefinition,
): Promise<void> {
  await waitForHttp(
    `${definition.baseUrl}${definition.healthPath}`,
    async (response) => {
      if (!response.ok) return false;
      const body = (await response.json()) as {
        data?: unknown;
        hasNextPage?: unknown;
      };
      return Array.isArray(body.data) && typeof body.hasNextPage === 'boolean';
    },
    90_000,
    definition.label,
  );
}

/**
 * Waits until a reused backend accepts the current stub token. Reusing a
 * backend started with a different JWKS/key is a hard error: we never kill
 * or replace it.
 */
export async function assertReusedBackendTrustsStub(
  kind: BackendKind,
): Promise<void> {
  if (await backendTrustsStub(kind)) return;
  const definition = backendDefinition(kind);
  throw new Error(
    `Existing ${definition.label} on port ${definition.hostPort} does not ` +
      'accept the current E2E auth stub token. It was likely started with a ' +
      'different JWKS (or an earlier stub run). Stop that process yourself, ' +
      'then retry. The harness never kills processes it did not start.',
  );
}

/**
 * A service this run started (and therefore owns). Reused services have no
 * running process/container and are never touched during cleanup.
 */
export interface ManagedService {
  running?: RunningProcess;
  containerName?: string;
}

export async function waitForAuthStub(timeoutMs = 90_000): Promise<void> {
  if (await checkAuthStub()) return;
  await waitForHttp(
    `${config.authStubUrl}/health`,
    async (response) => {
      if (!response.ok) return false;
      const body = (await response.json()) as { status?: string; kid?: string };
      return body.status === 'ok' && body.kid === 'user-e2e';
    },
    timeoutMs,
    'auth stub (backends fetch its JWKS at boot)',
  );
}

export async function ensureAuthStubRunning(): Promise<ManagedService> {
  if (await checkAuthStub()) {
    log('auth-stub', `reusing healthy service at ${config.authStubUrl}`);
    return {};
  }
  const host = new URL(config.authStubUrl).hostname;
  const port = portFromUrl(config.authStubUrl);
  if (await isPortOpen(host, port)) {
    throw new Error(
      `Port ${port} is in use but ${config.authStubUrl} is not the E2E auth ` +
        'stub (health check failed). Stop the foreign process; the harness ' +
        'never kills processes it did not start.',
    );
  }
  const running = startProcess(
    ['bun', path.join('e2e', 'support', 'auth-stub.ts')],
    config.repoRoot,
    'auth-stub',
  );
  try {
    await waitForAuthStub(30_000);
  } catch (error) {
    await stopProcess(running);
    throw error;
  }
  return { running };
}

export async function ensureBackendRunning(
  kind: BackendKind,
): Promise<ManagedService> {
  const definition = backendDefinition(kind);

  if (await checkBackend(kind)) {
    await assertReusedBackendTrustsStub(kind);
    log(
      'backend',
      `reusing healthy ${definition.label} at ${definition.baseUrl}`,
    );
    return {};
  }

  const host = new URL(definition.baseUrl).hostname;
  if (await isPortOpen(host, definition.hostPort)) {
    throw new Error(
      `Port ${definition.hostPort} is in use but ${definition.label} is not ` +
        'responding as expected. Stop the foreign process or free the port; ' +
        'the harness never kills processes it did not start.',
    );
  }

  buildBackend(definition);
  const running = startBackendContainer(definition);
  try {
    await waitForBackend(definition);
    if (!(await backendTrustsStub(kind))) {
      throw new Error(
        `Started ${definition.label} but it rejected the auth stub token. ` +
          `Check LOGIN_JWKS_URL and the JWKS at ${config.authStubUrl}.`,
      );
    }
  } catch (error) {
    await stopContainer(running.name);
    await stopProcess(running);
    throw error;
  }
  return { running, containerName: running.name };
}

export async function ensurePreviewRunning(): Promise<ManagedService> {
  if (await checkFrontend()) {
    log('preview', `reusing healthy service at ${config.frontendUrl}`);
    return {};
  }
  const host = new URL(config.frontendUrl).hostname;
  const port = portFromUrl(config.frontendUrl);
  if (await isPortOpen(host, port)) {
    throw new Error(
      `Port ${port} is in use but ${config.frontendUrl} is not the E2E ` +
        'preview build. Stop the foreign process; the harness never kills ' +
        'processes it did not start.',
    );
  }

  const distIndex = path.join(config.repoRoot, 'dist-e2e', 'index.html');
  if (!fs.existsSync(distIndex)) {
    log('preview', 'dist-e2e missing; running bun run build:e2e');
    runSync('bun', ['run', 'build:e2e'], {
      cwd: config.repoRoot,
      env: {
        VITE_EVENT_API_URL: config.eventApiUrl,
        VITE_LOGIN_API_URL: config.authStubUrl,
        VITE_ARTICLES_API_URL: config.articlesApiUrl,
        VITE_ASSETS_API_URL: config.authStubUrl,
        VITE_DONATION_API_URL: config.authStubUrl,
        VITE_MAILING_LIST_API_URL: config.authStubUrl,
        VITE_VOTING_API_URL: config.authStubUrl,
      },
    });
  }

  const viteBin = path.join(config.repoRoot, 'node_modules', '.bin', 'vite');
  const running = startProcess(
    [
      viteBin,
      'preview',
      '--host',
      host,
      '--port',
      String(port),
      '--strictPort',
      '--outDir',
      'dist-e2e',
    ],
    config.repoRoot,
    'vite-preview',
  );
  try {
    await waitForHttp(
      config.frontendUrl,
      async (response) => {
        if (!response.ok) return false;
        const html = await response.text();
        return html.includes('id="root"') && html.includes('ICAA');
      },
      90_000,
      'Vite preview',
    );
  } catch (error) {
    await stopProcess(running);
    throw error;
  }
  return { running };
}

export async function cleanupManaged(
  services: ManagedService[],
): Promise<void> {
  for (const service of [...services].reverse()) {
    if (service.containerName) {
      await stopContainer(service.containerName);
    }
    if (service.running) {
      await stopProcess(service.running);
    }
  }
}

/** Register signal handlers and keep the process alive (reused services). */
export function holdUntilSignal(cleanup: () => Promise<void>): Promise<never> {
  return new Promise<never>(() => {
    let stopping = false;
    const stop = (code: number) => {
      if (stopping) return;
      stopping = true;
      void cleanup()
        .catch((error: unknown) => {
          console.error('[e2e] cleanup failed:', error);
        })
        .finally(() => process.exit(code));
    };
    process.on('SIGINT', () => stop(0));
    process.on('SIGTERM', () => stop(0));
  });
}

/**
 * Run a long-lived child, forward SIGINT/SIGTERM to cleanup, and exit with the
 * child's status if it dies on its own.
 */
export async function superviseProcess(
  running: RunningProcess,
  cleanup: () => Promise<void>,
): Promise<never> {
  let stopping = false;
  const stop = (code: number) => {
    if (stopping) return;
    stopping = true;
    void cleanup()
      .catch((error: unknown) => {
        console.error('[e2e] cleanup failed:', error);
      })
      .finally(() => process.exit(code));
  };
  process.on('SIGINT', () => stop(0));
  process.on('SIGTERM', () => stop(0));

  const code = await running.proc.exited;
  if (!stopping) {
    await cleanup();
  }
  throw new Error(
    `${running.name} exited unexpectedly with code ${code}. ` +
      'Check the service logs above.',
  );
}
