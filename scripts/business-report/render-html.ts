import type { AccessibilitySummary } from '../accessibility-report-model';
import { accessibilityExecutiveSummary, renderAccessibilityPanel } from './accessibility';
import { REPORT_SCRIPT, RUNNER_SCRIPT } from './client-script';
import { commandPath, shellQuote } from './commands';
import { isScenarioIdTag, scenarioIdForScenario, type RunSummary } from './report-model';
import { buildGherkinCsv, type EnrichedScenario } from './scenario-enrichment';
import { ENVIRONMENT_SCENARIO_PENALTY, FAILED_SCENARIO_PENALTY, SKIPPED_SCENARIO_PENALTY } from './scoring';
import { REPORT_STYLES } from './styles';
import { SUPPLEMENTAL_GHERKIN } from './supplemental-gherkin';

export type TrendSummary = {
  current: number;
  best: number;
  previous?: number;
  runs: number;
  cleanStreak: number;
  comparableRuns: number;
};

type ModuleSummary = {
  feature: string;
  files: string[];
  total: number;
  passed: number;
  flaky: number;
  failed: number;
  skipped: number;
  durationMs: number;
  passRateText: string;
};

type BrowserSummary = {
  browser: string;
  passed: number;
  flaky: number;
  failed: number;
  skipped: number;
};

type SignalTone = 'clean' | 'caution' | 'warning' | 'danger' | 'neutral';

type BusinessSignal = {
  tone: SignalTone;
  label: string;
  headline: string;
  detail: string;
};

const RELIABILITY_INTERPRETATION =
  'The target application is an externally owned public demo site, so run stability varies with its availability and load. ' +
  'Failures are classified from artifacts and timestamps before being treated as framework regressions; ' +
  'a retry-recovered run is reported as flaky, not fully clean.';

const STATUS_SORT_ORDER: Record<EnrichedScenario['statusGroup'], number> = {
  failed: 0,
  flaky: 1,
  skipped: 2,
  passed: 3
};

const shortDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
});

const axisDateFormatter = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC'
});

