# Database Schema Overview

This overview reflects the inspected SQLAlchemy models; it is not a substitute for database migrations or an ERD generated from the active database.

| Model/table | Purpose |
|---|---|
| EV / `evs` | EV parameters and availability/energy request |
| SiteConfig / `site_config` | Site capacity and slot duration configuration |
| LoadPoint / `load_points` | Building-load values by slot |
| SimulationRun / `simulation_runs` | Saved simulation metadata, metrics and result JSON |
| TelemetryReading / `telemetry_readings` | Received telemetry and deduplication metadata |
| OperationalEvent / `operational_events` | Operational alerts and notification history |
| AuditLedgerEntry / `audit_ledger` | Hash-chain mutation/audit records |

Schema changes must use the repository's tracked migration process. Verify against model definitions and migrations before treating this overview as complete.
