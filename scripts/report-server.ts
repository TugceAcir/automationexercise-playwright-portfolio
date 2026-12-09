import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

export type RunnerGroupId = 'ui' | 'accessibility' | 'api';

export type CatalogScenario = {
  id: string;
  title: string;
  file: string;
  suite?: 'read' | 'lifecycle';
  executions: number;
};

export type CatalogGroup = {
  id: RunnerGroupId;
  executions: number;
  scenarios: CatalogScenario[];
  unavailableReason?: string;
};

type SuiteProfileBase = {
  group: RunnerGroupId;
  label: string;
  suite?: 'read' | 'lifecycle';
  dir: string;
  list: string[];
  args: string[];
  env?: Record<string, string>;
  results?: string;
  index: string;
  route: string;
  summary?: string[];
  requiredFile?: string;
  unavailableReason?: string;
};

type LoadedSuiteProfile = SuiteProfileBase & {
  executions: number;
  scenarios: CatalogScenario[];
  catalogError?: string;
};

type StageTotals = {
  passed: number;
  flaky: number;
  failed: number;
  skipped: number;
};

type RunStageState = {
  label: string;
  status: 'queued' | 'running' | 'passed' | 'failed';
  expected: number;
  exitCode?: number | null;
  signal?: NodeJS.Signals | null;
  report?: string;
  totals?: StageTotals;
};

type RunState = {
  group: RunnerGroupId;
  mode: 'full' | 'selected';
  selected: number;
  expected: number;
  status: 'running' | 'passed' | 'failed';
  startedAt: number;
  finishedAt?: number;
  log: string;
  stages: RunStageState[];
};

type PlaywrightListSuite = {
  specs?: Array<{
    title: string;
    file: string;
    tags?: string[];
    tests: unknown[];
  }>;
  suites?: PlaywrightListSuite[];
};

type CreateRunReportServerOptions = {
  catalogLoader?: (profile: SuiteProfileBase) => { executions: number; scenarios: CatalogScenario[]; catalogError?: string };
};

export type RunReportRequestHandler = (request: IncomingMessage, response: ServerResponse, origin: string) => Promise<void>;

const defaultProject = resolve(__dirname, '..');
const loopback = '127.0.0.1';
const scenarioIdPattern = /^(?:A11Y|[A-Z]+)\d{3}$/u;
const maxLogSize = 18_000;

const reportCspHeader = {
  'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'"
};

const contentTypes: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webm': 'video/webm',
  '.zip': 'application/zip',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.webp': 'image/webp',
  '.md': 'text/plain; charset=utf-8'
};

function suiteProfiles(project: string): SuiteProfileBase[] {
  const cli = join(project, 'node_modules/playwright/cli.js');
  const api = join(project, 'api-contract');
  const apiCli = join(api, 'node_modules/playwright/cli.js');
  const tsx = join(api, 'node_modules/tsx/dist/cli.mjs');
  const apiProfiles: SuiteProfileBase[] = (['read', 'lifecycle'] as const).map((suite) => ({
    group: 'api',
    label: suite === 'read' ? 'API read-only' : 'API account lifecycle',
    suite,
    dir: api,
    list: [apiCli, 'test'],
    args: [tsx, 'scripts/run-suite.ts', suite],
    env: { API_SUITE: suite },
    results: join(api, 'results', suite, 'results.json'),
    index: join(api, 'results', suite, 'html/index.html'),
    route: `/api-${suite}-report/`,
    summary: suite === 'lifecycle' ? [tsx, 'scripts/api-summary.ts', suite] : undefined,
    requiredFile: apiCli,
    unavailableReason: 'Run npm ci inside api-contract/ to enable API contract runs.'
  }));

  return [
    {
      group: 'ui',
      label: 'UI regression',
      dir: project,
      list: [cli, 'test'],
      args: [cli, 'test'],
      results: join(project, 'test-results/results.json'),
      index: join(project, 'business-report/index.html'),
      route: '/project-report/'
    },
    {
      group: 'accessibility',
      label: 'Accessibility',
      dir: project,
      list: [cli, 'test', '--config', 'playwright.a11y.config.ts'],
      args: [cli, 'test', '--config', 'playwright.a11y.config.ts'],
      index: join(project, 'accessibility-results/html/index.html'),
      route: '/accessibility-report/'
    },
    ...apiProfiles
  ];
}

