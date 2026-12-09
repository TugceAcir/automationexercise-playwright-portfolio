# Test Strategy

## Objective

Prove that high-value ecommerce journeys on Automation Exercise can be automated with maintainable Playwright TypeScript code and business-readable reporting.

The risks were selected by manual QA judgment; AI accelerated implementation under human review ([how](ai-testing-workflow.md)).

## Scope

The portfolio's primary scope is UI E2E flows, and every risk, total and dashboard figure in this document describes that suite.

API testing was deliberately held back until the UI suite was operated like a real quality system: protected by CI, readable in business terms, and connected to defect triage. It was then added as a separate layer in `api-contract/`, with its own package, workflow and generated counts, so it cannot change the UI evidence:

- **Read suite:** catalog, search, login-check, account-lookup and unsupported-method contracts, plus a one-way check that the product records the UI tests depend on still match the live catalog - so a site-side data change is reported once, as data, rather than as scattered browser failures.
- **Lifecycle suite:** create, update and delete, confined to throwaway accounts the package generates. Every account is recorded before its request is sent and proven deleted afterwards. It ran unattended only after three clean manual runs on separate days.

Contracts are asserted from the response body, because this API answers HTTP 200 even when it refuses a request. Commands and current evidence are in [README.md](../README.md) and [AGENTS.md](../AGENTS.md).

## Design Principles

- Write tests in business language and hide UI mechanics in page objects.
- Generate unique user data for account and checkout flows.
- Keep browser execution headless by default.
- Capture traces, screenshots, and videos only when they add debugging value.
- Prefer accessible locators and stable app attributes; use scoped CSS selectors when the demo site has limited accessibility metadata.
- Clean up created accounts during the test flow where supported by the application.

## Automation Architecture

The framework separates responsibilities so tests stay readable as coverage grows:

- Specs describe business scenarios, tags, and scenario-level assertions.
- Page objects model what a user can do or verify on a specific page.
- Shared helpers handle repeated cross-flow setup such as registration, login, account cleanup, cart seeding, and HTML5 validation checks.
- Fixtures provide reusable page object instances and narrow automatic setup.
- Test data factories create unique data so account and checkout tests can be rerun safely.

Cross-page orchestration should not drift into page objects. If a flow spans multiple pages and more than one suite needs it, move it to a shared helper.

Environment resilience has one boundary: `pages/app-navigation.ts`. Confirmed transient public-demo-site failures may be retried there, while page objects and shared support helpers must keep user actions honest. See [ADR 0001](adr/0001-environment-resilience-boundary.md).

## Locator Strategy

Locator choice is part of reliability. Prefer this order:

1. Accessible role/name locators for controls and user-visible actions.
2. Stable app attributes such as `data-qa` when the site provides them.
3. Scoped CSS selectors inside meaningful page sections when accessibility metadata is limited.

Avoid brittle full DOM chains, unscoped indexes, and selectors copied from DevTools without checking whether they express user intent. When scoped CSS is unavoidable, pair it with a visible assertion that proves the page state.

## Quality Gates

`main` is protected, and even solo work goes through short-lived branches and pull requests that state the user risk, changed coverage and validation evidence. The required pull-request check (Ubuntu) runs typecheck, ESLint, report-tooling unit tests, coverage freshness, the informational accessibility checks, and the focused `@smoke|@session` gate in Chromium, Firefox and WebKit.

Full regression runs the complete browser-scenario suite on pushes to `main`, a weekly schedule, and manual dispatch; pushes and manual dispatches also publish the business dashboard when the `PUBLISH_DASHBOARD` repository variable is `true`. A weekly Windows/macOS workflow runs the focused set without tripling public-site traffic on every change. All live-site workflows share one concurrency group, so they never hit the demo site at the same time.

## Test Taxonomy

Tags describe the role of each scenario:

| Tag | Purpose |
| --- | --- |
| `@smoke` | Fast confidence that a core journey is alive. |
| `@regression` | Deeper coverage for important ecommerce behavior. |
| `@negative` | Validation, blocked actions, and failure behavior. |
| `@edge` | Boundary or less common but meaningful user behavior. |
| `@session` | Refresh, browser-back, and state persistence behavior. |

## Accessibility Testing

