import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import { createRunReportHandler, type RunReportRequestHandler } from '../../scripts/report-server';

type MockResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
};

const ORIGIN = 'http://127.0.0.1:43767';
const HOST = '127.0.0.1:43767';

async function invoke(
  handler: RunReportRequestHandler,
  options: { method?: string; url: string; headers?: IncomingHttpHeaders; body?: string }
): Promise<MockResponse> {
  const stream = Readable.from(options.body ? [Buffer.from(options.body, 'utf8')] : []);
  const request = Object.assign(stream, {
    method: options.method ?? 'GET',
    url: options.url,
    headers: { host: HOST, ...options.headers }
  }) as unknown as IncomingMessage;

  let status = 200;
  const headers: Record<string, string> = {};
  const chunks: Buffer[] = [];
  const response = {
    setHeader(name: string, value: string | number | readonly string[]) {
      headers[name.toLowerCase()] = Array.isArray(value) ? value.join(', ') : String(value);
      return this;
    },
    writeHead(code: number, extraHeaders?: Record<string, string>) {
      status = code;
      if (extraHeaders) {
        for (const [key, value] of Object.entries(extraHeaders)) {
          headers[key.toLowerCase()] = value;
        }
      }
      return this;
    },
    end(chunk?: string | Buffer) {
      if (chunk !== undefined) {
        chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk);
      }
      return this;
    }
  } as unknown as ServerResponse;

  await handler(request, response, ORIGIN);
  return { status, headers, body: Buffer.concat(chunks).toString('utf8') };
}

async function withFixtureHandler(runTest: (handler: RunReportRequestHandler) => Promise<void>): Promise<void> {
  const projectDir = mkdtempSync(path.join(tmpdir(), 'ae-report-server-'));
  mkdirSync(path.join(projectDir, 'business-report'), { recursive: true });
  mkdirSync(path.join(projectDir, 'accessibility-results/html/data'), { recursive: true });
  writeFileSync(path.join(projectDir, 'business-report/index.html'), '<!doctype html><html><body>Report OK</body></html>', 'utf8');
  writeFileSync(path.join(projectDir, 'business-report/gherkin-cases.csv'), '"Feature"\n"Cart"\n', 'utf8');
  writeFileSync(path.join(projectDir, 'accessibility-results/html/index.html'), '<!doctype html><html><body>A11Y OK</body></html>', 'utf8');
  writeFileSync(path.join(projectDir, 'accessibility-results/html/data/note.txt'), 'artifact-ok', 'utf8');
  writeFileSync(path.join(projectDir, 'secret.txt'), 'do-not-serve', 'utf8');

  const handler = createRunReportHandler(projectDir, {
    catalogLoader: (profile) => {
      if (profile.group === 'ui') {
        return {
          executions: 3,
          scenarios: [{ id: 'CART001', title: 'add to cart', file: 'tests/e2e/cart.spec.ts', executions: 3 }]
        };
      }
      if (profile.group === 'accessibility') {
        return {
          executions: 1,
          scenarios: [{ id: 'A11Y001', title: 'home page', file: 'tests/accessibility/accessibility.spec.ts', executions: 1 }]
        };
      }
      return {
        executions: 0,
        scenarios: [],
        catalogError: 'Run npm ci inside api-contract/ to enable API contract runs.'
      };
    }
  });

  try {
    await runTest(handler);
  } finally {
    rmSync(projectDir, { recursive: true, force: true });
  }
}

test('report server serves business report, CSV, catalog, and safe artifacts with security headers', async () => {
  await withFixtureHandler(async (handler) => {
    const home = await invoke(handler, { url: '/' });
    assert.equal(home.status, 200);
    assert.equal(home.headers['x-content-type-options'], 'nosniff');
    assert.equal(home.headers['referrer-policy'], 'same-origin');
    assert.match(home.headers['content-security-policy'] ?? '', /frame-ancestors 'none'/);
    assert.match(home.body, /Report OK/);

    const csv = await invoke(handler, { url: '/project-report/gherkin-cases.csv' });
    assert.equal(csv.status, 200);
    assert.match(csv.body, /"Cart"/);

    const catalogRes = await invoke(handler, { url: '/api/catalog' });
    assert.equal(catalogRes.status, 200);
    const catalog = JSON.parse(catalogRes.body) as {
      groups: Array<{ id: string; scenarios: unknown[]; unavailableReason?: string }>;
    };
    assert.equal(catalog.groups.length, 3);
    assert.equal(catalog.groups[0].scenarios.length, 1);
    assert.match(catalog.groups[2].unavailableReason ?? '', /npm ci inside api-contract/);

    const current = await invoke(handler, { url: '/api/runs/current' });
    assert.equal(current.status, 200);
    assert.deepEqual(JSON.parse(current.body), { run: null });

    const artifact = await invoke(handler, { url: '/accessibility-report/data/note.txt' });
    assert.equal(artifact.status, 200);
    assert.equal(artifact.body, 'artifact-ok');

    const traversal = await invoke(handler, { url: '/accessibility-report/data/../../../secret.txt' });
    assert.equal(traversal.status, 404);
  });
});

test('report server enforces host, same-origin, content-type, and valid scenario selection', async () => {
  await withFixtureHandler(async (handler) => {
    const wrongHost = await invoke(handler, { url: '/', headers: { host: 'evil.example:43767' } });
    assert.equal(wrongHost.status, 403);

    const missingOrigin = await invoke(handler, {
      method: 'POST',
      url: '/api/runs',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ group: 'ui', mode: 'full', ids: [] })
    });
    assert.equal(missingOrigin.status, 403);

    const unknownId = await invoke(handler, {
      method: 'POST',
      url: '/api/runs',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ group: 'ui', mode: 'selected', ids: ['UNKNOWN999'] })
    });
    assert.equal(unknownId.status, 400);

    const emptySelected = await invoke(handler, {
      method: 'POST',
      url: '/api/runs',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ group: 'ui', mode: 'selected', ids: [] })
    });
    assert.equal(emptySelected.status, 400);

    const unavailableGroup = await invoke(handler, {
      method: 'POST',
      url: '/api/runs',
      headers: { origin: ORIGIN, 'content-type': 'application/json' },
      body: JSON.stringify({ group: 'api', mode: 'full', ids: [] })
    });
    assert.equal(unavailableGroup.status, 400);
  });
});
