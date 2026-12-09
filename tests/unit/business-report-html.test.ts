import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAccessibilitySummary } from '../../scripts/accessibility-report-model';
import { summarizeTrend } from '../../scripts/business-report/core';
import { groupEvidence, renderBusinessReportHtml, summarizeBusinessAreas } from '../../scripts/business-report/render-html';
import type { RunSummary, ScenarioResult } from '../../scripts/business-report/report-model';
import { buildGherkinCsv, enrichScenarios } from '../../scripts/business-report/scenario-enrichment';
import { summarizeRun } from '../../scripts/business-report/scoring';

function buildScenario(overrides: Partial<ScenarioResult> = {}): ScenarioResult {
  return {
    title: 'chromium > cart.spec.ts > Shopping cart > shopper can add multiple products to the cart',
    feature: 'Cart',
    status: 'passed',
    durationMs: 2500,
    attempts: 1,
    tags: ['@CART001', '@cart', '@regression'],
    browser: 'chromium',
    file: 'tests/e2e/cart.spec.ts',
    ...overrides
  };
}

function buildRun(overrides: Partial<RunSummary> = {}): RunSummary {
  return {
    id: 'run-1',
    generatedAt: '2026-11-23T08:47:36.576Z',
    total: 213,
    passed: 213,
    failed: 0,
    environmentFailed: 0,
    skipped: 0,
    flaky: 0,
    durationMs: 2_650_000,
    confidenceScore: 100,
    scope: 'full-regression',
    scenarios: [],
    ...overrides
  };
}

test('renderBusinessReportHtml renders both tabs, clean signal, and valid embedded CSV/JSON', () => {
  const raw = [
    buildScenario({ browser: 'chromium' }),
    buildScenario({ browser: 'firefox' }),
    buildScenario({ browser: 'webkit' })
  ];
  const { scenarios } = enrichScenarios(raw);
  const summary: RunSummary = {
    ...summarizeRun({ stats: { duration: 185_000 } }, raw, '2026-12-01T10:00:00.000Z'),
    scope: 'full-regression'
  };
  const history = [buildRun({ generatedAt: '2026-11-20T10:00:00.000Z', confidenceScore: 88 }), summary];
  const accessibility = buildAccessibilitySummary({
    engine: 'axe-core 4.13.0 + Playwright checks',
    generatedAt: '2026-12-01T09:50:00.000Z',
    states: [
      {
        caseId: 'A11Y001',
        title: 'home page',
        tags: ['@A11Y001', '@accessibility', '@wcag21aa', '@regression'],
        state: 'home',
        status: 'passed',
        currentRuleIds: ['color-contrast'],
        newRuleIds: [],
        removedRuleIds: [],
        durationMs: 500
      }
    ]
  });

  const html = renderBusinessReportHtml(summary, history, scenarios, accessibility, summarizeTrend(history));

  assert.match(html, /id="business-tab"[^>]+aria-selected="true"/);
  assert.match(html, /id="technical-tab"[^>]+aria-selected="false"/);
  assert.match(html, /data-tone="clean"/);
  assert.match(html, /<div class="signal-label"><span aria-hidden="true"><\/span>Healthy<\/div>/);
  assert.match(html, /<dt>Product pass rate<\/dt><dd>100<small>%<\/small>/);
  assert.match(html, /<dt>Verified coverage<\/dt><dd>100<small>%<\/small>/);
  assert.match(html, /Same as the previous full run/);
  assert.doesNotMatch(html, /\/100|Run confidence|Confidence score/);
  assert.match(html, /All 1 checks passed, with 0 new findings\./);
  assert.match(html, /No exceptions in this run/);
  assert.match(html, /role="table" aria-label="Accessibility states" tabindex="0"/);

  const csvMatch = html.match(/<script type="text\/plain" id="csv-source">([^<]+)<\/script>/);
  assert.ok(csvMatch, 'embedded base64 CSV source must exist');
  const decodedCsv = Buffer.from(csvMatch[1], 'base64').toString('utf8');
  assert.equal(decodedCsv, buildGherkinCsv(scenarios));

  const jsonMatch = html.match(/<script type="application\/json" id="supplemental-gherkin">([\s\S]*?)<\/script>/);
  assert.ok(jsonMatch, 'supplemental Gherkin JSON must exist');
  const supplemental = JSON.parse(jsonMatch[1]) as Record<string, string[]>;
  assert.ok(Array.isArray(supplemental.A11Y001));
  assert.ok(Array.isArray(supplemental.API001));
  assert.ok(Array.isArray(supplemental.API104));
});

