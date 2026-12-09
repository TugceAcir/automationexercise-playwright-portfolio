import type { RunSummary, ScenarioResult } from './report-model';

// The run's one status. It replaces the old 0-100 confidence score, whose fixed
// penalties did not scale with suite size, counted a failure twice, and let a demo-site
// outage lower what read as a quality score. Every input below is a count every history
// row already carries, so old rows are assessed with the same rules as new ones.
export type RunHealthStatus = 'healthy' | 'watch' | 'attention' | 'at-risk' | 'no-data';

export const RUN_HEALTH_LABEL: Record<RunHealthStatus, string> = {
  healthy: 'Healthy',
  watch: 'Watch',
  attention: 'Needs attention',
  'at-risk': 'At risk',
  'no-data': 'No executions recorded'
};

// Below this share of executions giving a verdict, the run cannot vouch for the suite.
export const MIN_VERIFIED_COVERAGE = 0.9;

export type RunHealth = {
  status: RunHealthStatus;
  label: string;
  // Executions that reached a verdict on the product: everything except demo-site
  // outages and skips. Every ratio below is undefined when its denominator is zero, so
  // a run that verified nothing reads "N/A", never 0% or 100%.
  conclusive: number;
  reviewFailed: number;
  // Undefined when the row cannot vouch for it (see `deriveFlakyCount`).
  flaky?: number;
  // Undefined for history rows written before it was recorded: unknown, not zero.
  smokeReviewFailed?: number;
  productPassRate?: number;
  verifiedCoverage?: number;
  flakeRate?: number;
};

type HealthInput = Pick<RunSummary, 'total' | 'failed' | 'environmentFailed' | 'skipped' | 'flaky' | 'smokeReviewFailed' | 'scenarios'>;

export function assessRunHealth(run: HealthInput): RunHealth {
  const environmentFailed = Math.max(0, run.environmentFailed ?? 0);
  const reviewFailed = Math.max(0, run.failed - environmentFailed);
  const conclusive = Math.max(0, run.total - environmentFailed - run.skipped);
  const productPassed = Math.max(0, run.total - run.failed - run.skipped);
  const smokeReviewFailed = run.smokeReviewFailed ?? (run.scenarios?.length ? countSmokeReviewFailures(run.scenarios) : undefined);

  const productPassRate = conclusive > 0 ? productPassed / conclusive : undefined;
  const verifiedCoverage = run.total > 0 ? conclusive / run.total : undefined;
  const flakeRate = conclusive > 0 && run.flaky !== undefined ? run.flaky / conclusive : undefined;

  const status = resolveStatus({
    total: run.total,
    reviewFailed,
    environmentFailed,
    skipped: run.skipped,
    flaky: run.flaky ?? 0,
    smokeReviewFailed: smokeReviewFailed ?? 0,
    verifiedCoverage: verifiedCoverage ?? 0
  });

  return {
    status,
    label: RUN_HEALTH_LABEL[status],
    conclusive,
    reviewFailed,
    flaky: run.flaky,
    smokeReviewFailed,
    productPassRate,
    verifiedCoverage,
    flakeRate
  };
}

function resolveStatus(counts: {
  total: number;
  reviewFailed: number;
  environmentFailed: number;
  skipped: number;
  flaky: number;
  smokeReviewFailed: number;
  verifiedCoverage: number;
}): RunHealthStatus {
  if (counts.total === 0) return 'no-data';
  if (counts.smokeReviewFailed > 0 || counts.verifiedCoverage < MIN_VERIFIED_COVERAGE) return 'at-risk';
  if (counts.reviewFailed > 0) return 'attention';
  // A retry-recovered pass is not a clean pass, so any exception at all is worth watching.
  if (counts.environmentFailed > 0 || counts.skipped > 0 || counts.flaky > 0) return 'watch';
  return 'healthy';
}

// A failed `@smoke` scenario not explained by the demo site means a core journey broke.
export function countSmokeReviewFailures(scenarios: ScenarioResult[]): number {
  return scenarios.filter(
    (scenario) =>
      !['passed', 'skipped'].includes(scenario.status) && scenario.causeGroup !== 'environment' && scenario.tags.includes('@smoke')
  ).length;
}

export function formatRate(rate: number | undefined): string {
  if (rate === undefined) return 'N/A';
  const percent = rate * 100;
  if (percent === 100 || percent === 0) return `${percent}%`;
  // Never round a non-perfect rate up to 100% or down to 0%.
  return `${Math.min(99.9, Math.max(0.1, Math.round(percent * 10) / 10)).toFixed(1).replace(/\.0$/, '')}%`;
}
