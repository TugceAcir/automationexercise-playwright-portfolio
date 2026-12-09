# Automation Exercise Playwright Portfolio

[![Full Regression And Business Report](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/workflows/full-regression.yml/badge.svg)](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/workflows/full-regression.yml)

## 30-Second Review

- Start here: [live business dashboard](https://TugceAcir.github.io/automationexercise-playwright-portfolio/) -> [latest full-regression workflow](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/workflows/full-regression.yml) -> [test strategy](docs/test-strategy.md). For implementation quality, read the [environment-resilience ADR](docs/adr/0001-environment-resilience-boundary.md) and one page object such as `pages/CartPage.ts`.
- This project shows manual QA judgment supported by AI-assisted automation: I chose the business risks, directed the implementation, reviewed the generated code, and validated the evidence against the live site ([how](docs/ai-testing-workflow.md)).
- The suite reports public-demo-site instability instead of hiding it, so recruiters and QA leads can separate product/test risks from environment noise.
- **Built in spare time.** The calendar span reflects availability, not effort: short evening and weekend sessions.

This repository is a UI test automation portfolio for [Automation Exercise](https://automationexercise.com/), with a separate API contract layer. It uses Playwright, TypeScript, page objects, generated test data, CI execution, technical reports, and a custom test dashboard that refreshes after every test run.

Maintained by [Tugce Acir](https://github.com/TugceAcir).

## Intentional Scope

What this project deliberately does and does not cover, so the evidence is read for what it is:

- **UI end-to-end first, with a separate API layer.** The browser-suite figures, the dashboard and its history describe the UI suite only. `api-contract/` is an isolated package with its own dependencies, reports and workflow; its scenarios are counted in their own table below and never mixed into UI totals. CI runs both of its suites only after a successful full regression, never alongside browser tests. The read suite sends read-only requests; the account-lifecycle suite follows it, or runs on demand, and works exclusively on throwaway accounts the package generates for itself: each one is recorded before it is created and proven deleted afterwards, and a deletion that cannot be proven fails the run instead of passing quietly.
- **The target is a public demo site**, not a controlled environment. It has real downtime, bot challenges and rate limits, so the suite classifies environment risk rather than hiding it, and runs with conservative parallelism.
- **Accessibility checks cover WCAG 2.1 A/AA risks.** The suite combines axe scans with focused Search button contrast and checkout dialog keyboard checks. Manual and assistive-technology testing remains necessary.
- **The dashboard is a confidence signal, not a release gate.** It reports what a run observed; deciding whether to ship is a human judgment with inputs this suite does not have.

## Why This Project Stands Out

- Page objects centralize established page behaviors, while shared helpers handle repeated cross-page flows. Some scenario-specific selectors remain in specs and are tracked for incremental consolidation.
- Generated users avoid shared credentials and make account, cart, and checkout flows safe to rerun.
- The strategy keeps meaningful UI failures visible instead of bypassing them with direct route fallbacks.
- Playwright traces, screenshots, videos, a triage summary, and HTML reports support technical debugging.
- A custom business report translates raw automation results into a run status, feature risk, and scenario evidence.
- API contract tests read the response body, not the HTTP status: this API answers `200` even when it refuses a request, so every check asserts `responseCode`, the exact message and a schema.

## Tech Stack

- Playwright Test
- TypeScript
- ESLint
- GitHub Actions
- GitHub Pages
- Custom HTML business reporter
- zod (API response schemas, in `api-contract/` only)

## Getting Started

Requires Node.js 22.x, as pinned in `.nvmrc` and `package.json` `engines`.

```bash
npm ci
npx playwright install chromium firefox webkit
npm run test:unit             # report tooling unit tests, no network, seconds
npm run test:cross-platform   # focused @smoke|@session gate, 3 engines, ~15 minutes
```

`npm ci` rather than `npm install`: it installs exactly the committed lockfile, which is what every CI workflow does, so a local run and a CI run agree.

`npm test` runs the **complete** suite headlessly in Chromium, Firefox and WebKit against the live public demo site (execution total in [Coverage](#coverage)). Start with the focused commands above when you only need to verify a specific flow. Regenerate the dashboard afterwards with `npm run business-report`, which writes `business-report/index.html`.

Optional configuration. Copy `.env.example` to `.env`, or export the variables in your shell - a shell variable takes precedence over the file, which is how CI supplies them:

```bash
BASE_URL=https://automationexercise.com
WORKERS=1
```

`fullyParallel` is enabled, but workers default to 1 locally and in CI: aggressive parallelism against a public demo site creates noisy failures.

## Useful Commands

```bash
npm test                 # Run all tests headlessly
npm run test:chromium    # Run all tests in Chromium only
npm run test:firefox     # Run all tests in Firefox only
npm run test:webkit      # Run all tests in WebKit only
npm run test:smoke       # Run smoke tests only
npm run test:cross-platform # Run the focused smoke and session compatibility set
npm run test:regression  # Run regression tests only
npm run test:a11y        # Run informational WCAG 2.1 A/AA checks in Chromium
npm run test:headed      # Debug in headed browser mode
npm run test:ui          # Use Playwright UI mode
npm run report           # Open Playwright technical HTML report
npm run report:server    # Start the local report server and open the report, with Run tests enabled
npm run business-report  # Regenerate the business dashboard from latest JSON results
npm run demo-site:preflight # Check the public demo site is reachable before a run
npm run triage:failures  # Summarize and classify failure evidence after a failed run
npm run coverage:counts  # Regenerate README and AGENTS scenario counts
npm run coverage:check   # Verify generated scenario counts are current
npm run test:unit        # Unit-test the report tooling (scoring, Gherkin, enrichment)
npm run typecheck        # Validate TypeScript
npm run lint             # Validate code style
```

The API contract layer is its own package, so its commands run from `api-contract/` after its own `npm ci`. It needs no browsers.

```bash
cd api-contract
npm ci
npm run test:unit        # Offline: transport, schemas, summary, counts, UI-classifier parity
npm run test:api         # Live, read-only requests to the public API; seconds, not minutes
npm run test:lifecycle   # Live writes: creates and deletes throwaway generated accounts; not a routine local gate
npm run cleanup:leftovers # Manual recovery; dry run unless given --confirm
npm run coverage:check   # Verify the generated API counts in README and AGENTS
```

## Coverage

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

API contract layer, counted separately:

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

The suite intentionally keeps one strong version of each behavior. Low-value duplicates, such as repeated tab-close checks on stateless public pages, are removed so the suite stays easier to explain and maintain.

## Reporting

After each run, Playwright creates two report layers:

- `playwright-report/`: technical report with traces and failure evidence.
- `business-report/index.html`: portfolio-facing report with two views — a concise **Business Report** (run status, product pass rate, verified coverage and flake rate, a full-regression exception trend with a plain-language interpretation, execution outcomes, a per-area status for each customer journey with what changed since the previous full run, the last five full runs, filterable "What to review" exceptions, and accessibility baseline) and a **Technical Report** (how the run status is decided, run history with new, repeated and fixed failures per browser execution, business-area and browser tables, slowest tests, WCAG 2.1 A/AA baseline details, filterable scenario evidence with Gherkin, CSV and PDF exports, and copyable commands). Running `npm run report:server` serves the report locally on `127.0.0.1` and enables launching selected or full UI, accessibility, and API suites directly from the **Run Tests** panel.

The report classifies failures matching the public demo site's known signatures - queue-full pages, transient `500`/`503`/`520` responses, blank bodies, navigation timeouts - as environment risk rather than hiding them: they lower verified coverage, not the product pass rate. The trend is built from full-regression runs only. For a failed run, `npm run triage:failures` (also posted to the GitHub job summary) separates those from failures needing review.

How the run status is decided, and why focused runs are kept out of the trend, is in the [test strategy](docs/test-strategy.md#reporting-strategy).

## Business Dashboard Preview

The dashboard is published from successful `main` runs when dashboard publishing is enabled (see the `PUBLISH_DASHBOARD` variable in [AGENTS.md](AGENTS.md)):

- [Open the business dashboard](https://TugceAcir.github.io/automationexercise-playwright-portfolio/)

![Business dashboard preview](docs/assets/business-dashboard.png)

The screenshot is a **layout preview**, captured on 2026-12-09 from a local full-regression snapshot recorded on 2026-12-09 (207/213 passed first time, 6 failed - 5 environment-classified and 1 requiring triage - with 7/7 accessibility baseline checks passed, based on `28bfb2c`). It is a static image, so it falls behind as later runs publish: the live GitHub Pages dashboard and `business-report/index.html` remain the source of truth for current results, and the generated coverage table above carries the current suite size.

## CI/CD

GitHub Actions separates merge confidence from full regression evidence:

- **Pull requests** run typecheck, lint, unit tests, coverage freshness, the accessibility scans, and the focused `@smoke|@session` gate across Chromium, Firefox, and WebKit.
- **[Full regression](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/workflows/full-regression.yml)** runs every scenario in all three engines on pushes to `main`, a Thursday schedule, and manual dispatch. Pushes and manual dispatches also publish the business dashboard to GitHub Pages; scheduled runs produce evidence without republishing.
- **[API contract tests](https://github.com/TugceAcir/automationexercise-playwright-portfolio/actions/workflows/api-contract.yml)** start only after a successful full regression, so API requests never overlap browser tests. Pull requests that touch the package get offline checks only.
- **Windows and macOS** run the focused `@smoke|@session` set every Monday and on manual dispatch.

Every live-site workflow shares one concurrency group, so pull-request, regression, and API runs never hit the public demo site at the same time. Traces and reports are uploaded on every run that was not cancelled, not only on failure: a run whose scenarios all recovered on retry exits 0, and that is the run whose trace is most needed.

The mechanics - retention, publishing conditions, branch protection - are in the [test strategy](docs/test-strategy.md#quality-gates) and [AGENTS.md](AGENTS.md#status).

## Extending And Debugging

- [Agent handoff](AGENTS.md) - architecture rules, suite map, current status, and next priorities
- [Test strategy](docs/test-strategy.md)
- [Environment resilience ADR](docs/adr/0001-environment-resilience-boundary.md)
- [Evidence log](docs/evidence-log.md) - milestone CI runs and why each was or was not cited
- [AI-assisted testing workflow](docs/ai-testing-workflow.md)
- [Contributing workflow](CONTRIBUTING.md)

## License

MIT - see [LICENSE](LICENSE).