export function renderBusinessReportHtml(
  summary: RunSummary,
  history: RunSummary[],
  scenarios: EnrichedScenario[],
  accessibility: AccessibilitySummary | undefined,
  trend: TrendSummary
): string {
  const passed = summary.passed;
  const failed = summary.failed;
  const environmentFailed = summary.environmentFailed;
  const reviewFailed = Math.max(0, failed - environmentFailed);
  const skipped = summary.skipped;
  // Prefer the count the run recorded. `enrichScenarios` maps 1:1, so recomputing agrees
  // for any freshly summarized run; the fallback covers a summary built before the field.
  const flaky = summary.flaky ?? scenarios.filter((scenario) => scenario.statusGroup === 'flaky').length;
  const executed = passed + flaky + failed + skipped;
  const effectivePassed = passed + flaky;
  const modules = summarizeModules(scenarios);
  const browsers = summarizeBrowsers(scenarios);
  const browserKeys = browsers.map((item) => item.browser);
  const uniqueScenarioCount = countUniqueScenarios(scenarios);
  const shortDate = formatShortDate(summary.generatedAt);
  const scopeTitle = summary.scope === 'full-regression' ? 'Full UI regression' : 'Focused UI run';
  const scopeMeta = `<strong>${uniqueScenarioCount} ${plural(uniqueScenarioCount, 'scenario')}</strong><span aria-hidden="true">·</span>${browsers.length} ${plural(browsers.length, 'browser')}`;
  const signal = buildBusinessSignal(summary, scenarios, flaky, reviewFailed, environmentFailed);
  const confidenceDelta = describeConfidenceMetricNote(summary, trend);
  const passRateMetric = formatPassRateMetric(effectivePassed, executed);
  const durationMetric = formatDurationMetricHtml(summary.durationMs);
  const sortedScenarios = [...scenarios].sort((first, second) => STATUS_SORT_ORDER[first.statusGroup] - STATUS_SORT_ORDER[second.statusGroup]);
  const evidenceGroups = groupEvidence(sortedScenarios);
  const summaryText = buildSummaryText(summary, flaky, accessibility);
  const businessSummaryText = buildBusinessSummaryText({
    summary,
    flaky,
    effectivePassed,
    executed,
    uniqueScenarioCount,
    browserCount: browsers.length,
    shortDate,
    scopeTitle,
    signal,
    confidenceDelta,
    accessibility
  });
  const csvBase64 = Buffer.from(buildGherkinCsv(scenarios), 'utf8').toString('base64');
  const supplementalJson = JSON.stringify(SUPPLEMENTAL_GHERKIN, null, 2).replaceAll('<', '\\u003c');
  const reviewCountLabel = buildReviewCountLabel(failed, flaky, skipped);
  const a11yBaselineLine = buildAccessibilityBaselineLine(accessibility);
  const sharedSignalHtml = renderBusinessSignal(signal);
  const sharedMetricsHtml = renderBusinessMetrics({
    passRateMetric,
    effectivePassed,
    executed,
    passed,
    durationMetric,
    confidenceScore: summary.confidenceScore,
    confidenceDelta
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light">
  <title>Automation Exercise · Business Report</title>
  <style id="report-style">${REPORT_STYLES}</style>
</head>
<body>
  <a class="skip-link" href="#business-report">Skip to report</a>
  <header class="site-header">
    <div class="masthead wrap">
      <a class="identity" href="#business-report"><span class="brand" aria-hidden="true"><i></i><i></i><i></i></span><strong>Automation Exercise Test Report</strong></a>
      <div class="header-actions" data-report-actions="business">
        <button type="button" data-copy-target="copy-business-summary">Copy summary</button>
        <button type="button" class="primary" data-print="business"><span class="download-icon" aria-hidden="true"></span> Save Business PDF</button>
      </div>
      <div class="header-actions" data-report-actions="technical" hidden>
        <button type="button" data-copy-target="copy-summary">Copy run summary</button>
        <a class="button" data-csv download="gherkin-cases.csv" href="gherkin-cases.csv">Download CSV</a>
        <button type="button" class="primary" data-print="technical"><span class="download-icon" aria-hidden="true"></span> Save Technical PDF</button>
      </div>
    </div>
    <div class="report-tabs"><div class="wrap" role="tablist" aria-label="Test reports">
      <button type="button" id="business-tab" role="tab" aria-selected="true" aria-controls="business-report" data-report-tab="business"><span class="tab-mark" aria-hidden="true"></span>Business Report</button>
      <button type="button" id="technical-tab" role="tab" aria-selected="false" aria-controls="technical-report" tabindex="-1" data-report-tab="technical"><span class="tab-mark" aria-hidden="true"></span>Technical Report</button>
    </div></div>
  </header>

  <main class="wrap">
    <div class="report-view" id="business-report" role="tabpanel" aria-labelledby="business-tab" tabindex="0">
      <section class="business-content" aria-labelledby="business-title">
        <div class="business-heading">
          <div><h1 id="business-title">Business Report</h1><p class="context">${escapeHtml(scopeTitle)} <span aria-hidden="true">·</span> <time datetime="${escapeHtml(summary.generatedAt)}">${escapeHtml(shortDate)}</time></p></div>
          <p class="business-scope">${scopeMeta}</p>
        </div>
        ${sharedSignalHtml}
        ${sharedMetricsHtml}
      <section class="section business-section" id="business-trend" aria-labelledby="business-trend-title">
      <div class="section-heading"><div><h2 id="business-trend-title">Trend &amp; outcomes</h2><p>How this run compares with earlier full regressions.</p></div></div>
      <div class="overview-grid grid">
        <section class="panel trend-panel" aria-labelledby="trend-title">
          <header class="panel-heading"><div><h3 id="trend-title">Confidence trend</h3><p>Full-regression runs in recorded order</p></div><span class="legend-key"><i></i>Confidence score</span></header>
          <div id="trend-chart">${renderConfidenceChart(history)}</div>
          <div class="trend-facts" id="trend-facts"><span>Recorded runs <strong>${trend.comparableRuns}</strong></span><span>Best score <strong>${trend.best}/100</strong></span><span>Zero-failure streak <strong>${trend.cleanStreak}</strong></span></div>
          <details class="methodology"><summary>Trend interpretation<span class="disclosure-hint" aria-hidden="true"></span></summary><div id="trend-interpretation">${renderTrendSummary(trend, summary, flaky)}</div></details>
        </section>
        <section class="panel outcome-panel" aria-labelledby="outcomes-title">
          <header class="panel-heading"><div><h3 id="outcomes-title">Execution outcomes</h3><p>${executed} ${plural(executed, 'browser execution')}</p></div></header>
          ${renderOutcomeTrack({ passed, flaky, failed, skipped })}
          <ul class="outcome-list">
            <li><div class="outcome-action"><span class="swatch mark-passed"></span><span>Passed first time</span><strong>${passed}</strong></div></li>
            <li><div class="outcome-action"><span class="swatch mark-flaky"></span><span>Passed on retry</span>${renderReviewCountControl(flaky, 'Flaky', 'retry-recovered')}</div></li>
            <li><div class="outcome-action"><span class="swatch mark-failed"></span><span>Failed</span>${renderReviewCountControl(failed, 'Failed', 'failed')}</div></li>
            <li><div class="outcome-action"><span class="swatch mark-skipped"></span><span>Skipped</span>${renderReviewCountControl(skipped, 'Skipped', 'skipped')}</div></li>
          </ul>
          <p class="outcome-note">${environmentFailed} ${plural(environmentFailed, 'environment failure')} · ${reviewFailed} ${plural(reviewFailed, 'other failure')}</p>
        </section>
      </div>
      </section>
        <section class="print-only print-trend" aria-labelledby="print-trend-heading">
          <h2 id="print-trend-heading">Trend interpretation</h2>
          <div id="print-trend-body"></div>
        </section>
        ${renderBusinessAreas(scenarios)}
        <section class="section business-section" id="business-review" aria-labelledby="business-followup-title">
          <div class="section-heading"><div><h2 id="business-followup-title" tabindex="-1">What to review</h2><p>Failed, skipped and retry-recovered checks from this run.</p></div><span class="section-count" id="business-review-count" aria-live="polite">${escapeHtml(reviewCountLabel)}</span></div>
          <div class="panel business-followup">
          <div class="filters review-filters" id="business-review-filters" role="group" aria-label="Filter business review cases">
            <div class="review-filter-field search-field"><label for="business-review-search">Search cases</label><input id="business-review-search" type="search" placeholder="Scenario name or ID"></div>
            <div class="review-filter-field"><label for="business-review-status">Status</label><select id="business-review-status"><option value="">All statuses</option></select></div>
            <button type="button" id="business-review-reset" hidden>Show all</button>
          </div>
          <p class="review-empty" id="business-review-empty" hidden>No failed, skipped, or retry-recovered scenarios require follow-up in this run.</p>
          <ul class="review-cases" id="business-review-cases"></ul>
          <p class="review-baseline">${a11yBaselineLine}</p>
          </div>
        </section>
        <div class="business-bottom"><a href="#technical-report">View Technical Report for more <span aria-hidden="true">→</span></a></div>
      </section>
    </div>

    <div class="report-view" id="technical-report" role="tabpanel" aria-labelledby="technical-tab" tabindex="0" hidden>
    <nav class="report-nav" aria-label="Technical report sections">
      <a href="#overview" aria-current="location">Run overview</a><a href="#coverage">Coverage &amp; performance</a><a href="#evidence">Scenario evidence</a><a href="#run-tests">Run tests</a>
    </nav>
    <section class="section" id="overview" aria-labelledby="overview-title">
      <div class="business-heading">
          <div><h1 id="overview-title">Technical Report</h1><p class="context">${escapeHtml(scopeTitle)} <span aria-hidden="true">·</span> <time datetime="${escapeHtml(summary.generatedAt)}">${escapeHtml(shortDate)}</time></p></div>
          <p class="business-scope">${scopeMeta}</p>
        </div>
        ${sharedSignalHtml}
        ${sharedMetricsHtml}
        ${renderScoringMethod(trend, summary, flaky)}
      </section>

    <section class="section" id="coverage" aria-labelledby="coverage-title">
      <div class="section-heading"><div><h2 id="coverage-title">Coverage &amp; performance</h2><p>How each business area and browser performed.</p></div></div>
      <div class="coverage-grid grid">
        <section class="panel" aria-labelledby="modules-title">
          <header class="panel-heading"><div><h3 id="modules-title">Business areas</h3><p>Executions across all browsers</p></div></header>
          <div class="table-wrap" id="module-table">${renderModuleTable(modules)}</div>
        </section>
        <div class="side-stack">
          <section class="panel" aria-labelledby="browsers-title">
            <header class="panel-heading"><div><h3 id="browsers-title">Browser results</h3></div></header>
            <div class="table-wrap" id="browser-table">${renderBrowserTable(browsers)}</div>
          </section>
          <details class="panel slow-panel">
            <summary><span><strong>Slowest tests</strong><small>Top 10 by execution time</small></span><span class="disclosure-hint" aria-hidden="true"></span></summary>
            <div id="slow-tests">${renderDurationRows(scenarios) || '<div class="subtle">No duration data yet.</div>'}</div>
          </details>
        </div>
      </div>
    <section class="section" id="accessibility" aria-labelledby="accessibility-title">
      <div class="section-heading"><div><h2 id="accessibility-title">Accessibility</h2><p>WCAG 2.1 A/AA baseline</p></div></div>
      <div id="accessibility-data">${renderAccessibilityPanel(accessibility)}</div>
    </section>

    </section>

    <section class="section" id="evidence" aria-labelledby="evidence-title">
      <div class="section-heading evidence-heading">
        <div><h2 id="evidence-title" tabindex="-1">Scenario evidence</h2><p>Execution results, Gherkin and failure details.</p></div>
        <div class="actions"><button type="button" data-print="evidence"><span class="download-icon" aria-hidden="true"></span> Save evidence PDF</button></div>
      </div>
      <div class="panel evidence-panel">
        <p class="print-only print-evidence-scope"></p>
        <div class="filters" id="report-filters" aria-label="Filter executions"><div id="evidence-run-field" hidden><label for="evidence-run">Evidence run</label><select id="evidence-run"><option value="snapshot">${escapeHtml(shortDate)} · Report run</option></select></div><label class="search-field">Search<input id="search" type="search" placeholder="Scenario, tag or Gherkin step">
      </label><label>Status<select id="status-filter"><option value="">All statuses</option><option value="Passed">Passed</option><option value="Flaky">Passed on retry</option><option value="Failed">Failed</option><option value="Skipped">Skipped</option></select>
      </label><label>Business area<select id="module-filter"><option value="">All areas</option>${modules.map((module) => `<option>${escapeHtml(module.feature)}</option>`).join('\n')}</select>
      </label><label>Browser<select id="browser-filter"><option value="">All browsers</option>${browserKeys.map((browser) => `<option value="${escapeHtml(browser)}">${escapeHtml(browserLabel(browser))}</option>`).join('\n')}</select>
      </label><button type="button" id="reset-results">Reset</button>
    </div>
        <div class="result-line"><p id="result-count" aria-live="polite"></p><ul class="evidence-outcomes" id="evidence-outcomes" aria-label="Selected run outcomes"></ul></div>
        <div id="case-table">${renderScenarioCards(evidenceGroups)}</div>
        <div class="case-controls" id="case-controls" hidden><button type="button" id="load-more">Show more results</button></div>
      </div>
    </section>

    <section class="section" id="run-tests" aria-labelledby="run-tests-title">
      <div class="section-heading runner-heading"><div><h2 id="run-tests-title">Run tests</h2><p>Choose a test category to run selected cases or its full suite.</p></div><span class="runner-ui runner-state" id="runner-state">Checking local runner</span></div>
      <div class="panel runner">
      <div class="runner-ui runner-help" id="runner-help" role="note" hidden>
        <p class="runner-help-title"><strong>Tests can only be started from the local report server.</strong> This copy of the report was opened as a file or from GitHub Pages, so it cannot start Playwright on its own.</p>
        <ol>
          <li>In a terminal in the project folder, run <code>npm run report:server</code>. <button type="button" data-copy-target="copy-report-server-command">Copy command</button></li>
          <li>The report opens in your browser with Run tests enabled. If it is already running, use <a href="http://127.0.0.1:43767/#run-tests">Open local runner</a>.</li>
        </ol>
        <p class="subtle">Tip: start the report with <code>npm run report:server</code> instead of opening the HTML file, and the runner is always ready. Keep that terminal open while you use it.</p>
        <pre id="copy-report-server-command" hidden>npm run report:server</pre>
      </div>
      <div class="runner-ui runner-groups" role="tablist" aria-label="Test categories" id="runner-groups" hidden>
        <button type="button" id="runner-tab-ui" role="tab" aria-selected="true" aria-controls="runner-workspace" data-runner-group="ui">UI tests <small></small></button>
        <button type="button" id="runner-tab-accessibility" role="tab" aria-selected="false" tabindex="-1" aria-controls="runner-workspace" data-runner-group="accessibility">Accessibility <small></small></button>
        <button type="button" id="runner-tab-api" role="tab" aria-selected="false" tabindex="-1" aria-controls="runner-workspace" data-runner-group="api">API contract <small></small></button>
      </div>
      <div class="runner-ui runner-workspace" id="runner-workspace" role="tabpanel" aria-labelledby="runner-tab-ui" hidden>
        <div class="runner-picker">
          <label for="runner-search"><strong>Select scenarios</strong></label>
          <input type="search" id="runner-search" placeholder="Search by scenario name or ID">
          <div class="runner-picker-actions"><button type="button" class="text-button" id="runner-select-visible">Select visible</button><button type="button" class="text-button" id="runner-clear">Clear selection</button></div>
          <div class="runner-scenarios" id="runner-scenarios" role="group" aria-label="Runnable UI scenarios"></div>
          <p class="subtle" id="runner-no-matches" hidden>No scenarios match your search.</p>
          <div class="runner-list-footer"><span id="runner-case-count"></span><button type="button" id="runner-more" hidden>Show more cases</button></div>
        </div>
        <div class="runner-actions">
          <section class="run-option" aria-labelledby="runner-selected-title">
            <div><h3 id="runner-selected-title">Selected scenarios</h3><p id="runner-selected">0 scenarios selected</p></div>
            <div class="actions"><button type="button" class="run-primary" id="runner-run-selected" disabled>Run selected</button><button type="button" class="gherkin-button" id="runner-copy-selected" data-copy-dynamic disabled>Copy selected Gherkin</button></div>
          </section>
          <section class="run-option" aria-labelledby="runner-full-title">
            <div><h3 id="runner-full-title">Full suite</h3><p id="runner-scope"></p></div>
            <div class="actions"><button type="button" class="run-primary" id="runner-run-full" disabled>Run full suite</button><button type="button" class="gherkin-button" id="runner-copy-full" data-copy-dynamic>Copy full Gherkin</button></div>
          </section>
          <p class="run-note" id="runner-note"></p>
        </div>
      </div>
      <p class="runner-ui runner-feedback" id="runner-feedback" role="status" hidden></p>
      <details class="runner-ui runner-output" id="runner-output" hidden><summary>Run output<span class="disclosure-hint" aria-hidden="true"></span></summary><pre id="runner-log" role="region" aria-label="Playwright output" tabindex="0"></pre><div class="runner-report-links" id="runner-reports"></div></details>
      <details class="manual-run" id="commands"><summary>Copy a PowerShell command<span class="disclosure-hint" aria-hidden="true"></span></summary>
      <div class="command-groups" id="run-command-buttons">
      <section><h3>UI tests</h3><div class="actions">${renderSuiteCommandButtons(modules)}</div></section>
      <section><h3>Accessibility</h3><div class="actions"><button type="button" data-copy-target="copy-a11y-command">Full accessibility suite</button></div></section>
      <section><h3>API contract</h3><div class="actions"><button type="button" data-copy-target="copy-api-read-command">Read-only suite</button><button type="button" data-copy-target="copy-api-lifecycle-command">Account lifecycle suite</button></div></section>
      </div>
      </details>
      </div>
    </section>

    </div>
  </main>

  <footer class="footer"><div class="wrap"><span>Automation Exercise · UI automation</span><span>Run snapshot · ${escapeHtml(shortDate)}</span></div></footer>
  <div id="clipboard-status" class="sr-only" role="status"></div>
  <pre hidden id="copy-a11y-command">npm run test:a11y</pre>
  <pre hidden id="copy-api-read-command">npm --prefix api-contract run test:api</pre>
  <pre hidden id="copy-api-lifecycle-command">npm --prefix api-contract run test:lifecycle</pre>
  <div id="copy-toast" class="copy-toast" aria-hidden="true" hidden></div>
  <template id="runner-case-template">
    <article class="runner-case">
      <label class="runner-check"><input type="checkbox"><span class="sr-only" data-selection-label></span></label>
      <details class="runner-case-details">
        <summary><span><span class="runner-case-meta"><code data-runner-id></code><small data-runner-context></small></span><strong data-runner-title></strong></span></summary>
        <div class="runner-case-body">
          <pre class="gherkin-code" data-runner-gherkin></pre>
          <div class="actions runner-case-copies">
            <button type="button" class="gherkin-button" data-copy-dynamic data-runner-copy="gherkin">Copy Gherkin</button>
            <button type="button" class="gherkin-button" data-copy-dynamic data-runner-copy="csv">Copy CSV rows</button>
            <button type="button" class="gherkin-button" data-copy-dynamic data-runner-copy="command">Copy run command</button>
            <button type="button" class="gherkin-button" data-copy-dynamic data-runner-copy="browsers" hidden>Copy browser commands</button>
          </div>
        </div>
      </details>
    </article>
  </template>
  <pre id="copy-business-summary" hidden>${escapeHtml(businessSummaryText)}</pre>
  <div id="report-copy-targets" hidden>
    ${renderScenarioCopyTargets(evidenceGroups)}
    <pre id="copy-summary" class="hidden-copy">${escapeHtml(summaryText)}</pre>
    ${renderSuiteCommandCopies(modules)}
  </div>
  <script type="text/plain" id="csv-source">${csvBase64}</script>
  <script type="application/json" id="supplemental-gherkin">
${supplementalJson}
  </script>
  <script id="report-script">${REPORT_SCRIPT}</script>
  <script>${RUNNER_SCRIPT}</script>
</body>
</html>`;
}

function renderBusinessSignal(signal: BusinessSignal): string {
  return `<div class="business-signal" data-tone="${signal.tone}">
          <div class="signal-label"><span aria-hidden="true"></span>${escapeHtml(signal.label)}</div>
          <h2>${escapeHtml(signal.headline)}</h2>
          <p>${escapeHtml(signal.detail)}</p>
        </div>`;
}

function renderBusinessMetrics(values: {
  passRateMetric: string;
  effectivePassed: number;
  executed: number;
  passed: number;
  durationMetric: string;
  confidenceScore: number;
  confidenceDelta: string;
}): string {
  return `<dl class="metrics business-metrics" aria-label="Business summary">
          <div><dt>Effective pass rate</dt><dd>${values.passRateMetric}<span>${values.effectivePassed} of ${values.executed}, retries included</span></dd></div>
          <div><dt>Stable passed</dt><dd>${values.passed}<span>Passed on the first attempt</span></dd></div>
          <div><dt>Total runtime</dt><dd>${values.durationMetric}<span>Wall-clock duration</span></dd></div>
          <div><dt>Run confidence</dt><dd>${values.confidenceScore}<small>/100</small><span>${escapeHtml(values.confidenceDelta)}</span></dd></div>
        </dl>`;
}

function buildBusinessSignal(
  summary: RunSummary,
  scenarios: EnrichedScenario[],
  flaky: number,
  reviewFailed: number,
  environmentFailed: number
): BusinessSignal {
  if (summary.total === 0) {
    return {
      tone: 'neutral',
      label: 'No executions recorded',
      headline: 'No browser executions were recorded for this run.',
      detail: 'Run the Playwright suite to populate execution outcomes and scenario evidence.'
    };
  }

  if (reviewFailed > 0) {
    const reviewAreas = uniqueFeatures(
      scenarios.filter((scenario) => scenario.statusGroup === 'failed' && scenario.causeGroup !== 'environment')
    );
    const areaClause = reviewAreas.length ? ` in ${joinList(reviewAreas)}` : '';
    const extraParts = [
      environmentFailed > 0
        ? `${environmentFailed} additional ${plural(environmentFailed, 'failure')} matched known demo-site instability.`
        : 'No environment-classified failures were recorded.',
      flaky > 0 ? `${flaky} ${plural(flaky, 'execution')} passed on retry.` : ''
    ].filter(Boolean);

    return {
      tone: 'danger',
      label: 'Failures need review',
      headline: `${reviewFailed} ${plural(reviewFailed, 'execution')} failed${areaClause} and ${reviewFailed === 1 ? 'needs' : 'need'} triage.`,
      detail: extraParts.join(' ')
    };
  }

  if (summary.failed > 0) {
    const failedAreas = uniqueFeatures(scenarios.filter((scenario) => scenario.statusGroup === 'failed'));
    const headline =
      failedAreas.length === 1
        ? `${failedAreas[0]} failed in ${summary.failed === 1 ? 'one browser run' : `${summary.failed} browser runs`}.`
        : `${summary.failed} browser ${plural(summary.failed, 'run')} failed across ${joinList(failedAreas)}.`;

    return {
      tone: 'warning',
      label: 'Review environment risk',
      headline,
      detail: `${summary.failed === 1 ? 'This failure' : 'All failures'} matched known demo-site instability. No other failures were recorded.`
    };
  }

  if (summary.skipped > 0) {
    return {
      tone: 'caution',
      label: 'Review skipped coverage',
      headline: `${summary.skipped} ${plural(summary.skipped, 'execution')} skipped.`,
      detail: 'Every executed scenario passed, but skipped coverage remains unverified.'
    };
  }

  if (flaky > 0) {
    return {
      tone: 'caution',
      label: 'Passed with retries',
      headline: `All ${summary.total} executions passed, with ${flaky} recovered on retry.`,
      detail: 'No failures or skips were recorded. Review retry-recovered scenarios below to keep the signal stable.'
    };
  }

  return {
    tone: 'clean',
    label: 'Clean run observed',
    headline: `All ${summary.total} browser executions passed on the first attempt.`,
    detail: 'No failures, skips, or retry-recovered scenarios were recorded in this run.'
  };
}

function renderConfidenceChart(history: RunSummary[]): string {
  const comparable = history.filter((run) => run.scope === 'full-regression');
  if (!comparable.length) {
    return '<p class="trend-empty">No full-regression runs recorded yet. Complete a full cross-browser run to start the trend.</p>';
  }

  const minRecorded = Math.min(...comparable.map((run) => run.confidenceScore));
  const yMin = minRecorded < 50 ? 0 : 50;
  const yMid = yMin === 0 ? 50 : 75;
  const yMax = 100;
  const topY = 13;
  const bottomY = 104;
  const midY = (topY + bottomY) / 2;
  const leftX = 12;
  const rightX = 588;

  const points = comparable.map((run, index) => {
    const x = comparable.length === 1 ? 300 : leftX + (index / (comparable.length - 1)) * (rightX - leftX);
    const clamped = Math.max(yMin, Math.min(yMax, run.confidenceScore));
    const y = bottomY - ((clamped - yMin) / (yMax - yMin)) * (bottomY - topY);
    const isoDate = run.generatedAt.slice(0, 10);
    return { x, y, isoDate, score: run.confidenceScore, generatedAt: run.generatedAt };
  });

  const ariaPoints = points.map((point) => `${point.isoDate}: ${point.score}`).join('; ');
  const polylinePoints = points.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ');
  const areaHtml =
    points.length >= 2
      ? `<polygon points="${polylinePoints} ${rightX},${bottomY} ${leftX},${bottomY}" fill="#e9efff"></polygon>` +
        `<polyline points="${polylinePoints}" fill="none" stroke="#335dc7" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"></polyline>`
      : '';
  const dotsHtml = points
    .map(
      (point) =>
        `<path d="M ${point.x.toFixed(1)} ${point.y.toFixed(1)} h .1" fill="none" stroke="#335dc7" stroke-width="6" stroke-linecap="round" vector-effect="non-scaling-stroke"><title>${escapeHtml(point.isoDate)} · ${point.score}/100</title></path>`
    )
    .join('');

  const axisLabels = buildAxisDates(comparable);

  return `<div class="chart-plot"><span class="chart-label" aria-hidden="true" style="top:${topY.toFixed(1)}px">${yMax}</span><span class="chart-label" aria-hidden="true" style="top:${midY.toFixed(1)}px">${yMid}</span><span class="chart-label" aria-hidden="true" style="top:${bottomY.toFixed(1)}px">${yMin}</span><svg class="confidence-figure" viewBox="0 0 600 115" preserveAspectRatio="none" role="img" aria-label="Confidence score out of 100 by regression run. ${escapeHtml(ariaPoints)}"><line x1="0" x2="600" y1="${topY}" y2="${topY}" stroke="#dfe6f1" vector-effect="non-scaling-stroke"></line><line x1="0" x2="600" y1="${midY}" y2="${midY}" stroke="#dfe6f1" vector-effect="non-scaling-stroke"></line><line x1="0" x2="600" y1="${bottomY}" y2="${bottomY}" stroke="#dfe6f1" vector-effect="non-scaling-stroke"></line>${areaHtml}${dotsHtml}</svg></div><div class="chart-axis" aria-hidden="true">${axisLabels.map((label) => `<span>${escapeHtml(label)}</span>`).join('')}</div>`;
}

function buildAxisDates(runs: RunSummary[]): string[] {
  if (runs.length === 1) return [formatAxisDate(runs[0].generatedAt)];
  if (runs.length === 2) return [formatAxisDate(runs[0].generatedAt), formatAxisDate(runs[1].generatedAt)];
  const middle = runs[Math.floor((runs.length - 1) / 2)];
  return [
    formatAxisDate(runs[0].generatedAt),
    formatAxisDate(middle.generatedAt),
    formatAxisDate(runs[runs.length - 1].generatedAt)
  ];
}

function renderOutcomeTrack(counts: { passed: number; flaky: number; failed: number; skipped: number }): string {
  const segments = [
    ['mark-passed', counts.passed],
    ['mark-flaky', counts.flaky],
    ['mark-failed', counts.failed],
    ['mark-skipped', counts.skipped]
  ].filter(([, count]) => Number(count) > 0);

  const ariaLabel = `${counts.passed} first pass, ${counts.flaky} passed on retry, ${counts.failed} failed, ${counts.skipped} skipped`;
  return `<div class="outcome-track" role="img" aria-label="${escapeHtml(ariaLabel)}">${segments
    .map(([className, count]) => `<span class="${className}" style="flex:${count}"></span>`)
    .join('')}</div>`;
}

function renderReviewCountControl(count: number, status: 'Flaky' | 'Failed' | 'Skipped', label: string): string {
  if (count <= 0) return '<strong>0</strong>';
  return `<a class="count-link" href="#business-review" data-review-status="${status}" aria-label="See ${count} ${label} ${plural(count, 'execution')}">${count}</a>`;
}

function buildReviewCountLabel(failed: number, flaky: number, skipped: number): string {
  const parts = [
    failed > 0 ? `${failed} failed` : '',
    flaky > 0 ? `${flaky} passed on retry` : '',
    skipped > 0 ? `${skipped} skipped` : ''
  ].filter(Boolean);

  return parts.length ? parts.join(' · ') : 'No exceptions in this run';
}

function buildAccessibilityBaselineLine(summary: AccessibilitySummary | undefined): string {
  if (!summary) {
    return '<strong>Accessibility baseline</strong> · Results unavailable. Run <code>npm run test:a11y</code> before regenerating.';
  }
  if (summary.regressionStates > 0) {
    return `<strong>Accessibility baseline</strong> · ${summary.regressionStates} of ${summary.totalStates} ${plural(summary.totalStates, 'check')} reported new findings.`;
  }
  if (summary.unavailableStates > 0) {
    return `<strong>Accessibility baseline</strong> · ${summary.passedStates} of ${summary.totalStates} checks passed; ${summary.unavailableStates} unavailable.`;
  }
  return `<strong>Accessibility baseline</strong> · All ${summary.passedStates} checks passed, with 0 new findings.`;
}

function renderModuleTable(modules: ModuleSummary[]): string {
  if (!modules.length) {
    return '<p class="subtle">Run the suite to populate business area coverage.</p>';
  }

  const rows = modules
    .map(
      (module) =>
        `<tr><th scope="row"><button type="button" class="text-button" data-set-module="${escapeHtml(module.feature)}">${escapeHtml(module.feature)}</button></th>` +
        `<td class="num">${module.total}</td>` +
        `<td class="num${module.passed === 0 ? ' zero' : ''}">${module.passed}</td>` +
        `<td class="num${module.flaky === 0 ? ' zero' : ''}">${module.flaky}</td>` +
        `<td class="num${module.failed > 0 ? ' bad' : ' zero'}">${module.failed}</td>` +
        `<td class="num${module.skipped === 0 ? ' zero' : ''}">${module.skipped}</td>` +
        `<td class="num">${escapeHtml(module.passRateText)}</td></tr>`
    )
    .join('');

  return `<table aria-label="Business area results"><thead><tr><th scope="col">Business area</th><th scope="col" class="num">Total</th><th scope="col" class="num">First pass</th><th scope="col" class="num">Retry</th><th scope="col" class="num">Failed</th><th scope="col" class="num">Skipped</th><th scope="col" class="num">Pass rate</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderBrowserTable(browsers: BrowserSummary[]): string {
  if (!browsers.length) {
    return '<p class="subtle">Run the suite to populate browser results.</p>';
  }

  const rows = browsers
    .map(
      (item) =>
        `<tr><th scope="row"><button type="button" class="text-button" data-set-browser="${escapeHtml(item.browser)}">${escapeHtml(browserLabel(item.browser))}</button></th>` +
        `<td class="num${item.passed === 0 ? ' zero' : ''}">${item.passed}</td>` +
        `<td class="num${item.flaky === 0 ? ' zero' : ''}">${item.flaky}</td>` +
        `<td class="num${item.failed > 0 ? ' bad' : ' zero'}">${item.failed}</td>` +
        `<td class="num${item.skipped === 0 ? ' zero' : ''}">${item.skipped}</td></tr>`
    )
    .join('');

  return `<table aria-label="Browser results"><thead><tr><th scope="col">Browser</th><th scope="col" class="num">First pass</th><th scope="col" class="num">Retry</th><th scope="col" class="num">Failed</th><th scope="col" class="num">Skipped</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderDurationRows(scenarios: EnrichedScenario[]): string {
  const slowestScenarios = [...scenarios]
    .filter((scenario) => scenario.durationMs > 0)
    .sort((first, second) => second.durationMs - first.durationMs)
    .slice(0, 10);
  const maxDuration = Math.max(...slowestScenarios.map((scenario) => scenario.durationMs), 1);

  return slowestScenarios
    .map(
      (scenario) => `
    <div class="duration-row">
      <strong class="duration-name">${escapeHtml(shortCaseLabel(scenario))} (${escapeHtml(browserLabel(scenario.browser))})</strong>
      <div class="bar"><span style="width:${percentage(scenario.durationMs, maxDuration)}%"></span></div>
      <span class="duration-label">${formatDuration(scenario.durationMs)}</span>
    </div>`
    )
    .join('\n');
}

// A scenario that passed on the first attempt in every browser it ran in collapses into one
// evidence card naming those browsers. Anything else (failed, retried, skipped, or a pass
// whose sibling browser did not pass) stays one card per browser, so browser-specific risk
// is never hidden behind a collapsed row.
export function groupEvidence(scenarios: EnrichedScenario[]): EnrichedScenario[][] {
  const byId = new Map<string, EnrichedScenario[]>();
  for (const scenario of scenarios) {
    const id = shortCaseLabel(scenario);
    byId.set(id, [...(byId.get(id) ?? []), scenario]);
  }

  const groups: EnrichedScenario[][] = [];
  const emitted = new Set<string>();
  for (const scenario of scenarios) {
    const id = shortCaseLabel(scenario);
    const siblings = byId.get(id) ?? [scenario];
    const collapse = siblings.length > 1 && siblings.every((item) => item.statusGroup === 'passed');
    if (!collapse) {
      groups.push([scenario]);
    } else if (!emitted.has(id)) {
      emitted.add(id);
      groups.push([...siblings].sort((first, second) => browserOrder(first.browser) - browserOrder(second.browser)));
    }
  }
  // Keep status order, then scenario ID, so a scenario's browser cards sit next to each other.
  return groups.sort(
    (first, second) =>
      STATUS_SORT_ORDER[first[0].statusGroup] - STATUS_SORT_ORDER[second[0].statusGroup] ||
      shortCaseLabel(first[0]).localeCompare(shortCaseLabel(second[0]), 'en', { numeric: true }) ||
      browserOrder(first[0].browser) - browserOrder(second[0].browser)
  );
}

function browserOrder(browser: string): number {
  const index = ['chromium', 'firefox', 'webkit'].indexOf(browser);
  return index === -1 ? 99 : index;
}

function renderScenarioCards(groups: EnrichedScenario[][]): string {
  return groups
    .map((members, index) => {
      const scenario = members[0];
      const grouped = members.length > 1;
      const status = statusDisplay(scenario.statusGroup);
      const caseId = shortCaseLabel(scenario);
      const gherkinId = `gherkin-${index}`;
      const csvId = `csv-${index}`;
      const commandId = `command-${index}`;
      const titleParts = scenario.title.split(' > ');
      const rawLeafTitle = (titleParts.pop() ?? scenario.title).trim();
      const displayTitle = rawLeafTitle ? rawLeafTitle.charAt(0).toUpperCase() + rawLeafTitle.slice(1) : scenario.title;
      // The title path starts with the Playwright project; a grouped card spans several.
      if (grouped && titleParts[0] === scenario.browser) titleParts.shift();
      const breadcrumb = titleParts.join(' > ');
      const browserNames = members.map((member) => browserLabel(member.browser));
      const searchText = [
        scenario.title,
        scenario.feature,
        ...members.map((member) => member.browser),
        ...browserNames,
        scenario.tags.join(' '),
        scenario.gherkin,
        status
      ]
        .join(' ')
        .toLowerCase();
      const meta = grouped
        ? `${escapeHtml(caseId)} · ${escapeHtml(scenario.feature)} · ${escapeHtml(browserNames.join(', '))}`
        : `${escapeHtml(caseId)} · ${escapeHtml(scenario.feature)} · ${escapeHtml(browserLabel(scenario.browser))} · ${formatDuration(scenario.durationMs)}`;
      const attempts = grouped
        ? `${members.length} browsers, first attempt in each`
        : `${scenario.attempts} ${plural(scenario.attempts, 'attempt')}`;
      const durations = grouped
        ? `<div class="subtle">${members.map((member) => `${escapeHtml(browserLabel(member.browser))} ${formatDuration(member.durationMs)}`).join(' · ')}</div>`
        : '';

      return `<details class="case-card status-${scenario.statusGroup}" data-status="${status}" data-module="${escapeHtml(scenario.feature)}" data-browser="${escapeHtml(members.map((member) => member.browser).join(' '))}" data-executions="${members.length}" data-search="${escapeHtml(searchText)}" data-scenario-id="${escapeHtml(caseId)}" data-gherkin-target="${gherkinId}" data-csv-target="${csvId}" data-command-target="${commandId}"><summary><div><div class="case-meta">${meta}</div><strong class="case-title">${escapeHtml(displayTitle)}</strong></div><span class="status" data-status="${status}">${status}${scenario.causeGroup === 'environment' ? '<span class="cause">Environment</span>' : ''}</span></summary><div class="case-detail">${breadcrumb ? `<div class="subtle">${escapeHtml(breadcrumb)}</div>` : ''}<div class="subtle">${escapeHtml(scenario.tags.join(' ') || 'untagged')} | ${attempts}</div>${durations}<pre id="${gherkinId}">${escapeHtml(scenario.gherkin)}</pre>${scenario.error ? `<pre class="case-error">${escapeHtml(scenario.error)}</pre>` : ''}</div></details>`;
    })
    .join('\n');
}

function renderScenarioCopyTargets(groups: EnrichedScenario[][]): string {
  return groups
    .map(
      (members, index) =>
        `<pre id="csv-${index}" class="hidden-copy">${escapeHtml(members.map((member) => member.csvRow).join('\n'))}</pre>\n` +
        `<pre id="command-${index}" class="hidden-copy">${escapeHtml(members.map((member) => member.command).join('\n'))}</pre>`
    )
    .join('\n');
}

function renderSuiteCommandButtons(modules: ModuleSummary[]): string {
  const alphabetical = [...modules].sort((first, second) => first.feature.localeCompare(second.feature));
  const commands = [['All UI cases', 'npm test'], ...alphabetical.map((module) => [module.feature, runCommandForModule(module)])];
  return commands
    .map(([label], index) => `<button type="button" data-copy-target="copy-command-${index}">${escapeHtml(label)}</button>`)
    .join('\n');
}

function renderSuiteCommandCopies(modules: ModuleSummary[]): string {
  const alphabetical = [...modules].sort((first, second) => first.feature.localeCompare(second.feature));
  const commands = [['All UI cases', 'npm test'], ...alphabetical.map((module) => [module.feature, runCommandForModule(module)])];
  return commands
    .map(([, command], index) => `<pre id="copy-command-${index}" class="hidden-copy">${escapeHtml(command)}</pre>`)
    .join('\n');
}

// Business-facing: what the trend line means in plain words. QA methodology (formula,
// classification basis) lives in the Technical Report's scoring method instead.
function renderTrendSummary(trend: TrendSummary, summary: RunSummary, flaky: number): string {
  if (trend.comparableRuns === 0) {
    return `<div class="status-chart">
    <div class="subtle">No complete run has been recorded yet, so there is no trend to read. It starts after the next full regression.</div>
  </div>`;
  }

  const partialNote =
    summary.scope !== 'full-regression'
      ? `\n    <div class="subtle"><strong>Note:</strong> this report shows a partial run of ${summary.total} ${plural(summary.total, 'check')}. It is kept out of the trend so it is never compared with complete runs.</div>`
      : '';

  return `<div class="status-chart">
    <div class="subtle"><strong>Where it stands:</strong> confidence is ${trend.current}/100 (${confidenceLabel(trend.current)}), ${escapeHtml(describeTrendChange(trend))}.</div>
    <div class="subtle"><strong>What moved it:</strong> ${escapeHtml(describePlainDriver(summary, flaky))}</div>
    <div class="subtle"><strong>Streak:</strong> ${trend.cleanStreak} complete ${plural(trend.cleanStreak, 'run')} in a row without a failed check. A run where a check passed only on retry still counts, so this is not the same as fully clean runs.</div>
    <div class="subtle"><strong>Keep in mind:</strong> the shop under test is a public demo site run by a third party. Its outages can lower the score even when nothing changed in the tested journeys.</div>${partialNote}
  </div>`;
}

function describePlainDriver(summary: RunSummary, flaky: number): string {
  if (summary.failed > 0) {
    const outages = summary.environmentFailed;
    const review = Math.max(0, summary.failed - outages);
    const failedText = `${summary.failed} failed ${plural(summary.failed, 'check')}`;
    if (review === 0) return `${failedText}, all caused by demo-site outages.`;
    if (outages === 0) return `${failedText}, all needing review.`;
    return `${failedText}: ${outages} caused by demo-site outages and ${review} ${review === 1 ? 'needs' : 'need'} review.`;
  }
  if (summary.skipped > 0) {
    return `${summary.skipped} ${plural(summary.skipped, 'check was', 'checks were')} skipped, so part of the coverage is unverified.`;
  }
  if (flaky > 0) {
    return `no failed or skipped checks; ${flaky} ${plural(flaky, 'check')} passed only on retry.`;
  }
  return 'every check passed on the first attempt.';
}

// Technical-facing: how the score is built and how failures are classified.
function renderScoringMethod(trend: TrendSummary, summary: RunSummary, flaky: number): string {
  const basis =
    trend.comparableRuns === 0
      ? 'no full-regression run recorded yet; focused local runs are recorded but excluded from the trend.'
      : `trend compares ${trend.comparableRuns} full-regression ${plural(trend.comparableRuns, 'run')} only; focused local runs are recorded but excluded.`;

  return `<details class="methodology scoring-method" id="scoring-method"><summary>How the confidence score is calculated<span class="disclosure-hint" aria-hidden="true"></span></summary><div class="status-chart">
    <div class="subtle"><strong>Formula:</strong> first-attempt pass rate (a check that passed only on retry does not count as passed) minus ${FAILED_SCENARIO_PENALTY} points per failure needing review, ${ENVIRONMENT_SCENARIO_PENALTY} per environment-classified failure, and ${SKIPPED_SCENARIO_PENALTY} per skipped scenario. It is a triage signal, not a release guarantee.</div>
    <div class="subtle"><strong>Signal:</strong> ${escapeHtml(buildConfidenceSignal(summary, flaky))}</div>
    <div class="subtle"><strong>Reliability:</strong> ${escapeHtml(buildReliabilityNote(trend, summary, flaky))}</div>
    <div class="subtle"><strong>Basis:</strong> ${escapeHtml(basis)}</div>
    <div class="subtle"><strong>Interpretation:</strong> ${escapeHtml(RELIABILITY_INTERPRETATION)}</div>
  </div></details>`;
}

type AreaStatus = 'attention' | 'outage' | 'unverified' | 'retried' | 'healthy';

const AREA_STATUS: Record<AreaStatus, { label: string; rank: number }> = {
  attention: { label: 'Needs attention', rank: 0 },
  outage: { label: 'Hit by demo-site outage', rank: 1 },
  unverified: { label: 'Partly unverified', rank: 2 },
  retried: { label: 'Passed with retries', rank: 3 },
  healthy: { label: 'Healthy', rank: 4 }
};

type BusinessArea = { feature: string; status: AreaStatus; detail: string };

// One plain status per business area, worst first, so a business reader sees which
// customer journeys were affected without reading the technical tables.
export function summarizeBusinessAreas(scenarios: EnrichedScenario[]): BusinessArea[] {
  const groups = new Map<string, EnrichedScenario[]>();
  for (const scenario of scenarios) {
    groups.set(scenario.feature, [...(groups.get(scenario.feature) ?? []), scenario]);
  }

  return [...groups]
    .map(([feature, items]): BusinessArea => {
      const failed = items.filter((scenario) => scenario.statusGroup === 'failed');
      const outage = failed.filter((scenario) => scenario.causeGroup === 'environment').length;
      const review = failed.length - outage;
      const skipped = items.filter((scenario) => scenario.statusGroup === 'skipped').length;
      const retried = items.filter((scenario) => scenario.statusGroup === 'flaky').length;
      const status: AreaStatus = review > 0 ? 'attention' : outage > 0 ? 'outage' : skipped > 0 ? 'unverified' : retried > 0 ? 'retried' : 'healthy';
      const parts = [
        review > 0 ? `${review} failed and ${review === 1 ? 'needs' : 'need'} review` : '',
        outage > 0 ? `${outage} interrupted by demo-site outages` : '',
        skipped > 0 ? `${skipped} skipped` : '',
        retried > 0 ? `${retried} passed only on retry` : ''
      ].filter(Boolean);
      const checks = `${items.length} browser ${plural(items.length, 'check')}`;
      const detail = parts.length ? `${checks}: ${parts.join(', ')}.` : `All ${checks} passed on the first attempt.`;
      return { feature, status, detail };
    })
    .sort((first, second) => AREA_STATUS[first.status].rank - AREA_STATUS[second.status].rank || first.feature.localeCompare(second.feature));
}

function renderBusinessAreas(scenarios: EnrichedScenario[]): string {
  const areas = summarizeBusinessAreas(scenarios);
  if (!areas.length) return '';

  const affected = areas.filter((area) => area.status !== 'healthy').length;
  const countLabel = affected === 0 ? `All ${areas.length} areas healthy` : `${affected} of ${areas.length} areas affected`;
  const items = areas
    .map(
      (area) =>
        `<li data-area-status="${area.status}"><div class="area-head"><strong>${escapeHtml(area.feature)}</strong><span class="area-status">${escapeHtml(AREA_STATUS[area.status].label)}</span></div><p>${escapeHtml(area.detail)}</p></li>`
    )
    .join('');

  return `<section class="section business-section" id="business-areas" aria-labelledby="business-areas-title">
          <div class="section-heading"><div><h2 id="business-areas-title">Business areas</h2><p>How each customer journey held up in this run.</p></div><span class="section-count">${escapeHtml(countLabel)}</span></div>
          <div class="panel business-areas"><ul class="area-list">${items}</ul></div>
        </section>`;
}

function buildBusinessSummaryText(input: {
  summary: RunSummary;
  flaky: number;
  effectivePassed: number;
  executed: number;
  uniqueScenarioCount: number;
  browserCount: number;
  shortDate: string;
  scopeTitle: string;
  signal: BusinessSignal;
  confidenceDelta: string;
  accessibility: AccessibilitySummary | undefined;
}): string {
  const passRatePlain = formatPassRatePlain(input.effectivePassed, input.executed);
  const a11yPlain = input.accessibility
    ? input.accessibility.regressionStates > 0
      ? `${input.accessibility.regressionStates} of ${input.accessibility.totalStates} checks reported new findings.`
      : input.accessibility.unavailableStates > 0
        ? `${input.accessibility.passedStates} of ${input.accessibility.totalStates} checks passed; ${input.accessibility.unavailableStates} unavailable.`
        : `${input.accessibility.passedStates} checks passed with 0 new findings.`
    : 'results unavailable.';

  return [
    'Automation Exercise Business Report',
    `${input.shortDate} · ${input.scopeTitle}`,
    '',
    `${input.signal.headline} ${input.signal.detail}`,
    `${input.effectivePassed} of ${input.executed} executions passed (${passRatePlain}), including ${input.flaky} ${plural(input.flaky, 'pass', 'passes')} on retry.`,
    `Stable passed: ${input.summary.passed}.`,
    `Total runtime: ${formatDurationPlain(input.summary.durationMs)}.`,
    `Coverage: ${input.uniqueScenarioCount} ${plural(input.uniqueScenarioCount, 'scenario')} across ${input.browserCount} ${plural(input.browserCount, 'browser')}.`,
    `Run confidence: ${input.summary.confidenceScore}/100 (${input.confidenceDelta}).`,
    `Accessibility baseline: ${a11yPlain}`
  ].join('\n');
}

function buildSummaryText(summary: RunSummary, flaky: number, accessibility: AccessibilitySummary | undefined): string {
  return [
    'Automation Exercise Test Report',
    `Generated: ${new Date(summary.generatedAt).toLocaleString()}`,
    `Confidence score: ${summary.confidenceScore}`,
    `Confidence formula: pass rate minus ${FAILED_SCENARIO_PENALTY} per review failure, ${ENVIRONMENT_SCENARIO_PENALTY} per environment-classified failure, and ${SKIPPED_SCENARIO_PENALTY} per skipped scenario`,
    `Total scenarios: ${summary.total}`,
    `Passed: ${summary.passed}`,
    `Failed: ${summary.failed}`,
    `Environment-classified failures: ${summary.environmentFailed}`,
    `Skipped: ${summary.skipped}`,
    `Flaky: ${flaky}`,
    `Duration: ${formatDuration(summary.durationMs)}`,
    `Status: ${statusLabel(summary)}`,
    ...accessibilityExecutiveSummary(accessibility)
  ].join('\n');
}

function summarizeModules(scenarios: EnrichedScenario[]): ModuleSummary[] {
  const groups = scenarios.reduce<Record<string, EnrichedScenario[]>>((accumulator, scenario) => {
    accumulator[scenario.feature] = accumulator[scenario.feature] ?? [];
    accumulator[scenario.feature].push(scenario);
    return accumulator;
  }, {});

  return Object.entries(groups)
    .map(([feature, featureScenarios]) => {
      const passed = featureScenarios.filter((scenario) => scenario.statusGroup === 'passed').length;
      const flaky = featureScenarios.filter((scenario) => scenario.statusGroup === 'flaky').length;
      const failed = featureScenarios.filter((scenario) => scenario.statusGroup === 'failed').length;
      const skipped = featureScenarios.filter((scenario) => scenario.statusGroup === 'skipped').length;
      const executed = passed + flaky + failed + skipped;

      return {
        feature,
        files: [...new Set(featureScenarios.map((scenario) => scenario.file).filter(Boolean) as string[])],
        total: featureScenarios.length,
        passed,
        flaky,
        failed,
        skipped,
        durationMs: featureScenarios.reduce((totalDuration, scenario) => totalDuration + scenario.durationMs, 0),
        passRateText: executed === 0 ? '0.0%' : `${(((passed + flaky) / executed) * 100).toFixed(1)}%`
      };
    })
    .sort((first, second) => second.total - first.total || first.feature.localeCompare(second.feature));
}

function summarizeBrowsers(scenarios: EnrichedScenario[]): BrowserSummary[] {
  const browserNames = [...new Set(scenarios.map((scenario) => scenario.browser))].sort();
  return browserNames.map((browser) => {
    const browserScenarios = scenarios.filter((scenario) => scenario.browser === browser);
    return {
      browser,
      passed: browserScenarios.filter((scenario) => scenario.statusGroup === 'passed').length,
      flaky: browserScenarios.filter((scenario) => scenario.statusGroup === 'flaky').length,
      failed: browserScenarios.filter((scenario) => scenario.statusGroup === 'failed').length,
      skipped: browserScenarios.filter((scenario) => scenario.statusGroup === 'skipped').length
    };
  });
}

function countUniqueScenarios(scenarios: EnrichedScenario[]): number {
  const keys = new Set(
    scenarios.map((scenario) => scenarioIdForScenario(scenario) ?? (scenario.title.split(' > ').at(-1) ?? scenario.title))
  );
  return keys.size;
}

function uniqueFeatures(scenarios: EnrichedScenario[]): string[] {
  return [...new Set(scenarios.map((scenario) => scenario.feature))];
}

function runCommandForModule(module: ModuleSummary): string {
  if (!module.files.length) return 'npm test';
  return `npx playwright test ${module.files.map(commandPath).map(shellQuote).join(' ')}`;
}

function describeConfidenceMetricNote(summary: RunSummary, trend: TrendSummary): string {
  if (summary.scope !== 'full-regression') {
    return 'Focused run · excluded from full-run trend';
  }
  if (trend.previous === undefined) {
    return 'First recorded full run';
  }
  const delta = summary.confidenceScore - trend.previous;
  if (delta === 0) return 'Unchanged from the previous full run';
  const points = Math.abs(delta);
  const direction = delta > 0 ? 'Up' : 'Down';
  return `${direction} ${points} ${plural(points, 'point')} from the previous full run`;
}

function confidenceLabel(score: number): string {
  if (score >= 90) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 50) return 'At Risk';
  return 'Critical';
}

function describeTrendChange(trend: TrendSummary): string {
  if (trend.previous === undefined) return 'first recorded run';

  const delta = trend.current - trend.previous;
  if (delta === 0) return 'unchanged since the previous run';
  return delta > 0 ? `up ${delta} since the previous run` : `down ${Math.abs(delta)} since the previous run`;
}

function buildConfidenceSignal(summary: RunSummary, flaky: number): string {
  if (summary.failed > 0) {
    const reviewFailures = Math.max(0, summary.failed - summary.environmentFailed);
    if (reviewFailures === 0) {
      return `Review environment risk. ${summary.environmentFailed} failed ${plural(summary.environmentFailed, 'scenario')} matched public demo-site instability signatures.`;
    }

    return `${reviewFailures} ${plural(reviewFailures, 'scenario')} ${reviewFailures === 1 ? 'needs' : 'need'} triage, with ${summary.environmentFailed} additional environment-shaped ${plural(summary.environmentFailed, 'failure')}.`;
  }
  if (summary.skipped > 0) {
    return `Every executed scenario passed, but ${summary.skipped} ${summary.skipped === 1 ? 'was' : 'were'} skipped and left unverified.`;
  }
  if (flaky > 0) {
    return `Every scenario passed, but ${flaky} ${flaky === 1 ? 'was' : 'were'} retry-recovered and should be stabilised to keep the signal trustworthy.`;
  }
  return 'No failed, skipped, or retry-recovered executions observed.';
}

function buildReliabilityNote(trend: TrendSummary, summary: RunSummary, flaky: number): string {
  if (summary.failed > 0) {
    if (summary.environmentFailed === summary.failed) {
      return 'The latest run failed only with public demo-site environment signatures; review artifacts before treating this as a product or framework regression.';
    }

    return 'The latest run has failures requiring triage, breaking the streak.';
  }
  if (trend.cleanStreak >= 2) {
    return `${trend.cleanStreak} consecutive runs with zero failed scenarios — no regressions across the saved history.`;
  }
  if (flaky > 0) {
    return `Latest run had zero failed scenarios but ${flaky} retry-recovered ${plural(flaky, 'scenario')} — it starts the streak, but it is not a fully clean run.`;
  }
  return 'Latest run is fully clean — the start of a fresh, regression-free reliability streak.';
}

function formatShortDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return shortDateFormatter.format(date);
}

function formatAxisDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return axisDateFormatter.format(date);
}