function readCatalog(profile: SuiteProfileBase): { executions: number; scenarios: CatalogScenario[]; catalogError?: string } {
  if (profile.requiredFile && !existsSync(profile.requiredFile)) {
    return {
      executions: 0,
      scenarios: [],
      catalogError: profile.unavailableReason ?? `${profile.label} dependencies are not installed.`
    };
  }

  const output = execFileSync(process.execPath, [...profile.list, '--list', '--reporter=json'], {
    cwd: profile.dir,
    env: { ...process.env, ...profile.env },
    encoding: 'utf8',
    maxBuffer: 12 * 1024 * 1024,
    timeout: 30_000,
    windowsHide: true
  });
  const parsed = JSON.parse(output) as { suites?: PlaywrightListSuite[] };
  const suites = parsed.suites ?? [];
  const scenarios = new Map<string, CatalogScenario>();
  let executions = 0;

  function visit(suite: PlaywrightListSuite): void {
    for (const spec of suite.specs ?? []) {
      executions += spec.tests.length;
      const tags = (spec.tags ?? []).map((tag) => tag.replace(/^@/u, ''));
      const id = tags.find((tag) => scenarioIdPattern.test(tag));
      if (!id) continue;
      const title = spec.title.replace(/^(?:@\S+\s+)+/u, '');
      const previous = scenarios.get(id);
      if (previous && (previous.title !== title || previous.file !== spec.file)) {
        throw new Error(`Duplicate scenario identifier: ${id}`);
      }
      scenarios.set(id, {
        id,
        title,
        file: spec.file,
        suite: profile.suite,
        executions: (previous?.executions ?? 0) + spec.tests.length
      });
    }
    for (const child of suite.suites ?? []) visit(child);
  }

  suites.forEach(visit);
  if (!scenarios.size || !executions) {
    throw new Error(`Playwright did not list any selectable scenarios for ${profile.label}.`);
  }
  return { executions, scenarios: [...scenarios.values()] };
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  response.end(JSON.stringify(value));
}

function sendFile(
  response: ServerResponse,
  filePath: string,
  type: string,
  headers: Record<string, string> = {},
  missingMessage = 'This report file is unavailable.'
): void {
  try {
    const contents = readFileSync(filePath);
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
    response.end(contents);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    sendJson(response, 404, { error: missingMessage });
  }
}

function updatedAt(filePath: string | undefined): number | undefined {
  return filePath ? statSync(filePath, { throwIfNoEntry: false })?.mtimeMs : undefined;
}

function serveArtifact(response: ServerResponse, directory: string, name: string): void {
  const type = contentTypes[extname(name).toLowerCase()];
  if (!type || !/^(?:data|trace)\/[\w./-]+$/u.test(name)) {
    sendJson(response, 404, { error: 'Artifact not found.' });
    return;
  }
  try {
    const root = realpathSync(directory);
    const resolved = realpathSync(resolve(root, name));
    if (!resolved.startsWith(root + sep)) {
      sendJson(response, 404, { error: 'Artifact not found.' });
      return;
    }
    sendFile(response, resolved, type);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    sendJson(response, 404, { error: 'Artifact not found.' });
  }
}