The project runs axe scans in Chromium on home, product listing/search results, product detail, a populated cart, and authenticated checkout. It also measures the Search button boundary against its background and checks keyboard focus and Escape dismissal in the guest checkout dialog. Run these checks with `npm run test:a11y`. The accessibility suite has its own results and coverage totals.

The scans use axe and explicitly target WCAG 2.1 Level A and AA rules through the `wcag2a`, `wcag2aa`, `wcag21a`, and `wcag21aa` tags. Axe is an automated accessibility rules engine. It finds programmatically detectable problems such as missing accessible names, invalid ARIA, structural issues, and some color-contrast failures, but it does not establish complete WCAG conformance.

Each known finding is fingerprinted by page state and rule or check ID. A rule already documented on home is therefore still a regression if it first appears on cart. New fingerprints fail their check and include evidence. Removed fingerprints produce a warning for baseline review. On 2026-11-23, the public demo showed a Search button boundary below 3:1 and missing focus entry, Escape dismissal, and focus restoration in the guest checkout dialog. The targeted tests record these findings in `tests/accessibility/accessibility-baseline.ts` and attach the observed results. Changing the baseline requires review with evidence and a written rationale.

The suite reuses normal UI setup for stateful pages and blocks known advertising traffic. If consecutive scans differ, third-party iframe leakage is the first condition to verify. The CI job is informational by design and cannot block the functional workflow or Pages deployment because this repository does not own the target application.

Accessibility checks use stable `@A11Y` case IDs. `@accessibility` identifies the coverage area, `@wcag21aa` declares WCAG 2.1 Level A/AA scope, and `@regression` describes fingerprint regression detection.

The accessibility reporter writes a machine-readable summary for the business dashboard. That panel remains separate from functional pass rate, business-area results, the run status, and the coverage totals. Known baseline rule IDs are displayed honestly as existing findings rather than being presented as zero violations.

Because the scans are a separate suite, they must run before the business report is generated or the summary does not exist yet. Both CI workflows therefore run `npm run test:a11y` ahead of the functional suite, and both treat it as informational: a baseline regression on the externally owned demo site is recorded in the panel but does not fail the workflow or block dashboard publishing. When the scans have not run, the panel states that results are unavailable rather than implying a clean baseline — so a locally generated report shows an empty panel unless `npm run test:a11y` ran first.

Keyboard behavior is automated only for the guest checkout dialog. Manual review remains necessary for keyboard-only operation elsewhere, visible and logical focus order, keyboard traps, screen-reader flow, meaningful alternative-text quality, and understandable labels and error messages. Automated results are evidence of regression coverage, not a claim of accessibility certification.

## Coverage Matrix

This matrix summarizes the distinct risks covered by the UI suite; the current scenario and execution totals are generated into the coverage tables in [README.md](../README.md) and [AGENTS.md](../AGENTS.md). "Positive" groups the successful journeys tagged as smoke or regression; the other columns follow the suite taxonomy above. Detailed scenario IDs and expected results remain in the generated business report and Gherkin export.

| Area | Positive paths | Negative paths | Edge cases | Session and resilience |
| --- | --- | --- | --- | --- |
| Authentication | Register and delete account; logout and login again | Invalid login, including an incorrect password with punctuation; required login fields; invalid signup email; duplicate email | Names containing spaces and punctuation | Refresh preserves logout; refresh and browser-back preserve login |
| Cart | Add and remove products; selected quantity; price and line total; cart after login; subscription | Empty cart hides checkout | Remove last item; add the same item twice; recommended item | Refresh, browser-back, and browser-context restart preserve cart |
| Checkout | Registered, register-during-checkout, and login-before-checkout paths; multiple-product review and order total; address match; order placement; invoice | Guest checkout prompt; required payment fields | Long order comment | Refresh, browser-back, and browser-context restart preserve checkout |
| Product discovery | Product list and details; exact search; keyboard search; search-to-detail; brand switching; review submission | Recovery from a no-result search; invalid product route; required and valid review email | Partial search | Refresh and browser-back preserve a healthy product journey |
| Home experience | Core navigation; product discovery sections; subscription | Required and valid subscription email | Plus-address subscription; scroll controls | Refresh and browser-back return a healthy home page |
| Customer support | Contact submission; attachment selection | Required and valid contact email | Long message with punctuation | Browser-back leaves the form usable |
| Categories | Women, men, and kids category browsing | Invalid category route | Nested kids category | Not stateful; session checks are intentionally omitted |
| Navigation | Test Cases and API Testing pages | Not applicable to static links | External tutorial destination | Not stateful; session checks are intentionally omitted |

