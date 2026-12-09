import { classifyFailureCause } from '../../shared/demo-site-classification';
import { isScenarioIdTag, type RunSummary, type ScenarioResult } from './report-model';
import { scenarioStatusGroup } from './scoring';

// What history keeps per run so the next run can say what changed. Only the executions
// that were not a first-time pass are stored - a few records per run instead of all 213 -
// because everything else in a full run passed by definition. `appendHistory` strips the
// full scenario list from every row but the newest; this survives that.
export type ExecutionException = {
  // Scenario ID (`CART001`), or the scenario title when it has none.
  id: string;
  browser: string;
  status: 'failed' | 'flaky' | 'skipped';
  // Present only on failures classified as a demo-site outage.
  environment?: true;
};

export function executionKey(scenario: Pick<ScenarioResult, 'tags' | 'title' | 'browser'>): string {
  const id = scenario.tags.find(isScenarioIdTag)?.replace('@', '').toUpperCase() ?? scenario.title.split(' > ').at(-1) ?? scenario.title;
  return `${id}|${scenario.browser}`;
}

export function recordExceptions(scenarios: ScenarioResult[]): ExecutionException[] {
  return scenarios.flatMap((scenario): ExecutionException[] => {
    const group = scenarioStatusGroup(scenario);
    if (group === 'passed') return [];
    const id = executionKey(scenario).split('|')[0];
    const cause = scenario.causeGroup ?? (scenario.error ? classifyFailureCause(scenario.error) : undefined);
    return [{ id, browser: scenario.browser, status: group, ...(group === 'failed' && cause === 'environment' ? { environment: true as const } : {}) }];
  });
}

// A row recorded before `exceptions` existed can still be read while it keeps its
// scenarios (only the newest row does). Without either, the row cannot say what failed,
// and undefined keeps that "not recorded" rather than "nothing failed".
export function exceptionsForRun(run: Pick<RunSummary, 'exceptions' | 'scenarios'>): ExecutionException[] | undefined {
  if (run.exceptions) return run.exceptions;
  return run.scenarios?.length ? recordExceptions(run.scenarios) : undefined;
}

export type ChangeKind = 'new-failure' | 'repeated-failure' | 'fixed';

export type ExecutionChange = {
  kind: ChangeKind;
  key: string;
  scenario: ScenarioResult;
  environment: boolean;
};

export type RunComparison =
  | { state: 'compared'; previous: RunSummary; changes: ExecutionChange[] }
  | { state: 'unavailable'; reason: string };

// Compares this run with the full regression before it. Only full runs are compared,
// for the same reason only full runs are trended: a focused run's missing scenarios
// would read as "fixed".
export function compareWithPreviousRun(current: RunSummary, history: RunSummary[], scenarios: ScenarioResult[] = current.scenarios): RunComparison {
  if (current.scope !== 'full-regression') {
    return { state: 'unavailable', reason: 'Changes are compared between full regressions only, and this is a focused run.' };
  }

  const comparable = history.filter((run) => run.scope === 'full-regression' && run.id !== current.id && run.generatedAt < current.generatedAt);
  const previous = comparable.at(-1);
  if (!previous) {
    return { state: 'unavailable', reason: 'This is the first recorded full regression, so there is nothing to compare it with.' };
  }

  const previousExceptions = exceptionsForRun(previous);
  if (!previousExceptions) {
    return {
      state: 'unavailable',
      reason: 'The previous full regression was recorded before per-scenario results were kept, so changes start from the next full run.'
    };
  }

  const previousFailed = new Map(previousExceptions.filter((item) => item.status === 'failed').map((item) => [`${item.id}|${item.browser}`, item]));
  const changes: ExecutionChange[] = [];

  for (const scenario of scenarios) {
    const key = executionKey(scenario);
    const group = scenarioStatusGroup(scenario);
    const failedBefore = previousFailed.has(key);
    const environment = (scenario.causeGroup ?? (scenario.error ? classifyFailureCause(scenario.error) : undefined)) === 'environment';

    if (group === 'failed') {
      changes.push({ kind: failedBefore ? 'repeated-failure' : 'new-failure', key, scenario, environment });
    } else if (failedBefore && (group === 'passed' || group === 'flaky')) {
      changes.push({ kind: 'fixed', key, scenario, environment: previousFailed.get(key)?.environment === true });
    }
  }

  return { state: 'compared', previous, changes };
}

// Newest first, full regressions only.
export function recentFullRuns(history: RunSummary[], limit = 5): RunSummary[] {
  return history
    .filter((run) => run.scope === 'full-regression')
    .slice(-limit)
    .reverse();
}
