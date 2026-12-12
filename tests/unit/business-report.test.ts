import assert from 'node:assert/strict';
import test from 'node:test';
import { appendHistory, flattenScenarios, summarizeTrend } from '../../scripts/business-report/core';
import { gherkinForScenario } from '../../scripts/business-report/gherkin-templates';
import { cleanTitle, extractTags, featureFromFile, isScenarioIdTag, scenarioIdForScenario, type RunSummary, type ScenarioResult } from '../../scripts/business-report/report-model';
import { enrichScenarios } from '../../scripts/business-report/scenario-enrichment';
import { calculateConfidenceScore, deriveFlakyCount, resolveRunScope, scenarioStatusGroup, summarizeRun } from '../../scripts/business-report/scoring';
import { countE2eCoverage } from '../../scripts/coverage-counts';

// These tests guard the logic that builds the business report so the dashboard
// stays accurate. They run before the report is generated (see the
// `business-report` npm script and the CI workflow).

function buildScenario(overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    title: 'Cart > shopper can add multiple products to the cart',
    feature: 'Cart',
    status: 'passed',
    durationMs: 1200,
    attempts: 1,
    tags: ['@CART001', '@cart', '@regression'],
    browser: 'chromium',
    file: 'tests/e2e/cart.spec.ts',
    ...overrides
  };
}

test('confidence score is the pass rate when every scenario passes', () => {
  assert.equal(calculateConfidenceScore(10, 10, 0, 0), 100);
});

test('confidence score subtracts 12 per failure and 4 per skip', () => {
  // pass rate 70, minus 2 failures (24) minus 1 skip (4) = 42
  assert.equal(calculateConfidenceScore(10, 7, 2, 1), 42);
});

test('confidence score applies a smaller penalty to environment-classified failures', () => {
  // pass rate 70, minus 1 review failure (12), 1 environment failure (4), and 1 skip (4) = 50
  assert.equal(calculateConfidenceScore(10, 7, 2, 1, 1), 50);
});

test('confidence score never drops below zero', () => {
  assert.equal(calculateConfidenceScore(5, 0, 5, 0), 0);
});

test('confidence score is zero when there are no scenarios', () => {
  assert.equal(calculateConfidenceScore(0, 0, 0, 0), 0);
});

test('scenario status group separates flaky passes from stable passes', () => {
  assert.equal(scenarioStatusGroup(buildScenario({ status: 'passed', attempts: 1 })), 'passed');
  assert.equal(scenarioStatusGroup(buildScenario({ status: 'passed', attempts: 3 })), 'flaky');
  assert.equal(scenarioStatusGroup(buildScenario({ status: 'failed', attempts: 1 })), 'failed');
  assert.equal(scenarioStatusGroup(buildScenario({ status: 'skipped', attempts: 1 })), 'skipped');
});

test('run summary aggregates counts and a matching confidence score', () => {
  const summary = summarizeRun({ stats: { duration: 5000 } }, [
    buildScenario({ status: 'passed' }),
    buildScenario({ status: 'passed' }),
    buildScenario({ status: 'failed' }),
    buildScenario({ status: 'skipped' })
  ]);

  assert.equal(summary.total, 4);
  assert.equal(summary.passed, 2);
  assert.equal(summary.failed, 1);
  assert.equal(summary.environmentFailed, 0);
  assert.equal(summary.skipped, 1);
  assert.equal(summary.flaky, 0);
  assert.equal(summary.durationMs, 5000);
  assert.equal(summary.confidenceScore, calculateConfidenceScore(4, 2, 1, 1));
});

test('run summary does not count retry-recovered scenarios as stable passed', () => {
  const summary = summarizeRun({ stats: { duration: 5000 } }, [
    buildScenario({ status: 'passed', attempts: 1 }),
    buildScenario({ status: 'passed', attempts: 2 })
  ]);

  assert.equal(summary.total, 2);
  assert.equal(summary.passed, 1);
  assert.equal(summary.failed, 0);
  assert.equal(summary.environmentFailed, 0);
  assert.equal(summary.skipped, 0);
  assert.equal(summary.flaky, 1);
  assert.equal(summary.confidenceScore, calculateConfidenceScore(2, 1, 0, 0));
});

test('run summary counts leave no scenario unaccounted for', () => {
  const summary = summarizeRun({ stats: { duration: 5000 } }, [
    buildScenario({ status: 'passed', attempts: 1 }),
    buildScenario({ status: 'passed', attempts: 3 }),
    buildScenario({ status: 'failed' }),
    buildScenario({ status: 'timedOut' }),
    buildScenario({ status: 'skipped' })
  ]);

  const flaky = summary.flaky;
  assert.ok(flaky !== undefined, 'summarizeRun must record a flaky count');

  // This partition is what makes a legacy flaky count recoverable; if it ever stops
  // holding, deriveFlakyCount() silently starts returning the wrong number.
  assert.equal(summary.passed + flaky + summary.failed + summary.skipped, summary.total);
  assert.equal(flaky, 1);
});