The blank negative and session areas for static navigation are deliberate, not missing coverage. New cases should be added only when they represent a distinct stakeholder risk rather than filling a matrix cell.

### Scenario ID continuity

Scenario IDs are stable reporting contracts. They are referenced by the dashboard history, the Gherkin export, rerun commands, CI evidence and review discussions, so a removed ID is retired rather than reused, and the remaining IDs are never renumbered to close the gap. Shifting them would silently change what an archived run's evidence refers to.

`@CONTACT006` is the one such gap today. It asserted that a refresh clears the contact form — browser form-restoration behaviour rather than anything the application owns or promises — so it was measuring the browser, not the site. Removing it raised the suite's signal rather than dropping meaningful coverage, and browser-back usability for the same form is still covered by `@CONTACT007`. Customer support therefore holds one fewer scenario than its highest ID, `007`, would suggest — the gap is the retirement, not a missing test.

## Auth State Strategy

The suite intentionally separates auth lifecycle tests from tests that merely need an authenticated customer.

Current account-heavy flows create fresh users because registration data, cart state, checkout addresses, and cleanup are part of the evidence. A shared `storageState` user would be considered only for future tests that need a generic logged-in customer without validating registration, login, address, or cleanup behavior.

This avoids a common automation trap: speeding up tests by hiding the very account state the test is supposed to prove.

## Risk Management

The target is a public demo website, so network latency, third-party consent surfaces, and occasional availability issues can affect stability. The framework mitigates this with centralized navigation resilience, retries in CI, explicit waits through Playwright assertions, isolated browser contexts, and diagnostic artifacts.

Retries are diagnostic support, not a way to hide weak tests. Retry-recovered scenarios are surfaced as flaky in the business report. If a test is repeatedly flaky, it should be reviewed for locator quality, timing assumptions, third-party noise, test data dependency, and whether it is proving a valuable risk.

Retries also respect action safety: idempotent actions such as login may be repeated after a confirmed transient failure, while an answered signup, account creation or payment is never repeated. A click that produced no request, or whose request went unanswered, is retried once only after the page proves its outcome did not land. The exact rules, and the limit that remains, are in [ADR 0001](adr/0001-environment-resilience-boundary.md).

Cleanup receives the generated user's credentials so an expired session can be restored before deletion. Browser-history scenarios assert portable application behavior: a restored form must be healthy and usable, while preservation of an unsaved draft is left to browser history policy.

Cross-browser failures are classified before fixes are made. A Firefox or WebKit failure may reveal a real product compatibility issue, a test assumption that only worked in Chromium, an environment issue on the public demo site, or a data/cleanup problem.

## Failure Triage Model

A failing automated test should be classified before action is taken:

| Classification | Meaning |
| --- | --- |
| Product defect | The application behavior is wrong from a user or business perspective. |
| Test defect | The automation no longer represents the intended user behavior. |
| Environment issue | The public demo site, network, ads, or infrastructure affected execution. |
| Data issue | The failure depends on account state, generated data, or cleanup behavior. |

The goal is to turn failure into useful information quickly: what broke, who cares, how severe it is, and what evidence supports the conclusion.

## Debugging Runbook

Start with the smallest useful reproduction:

```bash
npx playwright test tests/e2e/cart.spec.ts -g "test title"
```

If the failure is visual or timing-sensitive, rerun headed:

```bash
npx playwright test tests/e2e/cart.spec.ts -g "test title" --headed
```

Then open the technical report and inspect the evidence in order:

```bash
npm run report
```

1. Error message and failing assertion.
2. Trace timeline.
3. Screenshot.
4. Video.
5. Network or navigation timing if the failure looks environmental.

Generate the concise failure summary after failed Playwright runs:

```bash
npm run triage:failures
```

Before closing a failure, run the focused test and then the affected suite. For shared helper or page object changes, run the full suite.

## Automation Review Rubric

Every new or changed test should answer these questions:

- Does it prove a distinct user or business risk?
- Would a stakeholder care if this failed?
- Is the assertion specific enough to diagnose the failure?
- Is the selector strategy stable and readable?
- Does the test avoid unnecessary duplication?
- Does it clean up data when the application allows it?
- Can the failure be explained through traces, screenshots, videos, or the business report?

