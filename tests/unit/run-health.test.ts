import assert from 'node:assert/strict';
import test from 'node:test';
import type { RunSummary, ScenarioResult } from '../../scripts/business-report/report-model';
import { assessRunHealth, countSmokeReviewFailures, formatRate } from '../../scripts/business-report/run-health';

function buildRun(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: 'run-1',
    generatedAt: '2026-12-09T08:00:00.000Z',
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

function buildScenario(overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    title: 'chromium > cart.spec.ts > Cart > shopper adds a product',
    feature: 'Cart',
    status: 'failed',
    durationMs: 1000,
    attempts: 1,
    tags: ['@CART001', '@smoke'],
    browser: 'chromium',
    causeGroup: 'other',
    ...overrides
  };
}

test('a run with no exceptions is Healthy at 100% on every ratio', () => {
  const health = assessRunHealth(buildRun());

  assert.equal(health.status, 'healthy');
  assert.equal(health.label, 'Healthy');
  assert.equal(health.productPassRate, 1);
  assert.equal(health.verifiedCoverage, 1);
  assert.equal(health.flakeRate, 0);
});

test('demo-site outages lower verified coverage, never the product pass rate', () => {
  // The 2026-12-09 local run: 5 outages and 1 failure needing review.
  const health = assessRunHealth(buildRun({ passed: 207, failed: 6, environmentFailed: 5 }));

  assert.equal(health.status, 'attention');
  assert.equal(health.conclusive, 208);
  assert.equal(formatRate(health.productPassRate), '99.5%');
  assert.equal(formatRate(health.verifiedCoverage), '97.7%');
});

test('outages, skips or retry-recovered passes alone put a run on Watch', () => {
  assert.equal(assessRunHealth(buildRun({ passed: 212, failed: 1, environmentFailed: 1 })).status, 'watch');
  assert.equal(assessRunHealth(buildRun({ passed: 212, skipped: 1 })).status, 'watch');

  // The 2026-11-23 run: 12 retry-recovered, 2 outages, nothing needing review.
  const health = assessRunHealth(buildRun({ passed: 199, failed: 2, environmentFailed: 2, flaky: 12 }));
  assert.equal(health.status, 'watch');
  assert.equal(health.productPassRate, 1);
  assert.equal(formatRate(health.flakeRate), '5.7%');
});

test('a failed smoke scenario or coverage under 90% makes the run At risk', () => {
  assert.equal(assessRunHealth(buildRun({ passed: 212, failed: 1, smokeReviewFailed: 1 })).status, 'at-risk');
  assert.equal(assessRunHealth(buildRun({ passed: 190, failed: 23, environmentFailed: 23 })).status, 'at-risk');
});

test('a smoke failure is counted from scenarios when the row did not record it', () => {
  const scenarios = [
    buildScenario(),
    buildScenario({ causeGroup: 'environment' }),
    buildScenario({ tags: ['@CART002', '@regression'] }),
    buildScenario({ status: 'passed' })
  ];

  assert.equal(countSmokeReviewFailures(scenarios), 1);
  assert.equal(assessRunHealth(buildRun({ total: 4, passed: 1, failed: 3, environmentFailed: 1, scenarios })).smokeReviewFailed, 1);
});

test('an old row without a smoke count reads unknown, not zero', () => {
  const health = assessRunHealth(buildRun({ passed: 212, failed: 1 }));

  assert.equal(health.smokeReviewFailed, undefined);
  assert.equal(health.status, 'attention');
});

test('ratios read N/A when nothing reached a verdict, never 0% or 100%', () => {
  const allOutages = assessRunHealth(buildRun({ total: 3, passed: 0, failed: 3, environmentFailed: 3 }));

  assert.equal(allOutages.productPassRate, undefined);
  assert.equal(allOutages.flakeRate, undefined);
  assert.equal(formatRate(allOutages.productPassRate), 'N/A');
  assert.equal(allOutages.verifiedCoverage, 0);
  assert.equal(allOutages.status, 'at-risk');

  assert.equal(assessRunHealth(buildRun({ total: 0, passed: 0 })).status, 'no-data');
});

test('a flake rate is not invented for a row that never recorded flaky', () => {
  assert.equal(assessRunHealth({ ...buildRun(), flaky: undefined }).flakeRate, undefined);
});

test('formatRate never rounds a near-perfect rate up to 100%', () => {
  assert.equal(formatRate(2129 / 2130), '99.9%');
  assert.equal(formatRate(1 / 5000), '0.1%');
  assert.equal(formatRate(1), '100%');
});
