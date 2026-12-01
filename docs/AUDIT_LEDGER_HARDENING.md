# MegaVolt Audit Ledger Hardening Notes

## Scope of this change
This branch hardens bounded ledger verification by checking the selected range's immediate predecessor payload against its stored hash, and rejects an explicitly requested range that contains no records.

## Limitations that remain
- This hash chain is not externally anchored; a privileged actor able to rewrite the database and chain can rewrite history.
- Verifying a bounded range does not verify all earlier records.
- A silent deletion of the final record cannot be proven without an independently retained expected tail/checkpoint.
- Ledger event emission is not yet established as atomic with every operational mutation.
- Scope-key authorization and multi-tenant isolation are not yet implemented as a general model.

## Mutation-event coverage (incremental)
The API middleware now attempts to append a hash-chain event after successful responses for its existing mutation-route allowlist (EVs, site config, load profile, simulation run/optimize and simulation history paths). Metadata records method, path and status only; request payloads are excluded. This is post-response, separate-session, best-effort logging—not atomic with the business transaction. Failures are logged and do not change the API response. The middleware's legacy operational event is committed alongside the chain event in that logging session.

## Next integration work
Move event appends into domain transactions for rollback atomicity, broaden coverage after route inventory, add admin-only UI access, and introduce independently retained checkpoints before making stronger integrity claims.


## UI and chain-event integration increment
- Added an Audit Ledger page with paginated entries and a full-scope verification action.
- The page is exposed in navigation for admin users; authentication-disabled local/demo mode retains access consistent with the API's existing policy.
- Successful mutations in the middleware's allowlist now append a hash-chain event in the same separate logging session as the legacy operational audit event.
- This remains post-response best-effort logging; it is not atomic with the domain transaction. The route allowlist is intentionally limited and does not represent complete mutation coverage.
- Tests and CI have not yet been independently confirmed for this increment.


## Transactional mutation integration (incremental)
- EV create, update and delete now append audit entries within the same SQLAlchemy transaction as their domain changes.
- Site-config updates and load-profile replacement also append ledger entries before committing.
- Middleware post-response audit coverage was removed for these routes to prevent duplicate entries.
- A regression test exercises EV creation and deletion and verifies the resulting chain.
- Other mutation routes (including simulation/history) still use the post-response best-effort path; transactional integration is not yet comprehensive.

## Transaction-bound simulation and history integration

- Successful simulation persistence appends a `simulation.completed` entry in the same transaction as the saved simulation row.
- History deletion appends a `simulation.history_deleted` entry in the same transaction as the deletion.
- Events use bounded metadata only: solver status, provenance and EV count for simulation completion; solver status and provenance for history deletion. Submitted scenario payloads are not stored in the ledger metadata.
- The post-response middleware no longer emits duplicate entries for simulation persistence or history mutations.
- A regression test covers successful simulation + deletion event linkage and verifies the ledger; another ensures a failed optimizer invocation does not append a completion event.
- CI validation is required before this integration is considered verified. Retention pruning remains part of simulation persistence; individual automatic-pruning deletions are not separately represented as per-run deletion events.

## Retention behavior and current audit boundary

- Simulation-history age/count retention pruning runs as part of the transaction that saves a new simulation. This preserves the atomicity of the new simulation and its completion ledger entry with pruning.
- Automatically pruned older runs are not individually represented by `simulation.history_deleted` events. That event currently represents an explicit API deletion only.
- This is a known traceability gap: retention policy execution and aggregate pruning counts are not currently emitted as separate ledger events. Any future event design should remain bounded, avoid payload capture, and commit atomically with pruning.
- The corrected simulation-audit regression test uses the persisted simulation response provenance; CI on the corrected commit has confirmed backend and frontend checks, while Docker integration was still running at the last check.


## Aggregate retention-pruning audit integration

- Simulation persistence now records one `simulation.history_pruned` aggregate event when retention deletes any saved runs, in the same transaction as the new simulation and its completion event.
- Metadata is bounded and payload-free: pruned count and the configured age/count retention limits. No individual run identifiers or scenario contents are included.
- The event is omitted when no records are pruned. Regression coverage verifies the max-record retention case and ledger consistency.
- This improves retention traceability but does not provide external anchoring or prove complete history against privileged database rewrites.


## Mutation-path inventory review

| Persisted path | Ledger coverage | Classification |
|---|---|---|
| EV create/update/delete | Transaction-bound `ev.created`, `ev.updated`, `ev.deleted` | Covered |
| Site configuration update | Transaction-bound `site.config_updated` | Covered |
| Load profile replacement | Transaction-bound `load_profile.updated` | Covered |
| Simulation persistence | Transaction-bound `simulation.completed` | Covered |
| Explicit simulation history deletion | Transaction-bound `simulation.history_deleted` | Covered |
| Automatic retention pruning | Transaction-bound aggregate `simulation.history_pruned` when pruning occurs | Covered at aggregate level |
| MQTT telemetry readings | Stored as measurement stream, not ledger mutation events | Deliberately excluded from per-reading ledger to avoid high-volume ledger growth; ingestion and deduplication handled in telemetry persistence |
| Notification monitor events | Operational notification history (`OperationalEvent`), not the audit ledger | Separate operational record; delivery outcomes and stale-device observations are not treated as configuration mutations |
| Schema migrations | Tracked migration versions and schema changes | Migration governance, not per-request ledger events |
| Reschedule proposal | Read-only proposal; does not persist a new run or mutate original | No mutation event expected |
| Analytics/forecast/assistant read endpoints | Read-only | No mutation event expected |

This inventory is based on the inspected API routes and telemetry persistence module. It is not a proof that all future mutation paths will be automatically audited; new persistence paths must be reviewed and tests added.


## Bounded verification trailing-gap validation

- Explicit `to_sequence` ranges now fail verification when the checked contiguous records stop before the requested upper bound. This prevents a missing final record in a requested range from being reported as internally consistent.
- Regression coverage removes the final record and requests a range that includes it; verification reports `sequence_gap`.
- This validates the requested range's completeness against its explicit bound, but still does not provide external anchoring or protection from a privileged rewrite of the entire database.


## Domain rollback consistency check

- Regression coverage injects an audit-append failure during EV creation and asserts that the EV domain row is not persisted and no `ev.created` ledger event remains.
- This test exercises transaction rollback consistency for the route under test. It is not a substitute for coverage of every audited mutation endpoint or production database configuration.


## Static review note: bounded predecessor anchor (pending code/test work)

The current bounded verification path recalculates the immediate predecessor's payload hash and checks its genesis link only when that predecessor is sequence 1. For ranges starting after sequence 2, it does not recursively verify the predecessor's own linkage to the earlier chain. Therefore a valid result for a bounded range should be interpreted as internal consistency of the selected records relative to the immediate predecessor anchor, not proof that the anchor is connected to genesis. Follow-up work should verify the anchor path or use an independently retained checkpoint, with regression tests for tampering in predecessor links at multiple depths. This note is a static review observation; no tests were run in this session.
