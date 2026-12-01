# MegaVolt Browser QA and Accessibility Baseline

Date: 2026-12-01

## Current evidence
- The frontend CI workflow runs the Node test suite and production build.
- Existing tests cover utilities including charging timeline, CSV, sensitivity, and simulation-history behavior.
- Docker integration tests verify the frontend proxy and backend service flows.
- Browser interaction and accessibility checks have not yet been executed as part of CI.

## Proposed browser test scope
Add a Playwright suite after selectors and stable test fixtures are agreed:
1. Dashboard renders without runtime errors.
2. Navigation between primary sections.
3. EV creation and validation states.
4. Load-profile input and validation.
5. Optimization run and visible results.
6. Saved run history and compare scenarios.
7. Theme toggle and keyboard operation.
8. Responsive layout at phone, tablet and desktop widths.

## Accessibility baseline
Run axe-core against the main dashboard and key pages; triage findings rather than suppressing all failures:
- keyboard reachability and focus visibility
- semantic headings and landmarks
- accessible names for buttons and inputs
- color contrast
- form labels and error messaging
- reduced-motion preferences for animated background elements
- zoom and responsive layout

## Test execution policy
- Use synthetic test data only.
- Never run automated UI tests against production if the tests create, mutate, or delete production records.
- Prefer an isolated CI environment and deterministic seeded fixtures.
- Treat browser and accessibility coverage as pending until CI results are available.

## Acceptance criteria
- Playwright checks run in CI against a built application with isolated test data.
- Failures produce useful test artifacts (screenshots/logs) while avoiding secrets.
- axe-core findings are documented, prioritized, and tracked.
- Test suite does not use live hardware, production accounts, or real user data.
