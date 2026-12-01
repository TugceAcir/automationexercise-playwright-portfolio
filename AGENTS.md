# Agent Handoff

> These rules are owned and reviewed by [Tugce Acir](https://github.com/TugceAcir). Every constraint in this file was reviewed and accepted by a human tester before it was written down, and the ones that matter most are enforced mechanically rather than by convention — the architecture boundary in [ADR 0001](docs/adr/0001-environment-resilience-boundary.md) is enforced by the ESLint rule in `eslint.config.mjs`, and the coverage counts below are generated and verified by `npm run coverage:check`.

This repo is a Playwright + TypeScript UI automation portfolio for Automation Exercise. Read this file before changing tests, page objects, reports, or documentation.

## Project Priorities

- Keep the suite explainable to recruiters and QA leads, not only runnable.
- Preserve business-readable test names and tags.
- Prefer reliability and evidence over raw test count.
- Keep API testing isolated in `api-contract/`. Account-changing endpoints live in the lifecycle suite and touch nothing but accounts the package generated itself. It became automatic on 2026-09-24, after three clean manual dispatches; widening the blast radius further - a fixed account, anyone else's data, or writes from a pull request - needs its own approved plan before any code.

## Progress Tracking

Use the local-only `progress.md` file to make interrupted work resumable.

- At the start of every new task or continuation, read `progress.md` if it exists.
- Before doing task work, write the goal, plan, branch/repo state, and expected validation to `progress.md`.
- Update `progress.md` after meaningful milestones, edits, command results, failed commands, CI/PR events, blockers, approvals, and user decisions.
- Before stopping, record the current state, last successful command, last failed command when applicable, and the exact next command.
- Keep the newest/current job at the top and remove old completed jobs when they stop being useful.
- Do not commit `progress.md`; it is ignored by Git and is only for local handoff state.

## Documentation Ownership

Each document owns one job. Claims drift when the same fact is restated in several places and only some copies get updated, so state a fact where it is owned and link to it from everywhere else rather than repeating it.

| Document | Owns | Should not carry |
| --- | --- | --- |
| `README.md` | Reviewer path, project value, generated coverage snapshot, live evidence links, intentional scope | Detailed CI mechanics, the scoring formula, repeated AI positioning, static "latest run" prose |
| `AGENTS.md` | Agent rules, architecture constraints, generated coverage snapshot, the current verified-run citations | Recruiter-facing narrative duplicated from the README, superseded citations |
| `docs/evidence-log.md` | Superseded citations and milestone runs, one table row each | Routine clean runs, current status |
| `docs/test-strategy.md` | Scope, risk matrix, taxonomy, test-selection rationale, limitations | Volatile scenario totals, and any claim not backed by a scenario that exists |
| `docs/ai-testing-workflow.md` | Human ownership of QA decisions, and one corrected real case study | Repeated portfolio sales language |
| `docs/adr/` | The environment-resilience boundary only | General strategy or run-status material |

Two rules follow from this:

- **Counts are generated, never typed.** Two generators each own one pair of blocks in `README.md` and `AGENTS.md`, and neither touches the other's. The UI blocks (`<!-- coverage:... -->`, scenario/execution style) are written by the root `npm run coverage:counts` and verified by the root `npm run coverage:check`. The API blocks (`<!-- api-coverage:... -->`) are written by `npm run coverage:counts` inside `api-contract/` and verified by its `npm run coverage:check`, which counts from Playwright's `--list` because one API spec declares its tests in a loop. Do not hand-edit a scenario or execution total anywhere; if a number needs changing, the suite changed and the generator should produce it.
- **A number in prose needs a date.** Any figure that is not generated — a cited run, a screenshot's contents, a historical milestone — carries the date and commit it describes, so a reader can tell current evidence from a past state.

## Architecture Rules

- Page objects in `pages/` model page behavior and stable UI interactions.
- Specs in `tests/e2e/` describe business scenarios and assertions.
- Shared cross-flow actions live in `tests/support/test-actions.ts`.
- Fixtures in `fixtures/pages.fixture.ts` provide reusable page objects and automatic setup.
  - Specs use the fixture-injected page objects. Do not construct one by hand against the default `page` - the two forms are equivalent only while every fixture stays pure construction, so a hand-built instance would silently skip any setup a fixture later gains.
  - Shared helpers in `tests/support/` construct page objects manually, because a plain helper taking `page` has no fixture scope.
  - A separate `BrowserContext` also constructs manually: fixtures bind to the default `page`, so a restored or second page cannot be served by them.
- Test data factories in `test-data/` generate unique, rerunnable data.
- The business report entry point is `scripts/business-reporter.ts`; report engine code lives under `scripts/business-report/`.
- Accessibility specs run through `playwright.a11y.config.ts`; their reporter writes a separate summary consumed by the business dashboard without changing functional coverage totals.
- Dashboard publishing is gated by the `PUBLISH_DASHBOARD` repository variable. Set it to `true` only when the repo is public and Pages is enabled. While unset, full-regression runs stay green and skip publishing.
- `api-contract/` is an isolated API contract package with its own dependencies, config, reports and workflow (`.github/workflows/api-contract.yml`). The generated UI coverage figures below exclude it. UI code never imports from it, and its runtime never imports from the UI side; the only reads across are two test-only ones, the classifier parity test and the product-data cross-check (`@API013`, which confirms the IDs, names and prices in `test-data/products.ts` against the live catalog). Inside it, only `src/transport.ts` may send a request - it parses the body regardless of `Content-Type`, classifies environment versus contract failures, and retries once only a read marked retry-safe - and its ESLint config enforces that, as the root config enforces ADR 0001. Writes go through the transport's separate `sendWrite`, which never repeats a request and returns an explicit uncertain result when the answer is lost; `src/write-proof.ts` then proves the state with a read, never replays a create, and repeats an update or delete at most once, only after a read proves it did not land - the API counterpart of `actAndVerifyOutcome`. Tests live in two suites that never mix: `read` (`tests/api/`, every title tagged `@read`) and `lifecycle` (`tests/lifecycle/`, `@write`), selected by `npm run test:api` and `npm run test:lifecycle`; the count check fails a test whose tag does not match its suite. Live API runs start only after a successful full regression on `main` and run the read suite only, in the shared demo-site concurrency group; pull requests get offline checks only. The lifecycle suite runs as extra steps inside that same job, after the read suite and only on the automatic `workflow_run` trigger - so it adds no second entry to the shared queue, and a manual dispatch of the *read* suite can never start writing. It also keeps its own manual job for deliberate `suite: lifecycle` dispatches. It was promoted on 2026-09-24, only after three clean manual dispatches on three separate days. Every account it touches comes from `src/test-user.ts` and is written to `results/lifecycle/cleanup.json` *before* its create is sent, so an account created by a request whose answer was lost is still on record; teardown proves each one absent, and anything it cannot prove fails the run as an explicit leftover rather than passing quietly. `npm run cleanup:leftovers` is the manual recovery tool - never a CI step - which is a dry run unless given `--confirm` and refuses any address the package did not generate, since it derives each password from the address.

## Suite Map

| Suite | Purpose | Notes |
| --- | --- | --- |
| `auth.spec.ts` | Registration, login, logout, duplicate signup, validation, logged-in navigation state | Account cleanup is part of the tests that create users. |
| `home.spec.ts` | Home smoke, subscription, product discovery sections, scroll behavior, refresh/back behavior | Stateless tab-close/context-restart checks were removed as low value. |
| `products.spec.ts` | Product list, detail, search, brand switching, reviews, invalid detail routes, refresh/back behavior | Single-brand filter test was removed because brand switching covers it. |
| `category.spec.ts` | Category browsing and invalid category route | Small focused suite. |
| `cart.spec.ts` | Add/remove products, quantity, totals, subscription, cart after login, recommended items, cart persistence | Browser-context restore remains because cart state matters. |
| `checkout.spec.ts` | Registered and guest checkout flows, register/login during checkout, payment validation, addresses, invoice, checkout persistence | Browser-context restore remains because checkout state matters. |
| `contact.spec.ts` | Contact form with and without attachment, validation, long message | Browser-history draft restoration and stateless context checks were removed as low value. A page-refresh check went the same way: it asserted browser form-restore behavior the demo site does not own. |
| `navigation.spec.ts` | Static navigation targets and external tutorial link | Good place for top-level links that do not belong to feature suites. |
| `accessibility.spec.ts` | WCAG 2.1 A/AA scans plus Search button contrast and guest checkout keyboard checks | Chromium-only, informational CI with state-and-rule fingerprint baselines; excluded from the functional totals. |
| `api-contract/tests/api/*.spec.ts` | Read-only API contract: catalog, search, login check, account lookup, unsupported methods, and the cross-check that the UI suite's product test data still matches the live catalog (`@API###`, `@read`) | Separate package, non-browser project, own counts; never in the UI totals or the dashboard. |
| `api-contract/tests/lifecycle/*.spec.ts` | Account lifecycle on generated accounts: create/lookup/login/update/delete, duplicate registration, wrong-password delete and update (`@API1##`, `@write`) | Runs automatically after the read suite, following each clean full regression on `main`, and on deliberate `suite: lifecycle` dispatches. Writes to the public demo site, so every account is registered before creation and proven deleted in teardown. Never in the UI totals or the dashboard. |

## Extending Tests

Use this workflow for new or changed UI E2E coverage:

1. Identify the business behavior and risk.
2. Add or update a page object method for page-specific behavior.
3. Add shared orchestration to `tests/support/test-actions.ts` only when multiple suites need it.
4. Add the spec under the matching business suite in `tests/e2e/`.
5. Tag it with `@smoke`, `@regression`, `@negative`, `@edge`, or `@session`.
6. Run the focused spec first.
7. Run full validation when shared helpers, page objects, or config changed.

Page objects should answer: "What can a user do on this page?" Keep multi-page journeys, generated data, and cleanup decisions in support helpers or specs.

## Locator Rules

Use the most stable, readable locator available:

1. Accessible role/name locators for user-facing controls.
2. Stable app attributes such as `data-qa` when available.
3. Scoped CSS selectors when the public demo site lacks accessibility metadata.

Avoid brittle full-page CSS chains, positional selectors without a business reason, and invented selectors that were not verified against the running page.

## Reliability Rules

- Prefer Playwright locator auto-waiting and assertions.
- Do not hide meaningful UI failures behind direct route fallbacks.
- Keep transient demo-site recovery inside `pages/app-navigation.ts`; this boundary is documented in `docs/adr/0001-environment-resilience-boundary.md` and enforced by ESLint for page objects and support helpers.
- Use conservative workers by default because the target is a public demo site.
- Keep third-party route blocking narrow and intentional.
- When a test fails, classify it before fixing it: product, test, environment, or data.
- Read *which step* failed before diagnosing a red CI run. A failure at `Preflight public demo site` is the environment, at `Typecheck`/`Lint` it is the code, and at the suite step it is a test - three unrelated problems. If the suite step reads `skipped`, no test ran at all and nothing is broken. The demo site serves a bot-challenge page to runners occasionally; it is IP-based and transient, and a local preflight can pass at the same moment.

## Validation

For docs-only changes, run `git diff --check` and review links.

For code or test changes, run:

```bash
npm run typecheck
npm run lint
npm run coverage:check
npm run test:a11y
npm run test:cross-platform
npm run business-report
```

`coverage:check` is what keeps the generated coverage block below honest, and the CI quality gate runs it too - so adding or removing a scenario without regenerating the counts fails there rather than here.

For changes under `api-contract/`, or to the files its workflow watches, run its own gates from inside that folder:

```bash
cd api-contract
npm ci
npm run typecheck
npm run lint
npm run test:unit
npm run coverage:check
npm run test:api
```

The API workflow's offline pull-request job runs all of these except `test:api`, which sends live requests and so runs only after a successful full regression.

`npm run test:lifecycle` is deliberately not in that list. It creates and deletes real accounts on the public demo site, so it is run by hand - locally, or by dispatching the workflow with `suite: lifecycle` - and never as part of a routine gate. After any lifecycle run, check `results/lifecycle/cleanup.json` (or the job summary) for leftovers, and clear anything it reports with `npm run cleanup:leftovers -- --file results/lifecycle/cleanup.json --confirm`.

Use `npm run triage:failures` after failed Playwright runs to summarize failure evidence and separate likely public-demo environment failures from failures needing review. Run the full browser-scenario suite for shared helper, page object, workflow, or release-evidence changes.

### Local run hygiene

`business-report/history.json` is the project's only unrecoverable asset: it is gitignored, capped at 30 rows, and appended by **every** Playwright run through the reporter registered in `playwright.config.ts` - not only by `npm run business-report`. Each append evicts the oldest row, and an eviction cannot be recovered from git.

- **Never pass `--reporter` to the full suite.** It *overrides* the configured reporters rather than adding to them, so no `results.json` is written, no history row is appended, and `npm run triage:failures` then silently reads a **stale** file and reports "0 confirmed failures". A run that reports zero failures because it never wrote its results is the worst failure mode this repo has. Run it bare.
- **Never run `npm run business-report` straight after a suite.** It re-reads the same `results.json` and appends a duplicate row, evicting a real one for no new information. The same applies to regenerating it just to refresh a screenshot.
- `npm run test:a11y` is the only suite safe to run locally at will: `playwright.a11y.config.ts` does not register the business reporter, so it cannot touch history. A focused `--grep` run with `--reporter=line` is the one narrow exception to the rule above, because it is not the full suite.
- Keep the machine awake for a full run. A hibernation once killed one mid-flight and appended a junk row that had to be removed by hand.

### Dependency changes

- `@playwright/test` and `@axe-core/playwright` must move **together**. axe-core declares an open peer range on `playwright-core`, so npm resolves it independently and bumping one alone installs two copies, failing typecheck on incompatible `Page` types. Never paper over that with `@ts-ignore`.
- Run `npx playwright install` after any Playwright version change. Browser binaries are version-pinned, and a stale set fails every test in 2-3 ms with "Executable doesn't exist" - that is a launch error, not a broken suite.
- Reset `package-lock.json` from `main` before reinstalling when changing versions; npm does not reliably downgrade transitive packages, and stale resolutions produce confusing duplicate-package errors.

## Status

Keep this section current whenever the suite size, verified run, or next steps change.

- Target app: https://automationexercise.com/ (public demo site).
<!-- coverage:start -->
Last generated UI E2E suite snapshot: 71 scenarios. Cross-browser execution runs those scenarios across 3 browser projects for 213 browser-scenario executions.

| Business Area | Tests |
| --- | ---: |
| Authentication | 10 |
| Cart | 13 |
| Categories | 4 |
| Checkout | 12 |
| Support | 6 |
| Home Experience | 10 |
| Navigation | 3 |
| Product Discovery | 13 |
<!-- coverage:end -->
- Current UI citation, verified 2026-12-01: scheduled full-regression run [`43239256532`](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/runs/43239256532) on `545773b` (2026-11-12) read `207 passed (47.2m)` bare, with accessibility `5 passed (1.0m)`, and the whole log carries no `retry #` and no failure mark. Being scheduled, it published no dashboard row, so the summary line is its record. Both later regressions on `f2c1257` are deliberately not cited (`9 flaky` + `1 failed` on 2026-11-19, `1 flaky` on 2026-11-26); see the evidence log.
- Earlier citations, milestone runs and runs deliberately not cited are in [`docs/evidence-log.md`](docs/evidence-log.md).
<!-- api-coverage:start -->
Last generated API contract snapshot: 17 scenarios in two non-browser suites - 13 read-only, and 4 account-lifecycle scenarios that write only to generated accounts. These are not part of the UI browser-scenario totals.

| API Area | Tests |
| --- | ---: |
| Account Lifecycle | 4 |
| Account Lookup | 2 |
| Catalog | 3 |
| Login Check | 2 |
| Product Search | 3 |
| Unsupported Methods | 3 |
<!-- api-coverage:end -->
- Current API citation, verified 2026-12-01: automatic run [`43248120187`](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/runs/43248120187) on `545773b`, started by `workflow_run` after the UI citation above. Read suite `13 passed (4.5s)` bare, job summary `| 13 | 0 | 0 | 0 |`; lifecycle `4 passed (5.2s)` bare, job summary `| 4 | 0 | 0 | 0 |`; no `retry #` in the log. Step 14 `Run account lifecycle suite` concluded `success`, and the cleanup section reads `Run 0a62b61c-fef9-4134-b155-3d9e766f6a5a: 4 account(s) attempted, 4 deletion(s) proven, 0 leftover(s)`. It is the first bare CI evidence for `@API013`. API results are informational and never enter the dashboard.

#### Citation rules

- Cite only a bare run, read from its log as described in [Reading run evidence](docs/test-strategy.md#reading-run-evidence). A green conclusion alone does not establish a clean run.
- A citation names the commit whose run was verified, which normally is not `main`'s head: recording a citation is itself a commit. Do not "correct" it to a newer commit whose run has not been read.
- Write the summary lines out in full. Run logs expire about 90 days after the run, and a dashboard row rolls off after 30 further publishes (`HISTORY_LIMIT` in `scripts/business-report/history-recovery.ts`), so the quoted text becomes the only record.
- When a citation is superseded, add it to `docs/evidence-log.md` as one table row. Routine clean runs get no row; git history keeps the full original wording.
- When `AGENTS.md` is being edited anyway, re-cite the then-current run after actually reading its log.

#### Operations

- Evidence retention: since #35, Playwright report and raw-result uploads run on `!cancelled()` rather than `failure()`, so a flaky run keeps its trace instead of discarding it. Confirmed empirically on the green quality-gate run `34470099157`, which uploaded `playwright-report`, `accessibility-results` and `test-results` at 3-day retention despite nothing having failed - the behaviour `README.md` describes, on a run that passed.
- Successful full-regression runs on `main` publish `business-report/` to GitHub Pages when the `PUBLISH_DASHBOARD` repository variable is `true`. Publishing is attempted on pushes to `main` and manual dispatch only, never on the schedule.
- Pull requests to `main` (and manual dispatch) run the focused Ubuntu `@smoke|@session` gate with retries; full browser-scenario regression runs on pushes to `main`, the Thursday schedule, and manual dispatch.
- Branch protection on `main` is deliberately shaped, and two of its settings look loose but are not. The required check is **`Quality Gate and Smoke Session`**, matched by that exact string - renaming the job silently disables the gate. Never add the full-regression job, or any job that is conditionally skipped, to the required checks: a check that never runs on a healthy pull request deadlocks every pull request permanently. `required_approving_review_count: 0` and `enforce_admins: false` are set because a solo maintainer cannot approve their own pull request and would otherwise be locked out of merging anything. `strict: true` is on, so a branch must be current before merging.
- A weekly or manually dispatched compatibility workflow runs `@smoke|@session` on Windows and macOS with environment metadata recorded in the job log.
- Seven Chromium accessibility checks use stable `A11Y001`-`A11Y007` IDs - five axe page-state scans (`001`-`005`), Search button boundary contrast (`006`) and guest checkout dialog keyboard behavior (`007`) - and publish their informational WCAG 2.1 A/AA baseline status in the business dashboard. The `5 passed` accessibility lines in the citations above predate `006`/`007`.

### Next Work

- Keep CI, Pages, reviewer links, and `main` branch protection working before expanding scope.
- Re-cite after the `@AUTH010` / `@PROD013` / `@A11Y006`-`007` change merges: the current citations describe the 207-execution suite, and the generated block now reads 213. Cite the first bare full regression at the new size only after reading its log, as the citation rules above require.
- Finish guarding state-mutating clicks. #36 confirmed the add-to-cart, checkout, payment and account-creation paths, and the guest-checkout prompt was covered separately after run `34377839820`. Account deletion and logout are now guarded by `actAndVerifyOutcome` after both were observed failing in run `35213250293` (see ADR 0001). The "Continue" link that follows a confirmed deletion was a separate, still-bare click, and on 2026-09-20 it was observed failing on firefox in a local `RETRIES=0` full run: `@CHECKOUT012` reported `TimeoutError: locator.click` at `pages/AccountPage.ts`, on `waiting for scheduled navigations to finish`, in cleanup and after the deletion itself had been confirmed - so nothing leaked, but the run failed. It now goes through `AccountPage.continueFromConfirmation`, which wraps both confirmation pages' Continue links in `actAndExpectHealthyNavigation` exactly as the account-created path already did. Repeating that click is safe because it only navigates home; that is what separates it from the delete it follows. Credential rejection uses the shared navigation guard after an HTTP 503 on the login submission obscured the rejection assertion in a local Firefox run on 2026-11-23. Still unconfirmed and unproven either way: `CartPage.removeProduct`, `ContactPage.submitForm`, and `ProductDetailPage.submitReview` (the `@PROD008` review submission, which #42 moved out of the spec into the page object without guarding it). None of those has been observed flaking, so classify from evidence before changing any of them - `BasePage.submitSubscription` is the standing example of a bare click that is correct as written, because its handler emits no request.
- Known hole, accepted rather than closed: `coverage:check` verifies only the text between the `<!-- coverage:start -->` / `<!-- coverage:end -->` markers in `README.md` and `AGENTS.md` (`scripts/coverage-counts.ts:82-115`). Every typed total outside those markers, in any file, is unguarded - so nothing mechanically prevents scenario totals being typed back into `docs/test-strategy.md` or into README prose. The typed totals there were removed, and that file states its totals live in the generated tables - extending the checker was judged more surface area than the drift justifies.
- Consolidate remaining scenario-specific selectors through focused pull requests.
- API lifecycle: **done**. The suite is promoted, and both the manual safety bar and the first automatic run are recorded in `docs/evidence-log.md`. Nothing is outstanding on it. If it ever fails automatically, that is a loud environment failure by design: classify it, read the cleanup section for leftover emails, recover them with `npm run cleanup:leftovers`, and do not rerun blindly - especially after an uncertain create.
- API product-data cross-check: **done** as `@API013` in `api-contract/tests/api/catalog.spec.ts`. When the demo site changes a product the UI suite depends on, that one API test names the drifted record, so the browser failures it causes are classified as data and fixed in `test-data/products.ts`, not in the UI tests. An API check posted on pull requests was deliberately deferred on 2026-09-19: it would add live requests and queue contention on every PR push for little coverage the post-regression runs do not already give. The live API job stays in the shared concurrency group: a queued job there can cancel a pending one, which costs at most one API run that the next regression replaces, while a separate group would let API requests overlap browser tests.
- Use `npm run triage:failures` as the evidence source for future issue creation integrations.