function formatPassRateMetric(effectivePassed: number, executed: number): string {
  if (executed <= 0) return '0<small>%</small>';
  if (effectivePassed === executed) return '100<small>%</small>';
  return `${((effectivePassed / executed) * 100).toFixed(1)}<small>%</small>`;
}

function formatPassRatePlain(effectivePassed: number, executed: number): string {
  if (executed <= 0) return '0%';
  if (effectivePassed === executed) return '100%';
  return `${((effectivePassed / executed) * 100).toFixed(1)}%`;
}

function formatDurationMetricHtml(ms: number): string {
  if (ms >= 3_600_000) {
    const totalMinutes = Math.round(ms / 60_000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}<small>h</small> ${minutes}<small>m</small>`;
  }
  if (ms >= 60_000) {
    const totalSeconds = Math.round(ms / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}<small>m</small> ${seconds}<small>s</small>`;
  }
  if (ms >= 1000) {
    return `${(ms / 1000).toFixed(1)}<small>s</small>`;
  }
  return `${Math.round(ms)}<small>ms</small>`;
}

function formatDurationPlain(ms: number): string {
  if (ms >= 3_600_000) {
    const totalMinutes = Math.round(ms / 60_000);
    return `${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`;
  }
  if (ms >= 60_000) {
    const totalSeconds = Math.round(ms / 1000);
    return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
  }
  return formatDuration(ms);
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

function statusDisplay(status: EnrichedScenario['statusGroup']): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

function shortCaseLabel(scenario: EnrichedScenario): string {
  const taggedId = scenario.tags.find(isScenarioIdTag)?.replace('@', '');
  if (taggedId) return taggedId;

  const caseName = scenario.title.split(' > ').at(-1) ?? 'case';
  const words = caseName.split(/\s+/).filter(Boolean);
  return words.slice(0, 3).join(' ');
}

function browserLabel(browser: string): string {
  if (browser === 'chromium') return 'Chromium';
  if (browser === 'firefox') return 'Firefox';
  if (browser === 'webkit') return 'WebKit';
  return browser;
}

function statusLabel(summary: RunSummary): string {
  if (summary.failed > 0) return 'Action Required';
  if (summary.skipped > 0) return 'Review Skips';
  return 'Ready For Review';
}

function percentage(value: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((value / total) * 100);
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