test('scenario id tags are recognised and normalised', () => {
  assert.equal(isScenarioIdTag('@CART001'), true);
  assert.equal(isScenarioIdTag('@cart'), false);
  assert.equal(isScenarioIdTag('@regression'), false);
  assert.equal(scenarioIdForScenario(buildScenario()), 'CART001');
});

test('title and tag helpers strip annotations cleanly', () => {
  assert.equal(cleanTitle('@CART001 @cart shopper adds   a product'), 'shopper adds a product');
  assert.deepEqual(extractTags('@CART001 @cart text'), ['@CART001', '@cart']);
});

test('feature is derived from the spec file path', () => {
  assert.equal(featureFromFile('tests/e2e/checkout.spec.ts'), 'Checkout');
  assert.equal(featureFromFile('tests/e2e/products.spec.ts'), 'Product Discovery');
  assert.equal(featureFromFile('tests/e2e/unknown.spec.ts'), 'General');
});

test('business area comes from the file name, not from the folders above it', () => {
  const areas = {
    auth: 'Authentication',
    cart: 'Cart',
    category: 'Category',
    checkout: 'Checkout',
    contact: 'Support',
    home: 'Home Experience',
    navigation: 'Navigation',
    products: 'Product Discovery',
    unknown: 'General'
  };

  for (const [spec, area] of Object.entries(areas)) {
    assert.equal(featureFromFile(`/home/runner/work/repo/repo/tests/e2e/${spec}.spec.ts`), area);
    assert.equal(featureFromFile(`C:\\home\\repo\\tests\\e2e\\${spec}.spec.ts`), area);
  }
});

test('known scenario ids resolve to a Gherkin Feature/Scenario block', () => {
  const gherkin = gherkinForScenario(buildScenario());
  assert.ok(gherkin?.startsWith('Feature: Cart'));
  assert.ok(gherkin?.includes('Scenario:'));
  assert.ok(gherkin?.includes('Given'));
});

test('enrichScenarios reports no missing templates for a tagged scenario', () => {
  const { scenarios, missingTemplates } = enrichScenarios([buildScenario({ browser: 'firefox' })]);

  assert.equal(missingTemplates.length, 0);
  assert.equal(scenarios[0].statusGroup, 'passed');
  assert.equal(scenarios[0].browser, 'firefox');
  assert.ok(scenarios[0].gherkin.includes('Feature: Cart'));
  assert.ok(scenarios[0].command.includes('--project firefox'));
  assert.ok(scenarios[0].command.includes('--grep'));
  assert.ok(scenarios[0].csvRow.includes('Cart'));
  assert.ok(scenarios[0].csvRow.includes('firefox'));
});

test('enrichScenarios flags a scenario whose id has no template', () => {
  const { missingTemplates } = enrichScenarios([buildScenario({ tags: ['@ZZZ999', '@cart'] })]);

  assert.equal(missingTemplates.length, 1);
  assert.ok(missingTemplates[0].includes('ZZZ999'));
});

test('flattenScenarios creates one scenario per browser project', () => {
  const scenarios = flattenScenarios({
    stats: { duration: 30 },
    suites: [
      {
        title: 'cart.spec.ts',
        file: 'tests/e2e/cart.spec.ts',
        specs: [
          {
            title: '@CART001 @cart shopper can add multiple products to the cart',
            tags: ['@CART001', '@cart'],
            file: 'tests/e2e/cart.spec.ts',
            tests: [
              { projectName: 'chromium', results: [{ status: 'passed', duration: 10 }] },
              { projectName: 'firefox', results: [{ status: 'passed', duration: 20 }] }
            ]
          }
        ]
      }
    ]
  });

  assert.equal(scenarios.length, 2);
  assert.deepEqual(scenarios.map((scenario) => scenario.browser), ['chromium', 'firefox']);
  assert.deepEqual(scenarios.map((scenario) => scenario.durationMs), [10, 20]);
});

test('flattenScenarios preserves retry-recovered attempts for flaky reporting', () => {
  const scenarios = flattenScenarios({
    stats: { duration: 30 },
    suites: [
      {
        title: 'auth.spec.ts',
        file: 'tests/e2e/auth.spec.ts',
        specs: [
          {
            title: '@AUTH003 @auth registered customer can log out and log back in',
            tags: ['@AUTH003', '@auth'],
            file: 'tests/e2e/auth.spec.ts',
            tests: [
              {
                projectName: 'webkit',
                results: [
                  { status: 'failed', duration: 10, error: { message: 'first attempt failed' } },
                  { status: 'passed', duration: 20 }
                ]
              }
            ]
          }
        ]
      }
    ]
  });

  assert.equal(scenarios.length, 1);
  assert.equal(scenarios[0].status, 'passed');
  assert.equal(scenarios[0].attempts, 2);
  assert.equal(scenarioStatusGroup(scenarios[0]), 'flaky');
  assert.equal(scenarios[0].browser, 'webkit');
});

