# PR #1 static review notes — 2026-12-01

This is a source-level review of selected PR patches as retrieved through GitHub. It is not a build, runtime, or security audit. The PR remains unmerged.

## Findings requiring resolution before integration

### 1. Frontend syntax blocker candidate
- The EnergyModels patch includes a literal escaped newline sequence at the end of the stale-threshold validation statement (shown as `...;\\n    run(...)` in the patch excerpt).
- Confirm in the checked-out file whether the backslash-n is literal source text; if so, remove it and run the frontend parser/build.
- This review did not execute a build.

### 2. Audit ledger bounded verification
- The patch validates the immediately preceding entry's payload hash and genesis link only when that predecessor is sequence 1.
- For a bounded verification starting at a later sequence, the predecessor's hash is checked against its payload but its own predecessor linkage is not recursively verified in the shown patch. This should be described as a limitation or addressed with a bounded proof strategy.
- Add tests for altered predecessor previous_hash, tampered entries further upstream, missing middle rows, and range-end gaps.

### 3. Authorization middleware path matching
- New operator-read restrictions are expressed through a fixed list of exact/prefix paths.
- Review every route and alias added/changed in this PR, and test authorization by role and site scope. Prefix matching alone does not establish that all sensitive read routes are covered.
- Existing API-level authorization and authentication-disabled behavior require regression tests.

### 4. Audit transaction and exception handling
- Domain mutations append ledger events in the same SQLAlchemy transaction in the shown endpoints, which is a useful atomicity direction.
- Test rollback behavior for event append failure, mutation failure, uniqueness races, and history pruning. Ensure failures do not leave the domain mutation committed without its ledger event.
- Verify that the middleware's now-disabled generic post-response audit branch cannot create misleading assumptions about coverage.

### 5. Scope and data boundaries
- Profile balance, topology hierarchy, and freshness summary are software-only models with synthetic/request-provided data. Do not present them as electrical simulation, live monitoring, device health, or hardware control.
- No external tamper anchor or general tenant-isolation guarantee is established by this patch review.

## Review disposition
- **Status:** review findings recorded; implementation not yet integrated.
- **Required:** resolve syntax concern, perform route/transaction tests, run frontend build and backend tests, and review CI results.
- **No merge or main-branch write is authorized by this note.
