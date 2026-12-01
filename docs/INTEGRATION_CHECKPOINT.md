# MegaVolt integration checkpoint — 2026-12-01

## Branch
- Integration branch: `megavolt-integration-force-push`
- Starting point: latest observed `main` commit `fb5d14b96bdac36ec7b32592bad1d140ecebd742`
- This branch is a non-destructive staging branch. Main was not rewritten.

## Pending upstream integration
Pull request #1 (`feature/audit-ledger-hardening`) is open, draft, and not mergeable at this checkpoint. It contains 111 commits and 43 changed files (latest observed head: `6cd9c2ea3d07be341bab0eea78448a42ecbf9cdc`). It is not merged here.

Review signals from the available patch:
- The PR introduces the audit-ledger verifier, profile-balance model, sample-monitoring freshness summary, topology validation, and UI integration.
- The patch contains broad API authorization and audit transaction changes that require focused review and regression testing.
- The EnergyModels UI patch excerpt includes a suspicious escaped newline in a JavaScript statement; the patch must be applied and parsed/build-tested before integration.
- The bounded audit-verification behavior, predecessor-chain assumptions, authorization regressions, and transaction atomicity need tests.
- The energy model is profile arithmetic only; it does not simulate electrical dynamics, state-of-charge, inverter/protection limits, or physical controls.

## Validation state
- No local checkout or test runtime was available during this API-based checkpoint.
- No test or CI success is inferred.
- Do not merge or force-update main until the changes have been applied to a working checkout, reviewed, and tested.

## Safe next steps
1. Obtain a working checkout of this branch.
2. Apply/reconcile the PR changes and the separate feature ZIP patch against current main.
3. Preserve the registration feature and its current history.
4. Review authorization, audit transactionality, schema/API changes, and frontend state.
5. Run frontend tests/build, backend tests against PostgreSQL, and Docker integration.
6. Publish validated commits to this staging branch, then decide on promotion.


## Integration execution queue (updated 2026-12-01)

The following queue prioritizes reviewability over rapid merging:

1. **Establish reproducible validation:** obtain a clean checkout, install dependencies using lockfiles, and record toolchain versions.
2. **Baseline:** run existing backend, frontend, and documentation checks before applying candidate patches; capture failures separately from new failures.
3. **Audit ledger review:** test sequence gaps, malformed entries, predecessor links, genesis handling, truncated/bounded verification, tampering, and transaction rollback. Keep conclusions limited to what tests demonstrate; no external anchoring or general tenant-isolation claim.
4. **Authorization regression:** test each affected route against allowed and disallowed roles and site scopes; include unauthenticated requests and mutations.
5. **Energy Models UI:** inspect the actual diff and validate the UI using synthetic profiles only. Avoid instructions or claims for physical commissioning or control.
6. **Feature ZIP reconciliation:** apply cost/tariff, emissions, solar-profile, admin-management, and related changes individually; preserve contributor registration changes and resolve conflicts by review rather than wholesale replacement.
7. **Verification:** run the relevant backend/frontend/docs checks and the available CI; record exact commands and results.
8. **Promotion review:** prepare a concise change summary and unresolved-risk list. Main remains untouched until this gate is met.

**Status:** this queue is planning documentation, not evidence that the listed implementation or validation has occurred. PR #2's landing-page desktop Contact navigation contained a literal escaped newline; it was corrected on `2026-12-01` in commit `06e3db980dc9dd9eb89c7e16e032e8361513113d`. The PR remains unmerged and its mergeability is still false.
