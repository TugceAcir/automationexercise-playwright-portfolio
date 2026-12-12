import type { PlaywrightResultStatus } from '../types/playwright-json';
import type { FailureCauseGroup } from '../../shared/demo-site-classification';
import type { ExecutionException } from './run-history';

export type ScenarioStatus = PlaywrightResultStatus;

export type ScenarioResult = {
  title: string;
  feature: string;
  status: ScenarioStatus;
  durationMs: number;
  attempts: number;
  tags: string[];
  browser: string;
  file?: string;
  error?: string;
  causeGroup?: FailureCauseGroup;
};

// A run covering every browser-scenario execution is comparable with other full runs.
// A focused local run is recorded but must not be trended against them.
export type RunScope = 'full-regression' | 'partial';

export type RunSummary = {
  id: string;
  generatedAt: string;
  total: number;
  passed: number;
  failed: number;
  environmentFailed: number;
  skipped: number;
  // Optional because history recorded before this field existed carries no flaky count.
  // `readHistory()` backfills those rows with `deriveFlakyCount()`, which recovers the
  // number exactly from counts already stored. A row it cannot vouch for keeps no flaky
  // count at all: "not recorded" and "none" are different claims and must not render alike.
  flaky?: number;
  // Failed `@smoke` scenarios not classified as environment. Optional because rows
  // written before it was recorded cannot know it: absent means unknown, never zero.
  smokeReviewFailed?: number;
  durationMs: number;
  // The retired 0-100 score. Still written so history stays readable by older report
  // code and a rollback; the report itself now shows the run status from `run-health.ts`.
  confidenceScore: number;
  // Optional because history recorded before this field existed has no scope;
  // `readHistory()` backfills those entries from `total`.
  scope?: RunScope;
  // Executions that were not a first-time pass, kept so the next run can report what
  // changed. Written when `appendHistory` strips a row's scenarios; absent on rows
  // stripped before it existed, which therefore cannot be compared against.
  exceptions?: ExecutionException[];
  scenarios: ScenarioResult[];
};

export function featureFromFile(file = '', title = ''): string {
  // Only the file name may decide the area. CI passes absolute paths, and matching the
  // whole of `/home/runner/...` would file every later area under Home Experience.
  const fileName = (normalizeFilePath(file).split('/').at(-1) ?? '').toLowerCase();
  const feature = featureFromSource(fileName) ?? featureFromSource(title.toLowerCase());

  if (feature) return feature;
  return 'General';
}

function featureFromSource(source: string): string | undefined {
  if (source.includes('auth')) return 'Authentication';
  if (source.includes('cart')) return 'Cart';
  if (source.includes('category')) return 'Category';
  if (source.includes('checkout')) return 'Checkout';
  if (source.includes('contact')) return 'Support';
  if (source.includes('home')) return 'Home Experience';
  if (source.includes('navigation')) return 'Navigation';
  if (source.includes('products')) return 'Product Discovery';
  return undefined;
}

export function cleanTitle(title: string): string {
  return title.replace(/@\w+/g, '').replace(/\s+/g, ' ').trim();
}

export function extractTags(title: string): string[] {
  return title.match(/@\w+/g) ?? [];
}

export function normalizeFilePath(file: string): string {
  return file.replaceAll('\\', '/');
}

export function scenarioIdForScenario(scenario: ScenarioResult): string | undefined {
  return scenario.tags.find(isScenarioIdTag)?.replace('@', '').toUpperCase();
}

export function isScenarioIdTag(tag: string): boolean {
  return /^@?[A-Z]{2,12}\d{3}$/i.test(tag);
}