// --- Comparable confidence trend -------------------------------------------------
// The trend must compare like with like: a focused local run of a few scenarios is
// recorded in history but must never be trended against a complete regression run.
// Every test below passes history in as an argument, so none of them depend on
// whatever happens to be in the local history.json.

function buildRun(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: 'run-1',
    generatedAt: '2026-07-01T00:00:00.000Z',
    total: 210,
    passed: 210,
    failed: 0,
    environmentFailed: 0,
    skipped: 0,
    durationMs: 1000,
    confidenceScore: 100,
    scope: 'full-regression',
    scenarios: [],
    ...overrides
  };
}

test('resolveRunScope classifies a complete run as full-regression and a focused run as partial', () => {
  const fullCount = countE2eCoverage().browserScenarioExecutions;
  assert.equal(resolveRunScope(fullCount), 'full-regression');
  assert.equal(resolveRunScope(fullCount - 1), 'partial');
});

test('summarizeTrend ignores partial runs when judging current status and healthy runs', () => {
  const trend = summarizeTrend([
    buildRun({ id: 'full', passed: 209, failed: 1 }),
    buildRun({ id: 'partial', total: 100, passed: 100, scope: 'partial' })
  ]);

  assert.equal(trend.current, 'attention');
  assert.equal(trend.healthyRuns, 0);
});

test('summarizeTrend reports zero comparable runs when history holds only partial runs', () => {
  const trend = summarizeTrend([
    buildRun({ id: 'p1', total: 1, scope: 'partial' }),
    buildRun({ id: 'p2', total: 75, scope: 'partial' })
  ]);

  assert.equal(trend.comparableRuns, 0);
});

test('appendHistory keeps scenarios only on the newest entry', () => {
  const older = buildRun({ id: 'older', scenarios: [buildScenario()] });
  const newest = buildRun({ id: 'newest', scenarios: [buildScenario()] });

  const history = appendHistory(newest, [older]);

  assert.equal(history.length, 2);
  assert.deepEqual(history[0].scenarios, []);
  assert.equal(history[1].scenarios.length, 1);
});

test('appendHistory keeps the flaky count on the rows it strips scenarios from', () => {
  // Stripping scenarios is what made flaky unrecoverable before it was persisted;
  // the count has to survive that step or persisting it buys nothing.
  const older = buildRun({ id: 'older', flaky: 2, scenarios: [buildScenario({ status: 'passed', attempts: 2 })] });
  const newest = buildRun({ id: 'newest', flaky: 0, scenarios: [buildScenario()] });

  const history = appendHistory(newest, [older]);

  assert.equal(history[0].flaky, 2);
  assert.deepEqual(history[0].scenarios, []);
  assert.equal(history[1].flaky, 0);
});

test('a history row recorded before flaky was persisted has its count derived from the others', () => {
  // 3 executions, none stably passed, none failed or skipped: all three were retry-recovered.
  const legacy = { ...buildRun({ id: 'legacy-flaky', total: 3, passed: 0, failed: 0, skipped: 0 }), flaky: undefined };

  assert.equal(deriveFlakyCount(legacy), 3);
  assert.equal(deriveFlakyCount(buildRun({ total: 210, passed: 210, failed: 0, skipped: 0 })), 0);
  assert.equal(deriveFlakyCount(buildRun({ total: 210, passed: 207, failed: 2, skipped: 0 })), 1);
});

test('deriveFlakyCount refuses rows whose counts it cannot vouch for', () => {
  // No environmentFailed means the row predates the commit that made failed an
  // independent count, so its remainder is structurally zero and proves nothing.
  const beforeThePartition = { ...buildRun({ total: 75, passed: 74, failed: 1, skipped: 0 }), environmentFailed: undefined };
  assert.equal(deriveFlakyCount(beforeThePartition), undefined);

  // Counts that overrun the total are malformed, not evidence of zero flakiness.
  assert.equal(deriveFlakyCount(buildRun({ total: 10, passed: 9, failed: 3, skipped: 0 })), undefined);
  assert.equal(deriveFlakyCount({}), undefined);
});

test('legacy history entries without a scope are classified from their recorded total', () => {
  const fullCount = countE2eCoverage().browserScenarioExecutions;
  const legacyFull = { ...buildRun({ id: 'legacy-full', total: fullCount }), scope: undefined };
  const legacyPartial = { ...buildRun({ id: 'legacy-partial', total: 1 }), scope: undefined };

  assert.equal(resolveRunScope(legacyFull.total), 'full-regression');
  assert.equal(resolveRunScope(legacyPartial.total), 'partial');
});

test('trend.current reports the latest full regression even when the newest run is partial', () => {
  const trend = summarizeTrend([
    buildRun({ id: 'older', passed: 210, flaky: 0 }),
    buildRun({ id: 'full', passed: 208, flaky: 2 }),
    buildRun({ id: 'partial', total: 75, passed: 75, scope: 'partial' })
  ]);

  assert.equal(trend.current, 'watch');
  assert.equal(trend.previous, 'healthy');
  assert.equal(trend.comparableRuns, 2);
});
