import assert from 'node:assert/strict';
import test from 'node:test';
import { appendHistory, summarizeTrend } from '../../scripts/business-report/core';
import { renderBusinessReportHtml, summarizeBusinessAreas } from '../../scripts/business-report/render-html';
import type { RunSummary, ScenarioResult } from '../../scripts/business-report/report-model';
import { compareWithPreviousRun, recentFullRuns, recordExceptions } from '../../scripts/business-report/run-history';
import { enrichScenarios } from '../../scripts/business-report/scenario-enrichment';
import { summarizeRun } from '../../scripts/business-report/scoring';

function buildScenario(id: string, overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    title: `chromium > cart.spec.ts > Cart > scenario ${id}`,
    feature: 'Cart',
    status: 'passed',
    durationMs: 1000,
    attempts: 1,
    tags: [`@${id}`, '@regression'],
    browser: 'chromium',
    file: 'tests/e2e/cart.spec.ts',
    ...overrides
  };
}

function buildRun(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: 'run',
    generatedAt: '2026-12-01T00:00:00.000Z',
    total: 213,
    passed: 213,
    failed: 0,
    environmentFailed: 0,
    skipped: 0,
    flaky: 0,
    durationMs: 1000,
    confidenceScore: 100,
    scope: 'full-regression',
    scenarios: [],
    ...overrides
  };
}

function fullRun(scenarios: ScenarioResult[], generatedAt: string): RunSummary {
  return { ...summarizeRun({ stats: { duration: 1000 } }, scenarios, generatedAt), scope: 'full-regression' };
}

const failed = (id: string, error = 'AssertionError: expected visible', causeGroup: ScenarioResult['causeGroup'] = 'other') =>
  buildScenario(id, { status: 'failed', error, causeGroup });

test('recordExceptions keeps only executions that were not a first-time pass, and marks outages', () => {
  const exceptions = recordExceptions([
    buildScenario('CART001'),
    failed('CART002'),
    failed('CART003', 'Error: 503 Service Unavailable', 'environment'),
    buildScenario('CART004', { attempts: 2 }),
    buildScenario('CART005', { status: 'skipped' })
  ]);

  assert.deepEqual(exceptions, [
    { id: 'CART002', browser: 'chromium', status: 'failed' },
    { id: 'CART003', browser: 'chromium', status: 'failed', environment: true },
    { id: 'CART004', browser: 'chromium', status: 'flaky' },
    { id: 'CART005', browser: 'chromium', status: 'skipped' }
  ]);
});

test('compareWithPreviousRun sorts failures into new, failed again and fixed', () => {
  const previous = buildRun({
    id: 'previous',
    generatedAt: '2026-12-08T00:00:00.000Z',
    exceptions: [
      { id: 'CART001', browser: 'chromium', status: 'failed' },
      { id: 'CART002', browser: 'chromium', status: 'failed', environment: true },
      { id: 'CART004', browser: 'chromium', status: 'flaky' }
    ]
  });
  const current = fullRun(
    [failed('CART001'), buildScenario('CART002', { attempts: 2 }), failed('CART003'), failed('CART004'), buildScenario('CART005')],
    '2026-12-09T00:00:00.000Z'
  );

  const comparison = compareWithPreviousRun(current, [previous, current]);
  assert.equal(comparison.state, 'compared');
  if (comparison.state !== 'compared') return;
  assert.equal(comparison.previous.id, 'previous');
  assert.deepEqual(
    comparison.changes.map((change) => [change.kind, change.key, change.environment]),
    [
      ['repeated-failure', 'CART001|chromium', false],
      ['fixed', 'CART002|chromium', true],
      ['new-failure', 'CART003|chromium', false],
      ['new-failure', 'CART004|chromium', false]
    ]
  );
});

