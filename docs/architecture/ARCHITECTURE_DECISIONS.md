# Architecture Decision Record Register

This file is a register; entries should be expanded when decisions are formally reviewed.

| ID | Decision | Rationale / constraints | Status |
|---|---|---|---|
| ADR-001 | React + FastAPI + PostgreSQL | Existing approved project stack | Accepted |
| ADR-002 | OR-Tools CP-SAT for schedule allocation | Existing optimizer implementation and project requirement | Accepted |
| ADR-003 | MQTT telemetry is receive-only | Avoid representing the prototype as charger control | Accepted |
| ADR-004 | Docker Compose deployment | Reproducible development and demonstration | Accepted |
| ADR-005 | Audit ledger uses hash chaining | Integrity checking, with limitations documented | Implemented incrementally; not externally anchored |

New decisions should include context, alternatives, consequences, date and status. Do not retroactively claim formal approval without evidence.