test('renderBusinessReportHtml distinguishes environment failures from failures needing triage and orders exceptions first', () => {
  const raw = [
    buildScenario({ tags: ['@CART001'], status: 'passed', attempts: 1 }),
    buildScenario({
      title: 'firefox > auth.spec.ts > Auth > login rejects wrong password',
      feature: 'Authentication',
      browser: 'firefox',
      file: 'tests/e2e/auth.spec.ts',
      tags: ['@AUTH010', '@auth', '@negative'],
      status: 'failed',
      attempts: 2,
      error: '503 Service Unavailable',
      causeGroup: 'environment'
    }),
    buildScenario({
      title: 'webkit > checkout.spec.ts > Checkout > order placement',
      feature: 'Checkout',
      browser: 'webkit',
      file: 'tests/e2e/checkout.spec.ts',
      tags: ['@CHECKOUT001', '@checkout', '@regression'],
      status: 'passed',
      attempts: 2
    })
  ];
  const { scenarios } = enrichScenarios(raw);
  const envOnlySummary: RunSummary = {
    ...summarizeRun({ stats: { duration: 5_173_500 } }, raw, '2026-11-23T08:47:36.576Z'),
    scope: 'full-regression'
  };
  const history = [buildRun({ confidenceScore: 100 }), envOnlySummary];
  const envHtml = renderBusinessReportHtml(envOnlySummary, history, scenarios, undefined, summarizeTrend(history));

  // 1 of 3 executions was an outage, so only 66.7% reached a verdict: too little to vouch for.
  assert.match(envHtml, /data-tone="danger"/);
  assert.match(envHtml, /Only 66\.7% of executions reached a verdict\./);
  assert.match(envHtml, /1 environment failure · 0 other failures/);
  assert.match(envHtml, /Results unavailable/);

  // Exceptions must be ordered Failed -> Flaky -> Passed in Scenario evidence
  const failedIndex = envHtml.indexOf('data-scenario-id="AUTH010"');
  const flakyIndex = envHtml.indexOf('data-scenario-id="CHECKOUT001"');
  const passedIndex = envHtml.indexOf('data-scenario-id="CART001"');
  assert.ok(failedIndex > 0 && flakyIndex > failedIndex && passedIndex > flakyIndex);

  // Now simulate a non-environment failure needing triage
  const reviewRaw = [
    ...raw,
    buildScenario({
      title: 'chromium > auth.spec.ts > Auth > invalid login shows a clear error',
      feature: 'Authentication',
      browser: 'chromium',
      file: 'tests/e2e/auth.spec.ts',
      tags: ['@AUTH002', '@auth', '@regression'],
      status: 'failed',
      attempts: 1,
      error: 'AssertionError: expected visible error message',
      causeGroup: 'other'
    })
  ];
  const { scenarios: reviewScenarios } = enrichScenarios(reviewRaw);
  const reviewSummary = summarizeRun({ stats: { duration: 60_000 } }, reviewRaw, '2026-12-09T08:00:00.000Z');
  const reviewHtml = renderBusinessReportHtml(reviewSummary, [reviewSummary], reviewScenarios, undefined, summarizeTrend([reviewSummary]));

  assert.match(reviewHtml, /data-tone="danger"/);
  assert.match(reviewHtml, />At risk<\/div>/);
  assert.match(reviewHtml, /Focused UI run/);
  assert.match(reviewHtml, /1 environment failure · 1 other failure/);
});

test('the trend chart stacks each full run\'s exceptions and auto-scales its axis', () => {
  const { scenarios } = enrichScenarios([buildScenario()]);
  const outageRun = buildRun({ id: 'outages', generatedAt: '2026-12-08T00:00:00.000Z', passed: 208, failed: 5, environmentFailed: 4 });
  const cleanRun = buildRun({ id: 'clean', generatedAt: '2026-12-09T00:00:00.000Z' });
  const html = renderBusinessReportHtml(cleanRun, [outageRun, cleanRun], scenarios, undefined, summarizeTrend([outageRun, cleanRun]));

  assert.match(html, /style="top:13\.0px">6<\/span><span class="chart-label" aria-hidden="true" style="top:58\.5px">3<\/span>/);
  assert.match(html, /2026-12-08: Needs attention, 5 exceptions; 2026-12-09: Healthy, 0 exceptions/);
  assert.match(html, /<title>2026-12-08 · Needs attention · 1 needs review, 4 demo-site outage<\/title><rect class="exception-review"/);
  assert.match(html, /<g data-health="healthy"><title>2026-12-09 · Healthy · no exceptions<\/title><rect class="exception-clean"/);
  assert.match(html, /Healthy runs <strong>1 of 2<\/strong>/);
});

