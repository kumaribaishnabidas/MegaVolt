# Implementation Status

## Existing software
- React + Tailwind frontend, FastAPI backend, PostgreSQL models and tracked migrations.
- Google OR-Tools CP-SAT scheduling module.
- Simulation persistence, analytics, advisory forecasting, operational events, telemetry and anomaly modules.
- Audit-ledger hardening is incremental; it lacks an external anchor and general tenant isolation is not established.

## Reference-diagram software tracks
- **Energy resource profile accounting — API and workspace implemented:** building, EV, PV and signed-storage profile accounting with advisory metrics and net-import profile presentation. No SOC or electrical dynamics.
- **Remote monitoring summary — API and workspace implemented:** freshness classification for supplied sample observations, with result status presentation. Sample-based and no physical connections.
- **Conceptual network topology — API and workspace implemented:** validates node IDs, parents and cycles using editable JSON input. Synthetic aggregation remains planned.
- No physical hardware control or integration is claimed.

## Validation
CI must be checked on the latest branch commit. Do not claim tests ran locally unless they did.

## Remaining
- Reconcile API inventory with OpenAPI and verify endpoint coverage.
- Add/expand frontend and API contract/regression tests.
- Improve sample data generation and provenance-aware comparisons.
- Continue docs and CI checks.

## Energy Models frontend validation refinement
The workspace includes input validation, calculated net-import profile bars, summary metric cards, and per-observation freshness status display. Frontend validation enforces equal profile lengths, non-empty finite entries and positive site-limit/staleness thresholds. These checks complement backend schema validation and do not change the optimizer.

## Authentication and branding follow-up
- The shared `BrandLogo` component references `frontend/public/megavolt-logo.svg`; verify this asset against the requested transparent logo before replacing it. The shared component is used across landing/auth/app surfaces, but visually check dashboard-specific views before declaring branding complete.
- The Login UI contains a registration-mode placeholder. Registration is not enabled: frontend-only password checks are not account creation or authorization. Registration must be server-side, default to least privilege, validate inputs, use an approved password-hashing scheme, rate-limit requests, and reject public role/privilege elevation.
- The registration ZIP patch referenced in the conversation is not currently available to inspect; do not reconstruct and claim it as the original patch.


## API role-review hardening (2026-12-01)
- Authenticated viewer access is now limited from operational/history read endpoints: notification history, telemetry anomaly/device/readings views, operations health, and simulation-history routes require operator-level access.
- The role restriction is enforced centrally in API middleware and applies when authentication is enabled. Authentication-disabled deployments remain outside this protection; configure and verify authentication before production use.
- This change has not been locally executed or regression-tested in this session. Verify endpoint role coverage and run the backend suite before merging.
