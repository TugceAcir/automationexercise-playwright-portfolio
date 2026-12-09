import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { PlaywrightJsonReport, PlaywrightSuite } from '../types/playwright-json';
import { HISTORY_LIMIT } from './history-recovery';
import { cleanTitle, extractTags, featureFromFile, normalizeFilePath, type RunSummary, type ScenarioResult } from './report-model';
import { buildGherkinCsv, enrichScenarios } from './scenario-enrichment';
import { assessRunHealth } from './run-health';
import { exceptionsForRun } from './run-history';
import { deriveFlakyCount, resolveRunScope, summarizeRun } from './scoring';
import { readAccessibilitySummary } from './accessibility';
import { renderBusinessReportHtml, type TrendSummary } from './render-html';
import { classifyFailureCause } from '../../shared/demo-site-classification';

type BusinessReportOptions = {
  strictGherkin?: boolean;
};

type BuildBusinessReportOptions = {
  fromHistory?: boolean;
};

const resultsPath = path.resolve('test-results/results.json');
const reportDir = path.resolve('business-report');
const historyPath = path.join(reportDir, 'history.json');
const htmlPath = path.join(reportDir, 'index.html');
const gherkinCsvPath = path.join(reportDir, 'gherkin-cases.csv');
const gherkinFeaturePath = path.join(reportDir, 'gherkin-cases.feature');

// Keep this file as orchestration; scoring, Gherkin, enrichment, and HTML rendering live in focused modules.
export async function buildBusinessReport(options: BuildBusinessReportOptions = {}): Promise<void> {
  mkdirSync(reportDir, { recursive: true });

  const latestSavedRun = readLatestSavedRun();
  if (options.fromHistory) {
    if (!latestSavedRun) {
      throw new Error('No saved run with scenario details was found in business-report/history.json.');
    }
    writeBusinessReport(latestSavedRun, { strictGherkin: true });
    return;
  }

  const report = readJsonReport();
  const scenarios = flattenScenarios(report);
  if (!scenarios.length && latestSavedRun) {
    writeBusinessReport(latestSavedRun, { strictGherkin: true });
    return;
  }

  const summary = summarizeRun(report, scenarios);
  writeBusinessReport(summary, { strictGherkin: true });
}

export function writeBusinessReport(summary: RunSummary, options: BusinessReportOptions = {}): void {
  mkdirSync(reportDir, { recursive: true });

  const { scenarios: enrichedScenarios, missingTemplates } = enrichScenarios(summary.scenarios);
  if (missingTemplates.length) {
    const message = [
      'Missing business Gherkin templates for scenario IDs:',
      ...missingTemplates.map((template) => `- ${template}`)
    ].join('\n');

    if (options.strictGherkin ?? true) {
      throw new Error(message);
    }

    console.warn(message);
  }

  const history = appendHistory(summary, readHistory());
  const accessibility = readAccessibilitySummary();
  const trend = summarizeTrend(history);
  writeFileSync(gherkinCsvPath, buildGherkinCsv(enrichedScenarios), 'utf8');
  writeFileSync(gherkinFeaturePath, enrichedScenarios.map((scenario) => scenario.gherkin).join('\n\n'), 'utf8');
  writeFileSync(htmlPath, renderBusinessReportHtml(summary, history, enrichedScenarios, accessibility, trend), 'utf8');
  writeFileSync(historyPath, JSON.stringify(history, null, 2), 'utf8');
}

export function createRunSummary(options: {
  scenarios: ScenarioResult[];
  durationMs: number;
  generatedAt?: string;
}): RunSummary {
  return summarizeRun({ stats: { duration: options.durationMs } }, options.scenarios, options.generatedAt);
}

function readJsonReport(): PlaywrightJsonReport {
  if (!existsSync(resultsPath)) {
    return { suites: [], stats: { duration: 0 } };
  }

  return JSON.parse(readFileSync(resultsPath, 'utf8')) as PlaywrightJsonReport;
}