test('the same scenario on another browser is a different execution', () => {
  const previous = buildRun({ id: 'previous', generatedAt: '2026-12-08T00:00:00.000Z', exceptions: [{ id: 'CART001', browser: 'firefox', status: 'failed' }] });
  const current = fullRun([failed('CART001'), buildScenario('CART001', { browser: 'firefox' })], '2026-12-09T00:00:00.000Z');

  const comparison = compareWithPreviousRun(current, [previous, current]);
  assert.equal(comparison.state, 'compared');
  if (comparison.state !== 'compared') return;
  assert.deepEqual(comparison.changes.map((change) => `${change.kind} ${change.key}`), ['new-failure CART001|chromium', 'fixed CART001|firefox']);
});

test('compareWithPreviousRun says why it cannot compare instead of reporting no change', () => {
  const current = fullRun([failed('CART001')], '2026-12-09T00:00:00.000Z');

  const focused = compareWithPreviousRun({ ...current, scope: 'partial' }, [buildRun({ generatedAt: '2026-12-08T00:00:00.000Z' })]);
  assert.equal(focused.state, 'unavailable');

  const first = compareWithPreviousRun(current, [current]);
  assert.equal(first.state, 'unavailable');

  // A row stripped before exceptions were recorded cannot say what failed: unknown, not "nothing".
  const legacy = compareWithPreviousRun(current, [buildRun({ id: 'legacy', generatedAt: '2026-12-08T00:00:00.000Z' }), current]);
  assert.equal(legacy.state, 'unavailable');
  if (legacy.state === 'unavailable') assert.match(legacy.reason, /recorded before per-scenario results were kept/);

  // A focused run in between is skipped: the comparison is always against a full run.
  const previousFull = buildRun({ id: 'full', generatedAt: '2026-12-07T00:00:00.000Z', exceptions: [] });
  const focusedBetween = buildRun({ id: 'focused', generatedAt: '2026-12-08T00:00:00.000Z', total: 3, scope: 'partial', exceptions: [] });
  const compared = compareWithPreviousRun(current, [previousFull, focusedBetween, current]);
  assert.equal(compared.state === 'compared' && compared.previous.id, 'full');
});

test('a previous row that still holds its scenarios is compared without a recorded exceptions list', () => {
  const previous = fullRun([failed('CART001'), buildScenario('CART002')], '2026-12-08T00:00:00.000Z');
  const current = fullRun([buildScenario('CART001'), buildScenario('CART002')], '2026-12-09T00:00:00.000Z');

  const comparison = compareWithPreviousRun(current, [previous, current]);
  assert.equal(comparison.state === 'compared' && comparison.changes.map((change) => change.kind).join(), 'fixed');
});

test('appendHistory keeps exceptions on the rows it strips, and leaves already-stripped legacy rows untouched', () => {
  const legacy = buildRun({ id: 'legacy', generatedAt: '2026-12-07T00:00:00.000Z' });
  const older = fullRun([failed('CART001'), buildScenario('CART002')], '2026-12-08T00:00:00.000Z');
  const newest = fullRun([buildScenario('CART001'), buildScenario('CART002')], '2026-12-09T00:00:00.000Z');

  const history = appendHistory(newest, [legacy, older]);

  assert.equal('exceptions' in history[0], false, 'a legacy row gains no field, so re-rendering never rewrites it');
  assert.deepEqual(history[1].scenarios, []);
  assert.deepEqual(history[1].exceptions, [{ id: 'CART001', browser: 'chromium', status: 'failed' }]);
  assert.equal(history[2].scenarios.length, 2);
});

test('recentFullRuns lists the last five full regressions, newest first', () => {
  const history = Array.from({ length: 7 }, (_, index) => buildRun({ id: `r${index}`, generatedAt: `2026-12-0${index + 1}T00:00:00.000Z` }));
  history.splice(3, 0, buildRun({ id: 'focused', total: 3, scope: 'partial' }));

  assert.deepEqual(recentFullRuns(history).map((run) => run.id), ['r6', 'r5', 'r4', 'r3', 'r2']);
});

