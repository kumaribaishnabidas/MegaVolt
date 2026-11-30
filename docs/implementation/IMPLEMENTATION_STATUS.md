# Implementation Status

## Existing software snapshot (repository inspection)
- React + Tailwind frontend and FastAPI backend are present.
- PostgreSQL persistence/models and tracked migration code are present.
- CP-SAT optimizer module is present.
- Optional MQTT receive-only telemetry ingestion code is present.
- Simulation persistence, analytics, forecasting, operational events and audit-ledger modules are present in inspected source.
- Audit-ledger hardening is incremental; its integrity is not externally anchored and general tenant isolation is not established.

## Documentation work completed on this branch
- Expanded documentation structure and index.
- Added architecture/reference mapping and software-model descriptions for PV/storage scenarios, remote monitoring and conceptual AMI/network aggregation.
- Added API inventory, ORM entity overview, optimizer-model documentation, traceability matrix, release checklist and engineering roadmap.
- Added documentation index checker and CI workflow.

## Three reference-diagram feature tracks
- **Track 1 — Partial implementation:** profile-balance scenario endpoint accepts synthetic/user-provided-unverified building, EV, PV and signed storage profiles and returns advisory metrics. It does not model battery SOC or electrical dynamics and does not modify the optimizer.
- **Track 2 — Planned:** remote monitoring software model expansion beyond the existing optional receive-only telemetry framework.
- **Track 3 — Planned:** conceptual network topology and synthetic meter aggregation.
- Physical hardware control is not implemented or claimed.

## Verification state
No local tests were executed during the current feature work. CI results on the new commit must be confirmed before describing it as validated.

## Next actions
- Reconcile API inventory against generated OpenAPI.
- Run the documentation checker through CI.
- Implement tracks 2 and 3 in reviewed milestones, with tests and provenance labels.
- Do not introduce physical control or remote actuation into this prototype.