## Reporting Strategy

The Playwright HTML report is the technical source of truth. The custom report separates a stakeholder-facing **Business Report** (risk signal, key metrics, full-regression trend with a plain-language interpretation, execution outcomes, a per-area status for each customer journey with what changed since the previous full run, the last five full runs, review queue, and accessibility baseline) from a **Technical Report** (how the run status is decided, a run-history table with per-execution changes, business-area and browser breakdowns, slowest tests, WCAG 2.1 A/AA table, filterable scenario evidence with Gherkin/CSV/PDF exports, and optional local suite launching) inside a single self-contained HTML artifact refreshed after every run.

Each run gets one **status** instead of a score. The first rule that matches wins:

| Status | Rule |
| --- | --- |
| At risk | A `@smoke` scenario failed for a reason other than the demo site, or under 90% of executions reached a verdict |
| Needs attention | Any failure needing review |
| Watch | Any demo-site outage, skip, or retry-recovered pass |
| Healthy | None of the above |

Three ratios sit beside it, all over executions that reached a *verdict* (everything except demo-site outages and skips): **product pass rate** (passed first time or on retry / verdicts), **verified coverage** (verdicts / all executions) and **flake rate** (passed only on retry / verdicts). A ratio with no verdicts reads N/A, never 0% or 100%. The status is a triage signal, not a release guarantee.

This replaced a 0-100 confidence score - first-attempt pass rate minus 12 points per failure needing review and 4 per outage or skip - for three reasons: fixed penalties did not scale with suite size, a failure was counted twice (in the rate and as a penalty), and a demo-site outage lowered what read as a quality score. The status is computed from counts every history row already records, so all recorded runs are judged by the same rules and nothing in `history.json` was migrated. The old score is still written to each row so older report code can read the file. Smoke failures are recorded from that change on (`smokeReviewFailed`); older rows leave it absent, which reads as unknown, never as zero.

The trend compares **full-regression runs only** — those covering the complete browser-scenario count. Focused runs, such as a single-scenario rerun or a tagged subset, are still recorded in `business-report/history.json` but are excluded from the trend, and the dashboard states how many comparable runs the trend is built from. Without that filter a 1-scenario run would sit beside a complete run and inflate both the healthy-run count and the reliability streak. The chart draws one bar per full run, stacking what kept it from being clean (failures needing review, demo-site outages, retry-recovered passes, skips): pass rates on this suite sit between 97% and 100%, so a rate line would be flat while the exception counts show what actually changed.

**Run history.** Both views compare the current full regression with the full regression before it, per browser execution: *new failures*, *failed again* and *fixed*. Focused runs are never compared, because their missing scenarios would read as fixed. To make that possible without keeping all 213 results per run, each history row keeps an `exceptions` list of the executions that were not a first-time pass, written when `appendHistory` strips the row's scenarios. Rows stripped before that field existed cannot say what failed, so the report states that changes start from the next full run rather than showing "no change". Re-rendering with `--from-history` adds nothing to old rows, so it still leaves `history.json` byte-identical.

The reliability streak on the dashboard counts consecutive full-regression runs with **zero failed scenarios**. It is deliberately not labelled a "clean run" count: Playwright reports a retry-recovered scenario as `flaky`, not `failed`, so such a run advances the streak without being fully clean. The dashboard labels it "Zero-failure streak", explains the distinction in the trend's "Trend interpretation" section, and shows the run's flaky count separately as "Passed on retry" under execution outcomes. Older history rows get a flaky count only when it can be derived from their recorded passed/failed/skipped totals - never an assumed zero. Making the streak itself flaky-aware would change a published claim and is a separate decision.

### Reading run evidence

A run is recorded as clean evidence only after its log is read; the workflow's green tick is not enough. The same rules apply to every citation in `AGENTS.md` and [the evidence log](evidence-log.md):