test('the Business Report shows recent runs and what changed in each area; the Technical Report lists each execution', () => {
  const previous = buildRun({
    id: 'previous',
    generatedAt: '2026-12-08T00:00:00.000Z',
    passed: 211,
    failed: 2,
    environmentFailed: 1,
    exceptions: [
      { id: 'CART001', browser: 'chromium', status: 'failed' },
      { id: 'AUTH001', browser: 'chromium', status: 'failed', environment: true }
    ]
  });
  const raw = [
    buildScenario('CART001'),
    failed('CART002'),
    buildScenario('AUTH001', { feature: 'Authentication', file: 'tests/e2e/auth.spec.ts', title: 'chromium > auth.spec.ts > Auth > scenario AUTH001' })
  ];
  const current = fullRun(raw, '2026-12-09T00:00:00.000Z');
  const history = [previous, current];
  const { scenarios } = enrichScenarios(raw);
  const html = renderBusinessReportHtml(current, history, scenarios, undefined, summarizeTrend(history));
  const business = html.slice(html.indexOf('id="business-report"'), html.indexOf('id="technical-report"'));
  const technical = html.slice(html.indexOf('id="technical-report"'));

  const areas = summarizeBusinessAreas(scenarios, compareWithPreviousRun(current, history, scenarios));
  assert.equal(areas.find((area) => area.feature === 'Cart')?.change, 'Since the previous run: 1 new failure, 1 fixed.');
  assert.equal(areas.find((area) => area.feature === 'Authentication')?.change, 'Since the previous run: 1 fixed.');

  assert.match(business, /<p class="area-change">Since the previous run: 1 new failure, 1 fixed\.<\/p>/);
  assert.match(business, /id="business-recent-runs"/);
  assert.match(business, /Since the previous full run on 8 Dec 2026: 1 new failure, 2 fixed\./);
  assert.match(business, /<li data-health="attention"><time datetime="2026-12-09T00:00:00\.000Z">9 Dec 2026<\/time><span class="run-chip">Needs attention<\/span><span class="run-note">1 failure needs review<\/span><\/li>/);
  assert.match(business, /<span class="run-note">1 failure needs review, 1 demo-site outage<\/span>/);

  assert.match(technical, /<a href="#run-history">Run history<\/a>/);
  assert.match(technical, /<h3 class="changes-title">Changes since 8 Dec 2026<\/h3>/);
  assert.match(technical, /data-change="new-failure"><h4>New failures <span>1<\/span><\/h4><ul><li><code>CART002<\/code> Chromium<span class="change-cause">Needs review<\/span>/);
  assert.match(technical, /<code>AUTH001<\/code> Chromium<span class="change-cause">Was a demo-site outage<\/span>/);
  assert.match(technical, /data-change="repeated-failure"><h4>Failed again <span>0<\/span><\/h4><p class="subtle">No execution failed in both runs\.<\/p>/);
});

test('without a comparable previous run both reports say why, and areas carry no change line', () => {
  const raw = [failed('CART001')];
  const current = fullRun(raw, '2026-12-09T00:00:00.000Z');
  const history = [buildRun({ id: 'legacy', generatedAt: '2026-12-08T00:00:00.000Z' }), current];
  const { scenarios } = enrichScenarios(raw);
  const html = renderBusinessReportHtml(current, history, scenarios, undefined, summarizeTrend(history));

  assert.doesNotMatch(html, /class="area-change"/);
  assert.equal(html.match(/recorded before per-scenario results were kept/g)?.length, 2);
});

test('two recent runs on the same day are told apart by their time', () => {
  const runs = [
    buildRun({ id: 'morning', generatedAt: '2026-09-20T09:05:00.000Z' }),
    buildRun({ id: 'evening', generatedAt: '2026-09-20T10:04:00.000Z' })
  ];
  const html = renderBusinessReportHtml(runs[1], runs, enrichScenarios([buildScenario('CART001')]).scenarios, undefined, summarizeTrend(runs));

  assert.match(html, /20 Sept 2026, 09:05 UTC/);
  assert.match(html, /20 Sept 2026, 10:04 UTC/);
});