test('the run status follows the rules: review failures need attention, outages alone are a watch item', () => {
  const passing = Array.from({ length: 19 }, (_, index) => buildScenario({ tags: [`@CART${String(index + 1).padStart(3, '0')}`] }));
  const render = (extra: ScenarioResult) => {
    const raw = [...passing, extra];
    const { scenarios } = enrichScenarios(raw);
    const summary: RunSummary = { ...summarizeRun({ stats: { duration: 1000 } }, raw, '2026-12-09T08:00:00.000Z'), scope: 'full-regression' };
    return renderBusinessReportHtml(summary, [summary], scenarios, undefined, summarizeTrend([summary]));
  };

  const review = render(buildScenario({ feature: 'Authentication', file: 'tests/e2e/auth.spec.ts', tags: ['@AUTH002'], status: 'failed', error: 'AssertionError', causeGroup: 'other' }));
  assert.match(review, /data-tone="danger"/);
  assert.match(review, />Needs attention<\/div>/);
  assert.match(review, /1 execution failed in Authentication and needs triage\./);
  assert.match(review, /<dt>Product pass rate<\/dt><dd>95<small>%<\/small><span>19 of 20 verdicts/);

  const smoke = render(buildScenario({ tags: ['@CART020', '@smoke'], status: 'failed', error: 'AssertionError', causeGroup: 'other' }));
  assert.match(smoke, />At risk<\/div>/);
  assert.match(smoke, /1 of them is a core smoke journey\./);

  const outage = render(buildScenario({ tags: ['@CART020'], status: 'failed', error: '503 Service Unavailable', causeGroup: 'environment' }));
  assert.match(outage, /data-tone="caution"/);
  assert.match(outage, />Watch<\/div>/);
  assert.match(outage, /lower verified coverage, not the product pass rate/);
  assert.match(outage, /<dt>Product pass rate<\/dt><dd>100<small>%<\/small><span>19 of 19 verdicts/);
  assert.match(outage, /<dt>Verified coverage<\/dt><dd>95<small>%<\/small><span>19 of 20 reached a verdict/);
});

test('summarizeBusinessAreas gives each area one plain status, worst first', () => {
  const { scenarios } = enrichScenarios([
    buildScenario({ feature: 'Cart', status: 'passed' }),
    buildScenario({ feature: 'Cart', browser: 'firefox', status: 'passed' }),
    buildScenario({ feature: 'Checkout', status: 'failed', error: '503 Service Unavailable', causeGroup: 'environment' }),
    buildScenario({ feature: 'Checkout', browser: 'firefox', status: 'passed', attempts: 2 }),
    buildScenario({ feature: 'Authentication', status: 'failed', error: 'AssertionError', causeGroup: 'other' }),
    buildScenario({ feature: 'Authentication', browser: 'webkit', status: 'failed', error: '503 Service Unavailable', causeGroup: 'environment' }),
    buildScenario({ feature: 'Home Experience', status: 'skipped' }),
    buildScenario({ feature: 'Navigation', status: 'passed', attempts: 2 })
  ]);

  assert.deepEqual(summarizeBusinessAreas(scenarios), [
    { feature: 'Authentication', status: 'attention', detail: '2 browser checks: 1 failed and needs review, 1 interrupted by demo-site outages.' },
    { feature: 'Checkout', status: 'outage', detail: '2 browser checks: 1 interrupted by demo-site outages, 1 passed only on retry.' },
    { feature: 'Home Experience', status: 'unverified', detail: '1 browser check: 1 skipped.' },
    { feature: 'Navigation', status: 'retried', detail: '1 browser check: 1 passed only on retry.' },
    { feature: 'Cart', status: 'healthy', detail: 'All 2 browser checks passed on the first attempt.' }
  ]);
});