- **Read the suite summary line, not the conclusion.** A run whose scenarios all recovered on retry is reported `flaky` and still exits 0. A clean run's line, such as `213 passed (44.3m)` from the 2026-12-01 full regression on `8c8ce6e`, has no trailing `flaky`, `failed` or `skipped` clause, and the log contains no `retry #`. A run with any flaky result is not cited, even when the cause is classified as environment.
- **Write coverage needs the step list.** A run that skipped the lifecycle step looks identical in its summary to one that ran it and passed. Only the job's step list, showing `Run account lifecycle suite` concluded `success`, distinguishes "ran and passed" from "never ran".
- **The cleanup record must belong to the run.** The job summary prints cleanup totals only when the strict reader in `api-contract/src/cleanup-evidence.ts` accepts the record as this run's own. Otherwise it names the run the record belongs to.
- **Different claims need different runs.** Write coverage was promoted only after three clean manual dispatches on separate days, which proved the suite is safe, and then one automatic run, which proved the wiring works.

The target application is an externally owned public demo site. Run stability can vary with site availability, Cloudflare/bot-protection behavior, origin load, and regional timing. Failures should be classified from artifacts and timestamps before being treated as framework regressions; a retry-recovered run is reported as flaky, not fully clean. `npm run triage:failures` exists to make that classification from evidence rather than from assumption.

The current dashboard risk indicator starts from the first-attempt pass rate (a retry-recovered execution does not count as passed), then subtracts 12 points for each failure needing review, 4 points for each environment-classified public-demo failure, and 4 points for each skipped scenario. It is intentionally transparent and easy to explain, but it should be treated as a triage signal rather than a release guarantee. A future scoring model should move toward weighted risk by scenario criticality, flaky status, skipped coverage, and browser coverage.

Cross-browser reporting is intentionally counted as browser-scenario executions: every scenario runs in Chromium, Firefox, and WebKit, so the suite produces three report rows per scenario. The current totals are generated into the coverage tables in README.md and AGENTS.md rather than restated here, so they cannot drift. This makes browser-specific risk visible instead of hiding it behind a single collapsed scenario: the report's scenario evidence collapses a scenario into one row only when it passed on the first attempt in every browser, and every failed, retried or skipped execution keeps its own browser row.

Parallel execution is allowed by config, but worker defaults stay conservative for the public demo site: 1 worker locally and CI workflows override heavy public-site gates to 1 worker. Retries default to 0 locally and 2 in CI unless `RETRIES` overrides the value. The small worker count matters more because the full suite exercises three browser engines against a site this repository does not control.

Every CI workflow runs `npm run demo-site:preflight` before the suite, so an unreachable or bot-challenged demo site stops the run before a single test executes. A preflight stop is an environment outcome, not a suite result: the test step is skipped, so nothing failed and nothing was retried into passing. The preflight sends ordinary browser headers, since a headerless request is more likely to be challenged than the browsers it protects.

On a bot challenge the preflight still fails, but first makes one more request from the same runner and records whether the challenge cleared. Recovery has so far only been seen after a rerun landed on a different runner IP; the probe measures whether an in-place retry would help, so that decision is made from evidence.

Cross-platform compatibility uses a targeted matrix rather than a full three-OS suite on every push. Windows and macOS run `@smoke|@session` with one worker and one diagnostic retry on a weekly schedule or manual dispatch. Each E2E job records its OS, architecture, Node version, Playwright version, worker count, retry count, commit, and base URL so local and CI evidence can be compared accurately.

## Defect Workflow And Issue Integration

The repository includes a failure-triage foundation through `npm run triage:failures`. It reads the Playwright JSON report and writes `test-results/failure-triage.json` plus `test-results/failure-triage.md`, summarizing failed scenarios by suite, tag, error, retry status, likely environment classification, and available evidence.

That evidence includes how many HTTP 5xx responses the demo site returned during each failed test, counted across all of its attempts by an automatic fixture. The count is evidence only: classification still comes from the error the test raised, so server errors seen during a failure that does not match a known outage signature leave it as "needs review". In CI, every Playwright workflow puts the triage on the run's job summary, and the script adds one annotation to the run page: a warning when every failure matched a known demo-site outage signature, an error naming the tests when any did not. A reader can then tell a site outage from a code failure without downloading artifacts, which expire after three days.

Future Jira or GitHub Issues automation should use that triage output as the evidence source, but ticket creation should remain opt-in and controlled. It should avoid duplicates, skip cancelled runs, include CI/report links, and preserve the automated environment-vs-review split while leaving product, test, and data classification to human triage.

Until that integration exists, issue creation should be described as a roadmap item rather than current behavior.