export function flattenScenarios(report: PlaywrightJsonReport): ScenarioResult[] {
  const scenarios: ScenarioResult[] = [];

  function visitSuite(suite: PlaywrightSuite, parentTitle = ''): void {
    const suiteTitle = [parentTitle, suite.title].filter(Boolean).join(' > ');

    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const results = test.results ?? [];
        const finalResult = results.at(-1);
        const status = finalResult?.status ?? 'skipped';
        const error = finalResult?.error?.message;
        const durationMs = results.reduce((total, result) => total + (result.duration ?? 0), 0);
        const title = [suiteTitle, spec.title].filter(Boolean).join(' > ');

        scenarios.push({
          title: cleanTitle(title),
          feature: featureFromFile(spec.file ?? suite.file ?? '', title),
          status,
          durationMs,
          attempts: Math.max(results.length, 1),
          tags: spec.tags ?? extractTags(spec.title),
          browser: test.projectName ?? 'chromium',
          file: normalizeFilePath(spec.file ?? suite.file ?? ''),
          error,
          causeGroup: error ? classifyFailureCause(error) : undefined
        });
      }
    }

    for (const child of suite.suites ?? []) {
      visitSuite(child, suiteTitle);
    }
  }

  for (const suite of report.suites ?? []) {
    visitSuite(suite);
  }

  return scenarios;
}

// The only place history.json is read and parsed. Entries recorded before `scope` or
// `flaky` existed are backfilled here - `scope` from `total`, `flaky` from the other
// counts - so the backfill derives from recorded data rather than inventing anything.
// A row `deriveFlakyCount()` cannot vouch for keeps no flaky count: absent stays absent
// rather than becoming a zero the run never proved.
export function readHistory(): RunSummary[] {
  if (!existsSync(historyPath)) return [];

  const raw = JSON.parse(readFileSync(historyPath, 'utf8')) as RunSummary[];
  return raw.map((run) => ({ ...run, scope: run.scope ?? resolveRunScope(run.total), flaky: run.flaky ?? deriveFlakyCount(run) }));
}

// Pure: previous history comes in as an argument, so this touches no disk and unit
// tests cannot depend on whatever happens to be in the local history.json.
export function appendHistory(summary: RunSummary, previous: RunSummary[]): RunSummary[] {
  const validPrevious = previous.filter((run) => run.total > 0);
  const nextHistory = summary.total > 0 && validPrevious.at(-1)?.id !== summary.id ? [...validPrevious, summary] : validPrevious;

  // Only the newest entry needs its scenarios: `readLatestSavedRun()` reads that one.
  // Dropping the rest keeps history.json small enough to stay readable. HISTORY_LIMIT is
  // shared with the cache-miss merge so a recovery can never grow the file past this.
  // A stripped row keeps its non-passing executions, so the run after it can still say
  // which failures are new, repeated or fixed.
  return nextHistory.slice(-HISTORY_LIMIT).map((run, index, all) => {
    if (index === all.length - 1) return run;
    const exceptions = exceptionsForRun(run);
    return { ...run, scenarios: [], ...(exceptions ? { exceptions } : {}) };
  });
}

function readLatestSavedRun(): RunSummary | undefined {
  const latestRun = readHistory()
    .filter((run) => run.total > 0)
    .at(-1);
  if (!latestRun) return undefined;

  return {
    ...latestRun,
    environmentFailed:
      latestRun.environmentFailed ??
      latestRun.scenarios.filter((scenario) => !['passed', 'skipped'].includes(scenario.status) && scenario.causeGroup === 'environment').length,
    scenarios: latestRun.scenarios.map((scenario) => ({
      ...scenario,
      browser: scenario.browser ?? 'chromium',
      feature: featureFromFile(scenario.file, scenario.title),
      causeGroup: scenario.causeGroup ?? (scenario.error ? classifyFailureCause(scenario.error) : undefined)
    }))
  };
}

// Trend only across full-regression runs. Comparing a focused local run against a
// complete one would inflate the healthy count and the clean streak, which is the one
// place this dashboard could overstate its own evidence.
export function summarizeTrend(history: RunSummary[]): TrendSummary {
  const comparable = history.filter((run) => run.scope === 'full-regression');
  const statuses = comparable.map((run) => assessRunHealth(run).status);

  let cleanStreak = 0;
  for (let index = comparable.length - 1; index >= 0; index -= 1) {
    if (comparable[index].total > 0 && comparable[index].failed === 0) {
      cleanStreak += 1;
    } else {
      break;
    }
  }

  return {
    current: statuses.at(-1),
    previous: statuses.length > 1 ? statuses.at(-2) : undefined,
    healthyRuns: statuses.filter((status) => status === 'healthy').length,
    cleanStreak,
    comparableRuns: comparable.length
  };
}