async function readRequestBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
    size += buffer.length;
    if (size > 8192) throw new Error('The selection exceeded the request limit.');
    chunks.push(buffer);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export function createRunReportHandler(project = defaultProject, options: CreateRunReportServerOptions = {}): RunReportRequestHandler {
  const loadCatalog = options.catalogLoader ?? readCatalog;
  const profiles: LoadedSuiteProfile[] = suiteProfiles(project).map((profile) => ({
    ...profile,
    ...loadCatalog(profile)
  }));
  const groups: CatalogGroup[] = (['ui', 'accessibility', 'api'] as const).map((id) => {
    const members = profiles.filter((profile) => profile.group === id);
    const unavailableReason = members.find((profile) => profile.catalogError)?.catalogError;
    return {
      id,
      executions: members.reduce((total, profile) => total + profile.executions, 0),
      scenarios: members.flatMap((profile) => profile.scenarios).sort((first, second) => first.id.localeCompare(second.id)),
      ...(unavailableReason ? { unavailableReason } : {})
    };
  });
  const catalog = { groups };
  let run: RunState | null = null;

  function launch(
    profile: LoadedSuiteProfile,
    args: string[],
    append: (chunk: string) => void
  ): Promise<{ code: number | null; signal: NodeJS.Signals | null }> {
    const env: NodeJS.ProcessEnv = { ...process.env, ...profile.env, FORCE_COLOR: '0' };
    if (profile.suite) delete env.API_RUN_ID;
    return new Promise((resolveExit) => {
      const child = spawn(process.execPath, args, {
        cwd: profile.dir,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
        env
      });
      for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding('utf8');
        stream.on('data', append);
      }
      child.on('error', () => append('The project command could not be started.\n'));
      child.on('close', (code, signal) => resolveExit({ code, signal }));
    });
  }

  async function runStage(
    profile: LoadedSuiteProfile,
    stage: RunStageState,
    mode: 'full' | 'selected',
    ids: string[],
    append: (chunk: string) => void
  ): Promise<void> {
    stage.status = 'running';
    append(`\n${profile.label}\n`);
    const args = [...profile.args];
    if (mode === 'selected') {
      args.push('--grep', `(?:^|\\s)(?:${ids.map((id) => `@${id}`).join('|')})(?=\\s|$)`);
    }

    const oldReport = updatedAt(profile.index);
    const oldResults = updatedAt(profile.results);
    const { code, signal } = await launch(profile, args, append);
    stage.exitCode = code;
    stage.signal = signal;
    const newReport = updatedAt(profile.index);
    if (newReport && newReport !== oldReport) stage.report = profile.route;
    const newResults = updatedAt(profile.results);
    if (profile.results && newResults && newResults !== oldResults) {
      try {
        const parsed = JSON.parse(readFileSync(profile.results, 'utf8')) as {
          stats?: { expected?: number; flaky?: number; unexpected?: number; skipped?: number };
        };
        if (parsed.stats) {
          stage.totals = {
            passed: parsed.stats.expected ?? 0,
            flaky: parsed.stats.flaky ?? 0,
            failed: parsed.stats.unexpected ?? 0,
            skipped: parsed.stats.skipped ?? 0
          };
        }
      } catch {
        // Process output remains available when a reporter could not write valid JSON.
      }
    }
    if (profile.summary) {
      const summaryResult = await launch(profile, profile.summary, append);
      if (summaryResult.code !== 0) append('The generated-account cleanup summary is unavailable.\n');
    }
    stage.status = code === 0 ? 'passed' : 'failed';
  }

  function startRun(group: RunnerGroupId, mode: 'full' | 'selected', ids: string[]): void {
    const selected = new Set(ids);
    const jobs = profiles
      .filter((profile) => profile.group === group)
      .flatMap((profile) => {
        const scenarios = mode === 'full' ? profile.scenarios : profile.scenarios.filter((scenario) => selected.has(scenario.id));
        if (!scenarios.length) return [];
        const expected =
          mode === 'full' ? profile.executions : scenarios.reduce((total, scenario) => total + scenario.executions, 0);
        const stage: RunStageState = { label: profile.label, status: 'queued', expected };
        return [{ profile, ids: scenarios.map((scenario) => scenario.id), stage }];
      });
    const expected = jobs.reduce((total, job) => total + job.stage.expected, 0);
    const current: RunState = {
      group,
      mode,
      selected: ids.length,
      expected,
      status: 'running',
      startedAt: Date.now(),
      log: '',
      stages: jobs.map((job) => job.stage)
    };
    run = current;
    const append = (chunk: string): void => {
      current.log = (current.log + stripVTControlCharacters(String(chunk))).slice(-maxLogSize);
    };

    async function finishRun(): Promise<void> {
      for (const job of jobs) {
        try {
          await runStage(job.profile, job.stage, mode, job.ids, append);
        } catch {
          job.stage.status = 'failed';
          append(`Could not complete ${job.stage.label}.\n`);
        }
      }
      current.status = current.stages.every((stage) => stage.status === 'passed') ? 'passed' : 'failed';
      current.finishedAt = Date.now();
    }
    void finishRun();
  }

  function isRunActive(): boolean {
    return run?.status === 'running';
  }

  return async function handleRequest(request: IncomingMessage, response: ServerResponse, origin: string): Promise<void> {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    if (request.headers.host !== new URL(origin).host) {
      sendJson(response, 403, { error: 'Open the report at its local address.' });
      return;
    }

    const requestUrl = request.url ?? '/';
    try {
      if (request.method === 'GET') {
        if (requestUrl === '/' || requestUrl === '/index.html') {
          sendFile(
            response,
            join(project, 'business-report/index.html'),
            'text/html; charset=utf-8',
            reportCspHeader,
            'Business report not generated yet. Run npm run business-report or npm test first.'
          );
          return;
        }
        if (requestUrl === '/api/catalog') {
          sendJson(response, 200, catalog);
          return;
        }
        if (requestUrl === '/api/runs/current') {
          sendJson(response, 200, { run });
          return;
        }
        if (requestUrl === '/gherkin-cases.csv' || requestUrl === '/project-report/gherkin-cases.csv') {
          sendFile(response, join(project, 'business-report/gherkin-cases.csv'), 'text/csv; charset=utf-8');
          return;
        }
        const profile = profiles.find((item) => requestUrl.startsWith(item.route));
        if (profile) {
          const name = requestUrl.slice(profile.route.length);
          if (!name || name === 'index.html') {
            sendFile(response, profile.index, 'text/html; charset=utf-8', profile.group === 'ui' ? reportCspHeader : {});
            return;
          }
          if (profile.group !== 'ui') {
            serveArtifact(response, dirname(profile.index), name);
            return;
          }
        }
        sendJson(response, 404, { error: 'Page not found.' });
        return;
      }

      if (request.method !== 'POST' || requestUrl !== '/api/runs') {
        sendJson(response, 405, { error: 'Method not allowed.' });
        return;
      }
      if (request.headers.origin !== origin || request.headers['content-type'] !== 'application/json') {
        sendJson(response, 403, { error: 'Start tests from the local report.' });
        return;
      }
      if (isRunActive()) {
        sendJson(response, 409, { error: 'A run is already in progress.' });
        return;
      }

      let selection: unknown;
      try {
        selection = await readRequestBody(request);
      } catch {
        sendJson(response, 400, { error: 'Invalid run request.' });
        return;
      }

      const payload = (selection && typeof selection === 'object' ? selection : {}) as {
        group?: unknown;
        mode?: unknown;
        ids?: unknown;
      };
      const group = (payload.group ?? 'ui') as RunnerGroupId;
      const mode = payload.mode;
      const rawIds = payload.ids ?? [];
      const chosen = groups.find((item) => item.id === group);
      const knownIds = new Set(chosen?.scenarios.map((scenario) => scenario.id));
      const validIds = Array.isArray(rawIds) && rawIds.every((id): id is string => typeof id === 'string' && knownIds.has(id));
      if (
        !chosen ||
        !chosen.scenarios.length ||
        !validIds ||
        (mode !== 'full' && mode !== 'selected') ||
        (mode === 'full' ? rawIds.length !== 0 : rawIds.length === 0)
      ) {
        sendJson(response, 400, { error: 'Choose a full suite or select scenarios from the same test category.' });
        return;
      }
      if (isRunActive()) {
        sendJson(response, 409, { error: 'A run is already in progress.' });
        return;
      }
      startRun(group, mode, [...new Set(rawIds)]);
      sendJson(response, 202, { run });
    } catch {
      sendJson(response, 500, { error: 'The local report could not complete the request.' });
    }
  };
}