test('business trend interpretation is plain language and the scoring method moves to the Technical Report', () => {
  const raw = [
    buildScenario({ status: 'passed' }),
    buildScenario({ feature: 'Checkout', browser: 'firefox', status: 'failed', error: '503 Service Unavailable', causeGroup: 'environment' })
  ];
  const { scenarios } = enrichScenarios(raw);
  const summary: RunSummary = { ...summarizeRun({ stats: { duration: 60_000 } }, raw, '2026-12-09T08:00:00.000Z'), scope: 'full-regression' };
  const history = [buildRun({ confidenceScore: 100 }), summary];
  const html = renderBusinessReportHtml(summary, history, scenarios, undefined, summarizeTrend(history));

  const business = html.slice(html.indexOf('id="business-report"'), html.indexOf('id="technical-report"'));
  const technical = html.slice(html.indexOf('id="technical-report"'));

  assert.match(business, /<strong>What moved it:<\/strong> 1 failed check, all caused by demo-site outages\./);
  assert.match(business, /<strong>Streak:<\/strong> 0 complete runs in a row without a failed check/);
  assert.match(business, /id="business-areas"[\s\S]*1 of 2 areas affected/);
  assert.match(business, /data-area-status="outage"><div class="area-head"><strong>Checkout<\/strong><span class="area-status">Hit by demo-site outage/);
  assert.doesNotMatch(business, /<strong>(Basis|Interpretation|Formula):<\/strong>/);

  assert.match(technical, /id="scoring-method"/);
  assert.match(technical, /How the run status is decided/);
  assert.match(technical, /<strong>Status:<\/strong> the first rule that matches wins\. <em>At risk<\/em>: a <code>@smoke<\/code> scenario failed for a reason other than the demo site, or under 90% of executions reached a verdict\./);
  assert.match(technical, /<strong>Ratios:<\/strong>[^<]*<em>verdict<\/em>/);
  assert.doesNotMatch(technical, /<strong>Formula:<\/strong>|points per failure/);
  assert.match(technical, /<strong>Basis:<\/strong> trend compares 2 full-regression runs only/);
});

test('groupEvidence collapses a scenario only when it passed first time in every browser', () => {
  const browsers = ['chromium', 'firefox', 'webkit'];
  const raw = [
    ...browsers.map((browser) => buildScenario({ browser, tags: ['@CART002', '@cart'], title: `${browser} > cart.spec.ts > Cart > remove a product` })),
    ...browsers.map((browser) => buildScenario({ browser, tags: ['@CART001', '@cart'], title: `${browser} > cart.spec.ts > Cart > add products` })),
    ...browsers.map((browser) =>
      buildScenario({
        browser,
        feature: 'Authentication',
        tags: ['@AUTH004', '@auth'],
        title: `${browser} > auth.spec.ts > Auth > signup blocks a duplicate email`,
        ...(browser === 'webkit' ? { status: 'failed', error: '503 Service Unavailable', causeGroup: 'environment' as const } : {})
      })
    ),
    buildScenario({ browser: 'chromium', tags: ['@HOME001', '@home'], feature: 'Home Experience', status: 'passed', attempts: 2 }),
    buildScenario({ browser: 'firefox', tags: ['@HOME001', '@home'], feature: 'Home Experience' })
  ];
  const { scenarios } = enrichScenarios(raw);
  const groups = groupEvidence(scenarios);
  const shape = groups.map((group) => `${group[0].tags[0]}:${group[0].statusGroup}:${group.map((item) => item.browser).join('+')}`);

  assert.deepEqual(shape, [
    '@AUTH004:failed:webkit',
    '@HOME001:flaky:chromium',
    '@AUTH004:passed:chromium',
    '@AUTH004:passed:firefox',
    '@CART001:passed:chromium+firefox+webkit',
    '@CART002:passed:chromium+firefox+webkit',
    '@HOME001:passed:firefox'
  ]);
  assert.equal(groups.flat().length, scenarios.length, 'every execution stays represented exactly once');

  const summary: RunSummary = { ...summarizeRun({ stats: { duration: 60_000 } }, raw, '2026-12-09T08:00:00.000Z'), scope: 'full-regression' };
  const html = renderBusinessReportHtml(summary, [summary], scenarios, undefined, summarizeTrend([summary]));
  assert.match(html, /data-browser="chromium firefox webkit" data-executions="3"[^>]*data-scenario-id="CART001"/);
  assert.match(html, /CART001 · Cart · Chromium, Firefox, WebKit<\/div>/);
  assert.match(html, /Chromium 2\.5 s · Firefox 2\.5 s · WebKit 2\.5 s/);
  assert.match(html, /<option value="Flaky">Passed on retry<\/option>/);
});