export function createRunReportServer(project = defaultProject, options: CreateRunReportServerOptions = {}): Server {
  const handleRequest = createRunReportHandler(project, options);
  const server = createServer((request, response) => {
    const address = server.address() as AddressInfo | null;
    const origin = `http://${loopback}:${address?.port ?? 0}`;
    void handleRequest(request, response, origin);
  });
  return server;
}

// Opens the report in the default browser, so starting the server is the one step needed
// to get a report whose Run tests panel works. AE_REPORT_NO_OPEN=1 turns it off.
export function openInBrowser(url: string, platform: NodeJS.Platform = process.platform): void {
  if (process.env.AE_REPORT_NO_OPEN) return;
  const [command, args] =
    platform === 'win32' ? ['cmd.exe', ['/c', 'start', '""', url]] : platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  try {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', shell: false, windowsVerbatimArguments: platform === 'win32' });
    child.on('error', () => console.log(`Open ${url} in your browser.`));
    child.unref();
  } catch {
    console.log(`Open ${url} in your browser.`);
  }
}

async function isReportServer(url: string): Promise<boolean> {
  try {
    const response = await fetch(`${url}api/catalog`, { signal: AbortSignal.timeout(3_000) });
    return response.ok;
  } catch {
    return false;
  }
}

if (require.main === module) {
  const port = Number(process.env.AE_REPORT_PORT ?? 43767);
  const url = `http://${loopback}:${port}/`;
  try {
    const server = createRunReportServer();
    server.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EADDRINUSE') {
        console.error(`Local report server: ${error.message}`);
        process.exitCode = 1;
        return;
      }
      void isReportServer(url).then((running) => {
        if (running) {
          console.log(`The report server is already running at ${url} - opening it.`);
          openInBrowser(url);
          return;
        }
        console.error(
          `Port ${port} is already in use by another program. ` +
            'Stop that process, or start the report on another port with AE_REPORT_PORT (for example AE_REPORT_PORT=43768).'
        );
        process.exitCode = 1;
      });
    });
    server.listen(port, loopback, () => {
      const address = server.address() as AddressInfo;
      const listening = `http://${loopback}:${address.port}/`;
      console.log(`Business and Technical reports at ${listening}`);
      console.log('Keep this terminal open while you use Run tests; press Ctrl+C to stop.');
      openInBrowser(listening);
    });
  } catch (error) {
    console.error(`Could not start the local report: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
