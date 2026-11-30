# MegaVolt Documentation Index

This index organizes engineering documentation without replacing the root `documentation.md`, which remains the project master document and source of truth for scope, approved stack, setup and core design.

## Topic documents
- [Architecture](architecture/SYSTEM_ARCHITECTURE.md)
- [Data flow](architecture/DATA_FLOW.md)
- [Architecture decisions](architecture/ARCHITECTURE_DECISIONS.md)
- [Database schema](database/DATABASE_SCHEMA.md)
- [Data dictionary](database/DATA_DICTIONARY.md)
- [Design and UI guidelines](design/UI_UX_GUIDELINES.md)
- [Security architecture](security/SECURITY_ARCHITECTURE.md)
- [Threat model](security/THREAT_MODEL.md)
- [Testing strategy](testing/TEST_STRATEGY.md)
- [Optimizer benchmark protocol](testing/OPTIMIZER_BENCHMARKS.md)
- [Deployment guide](workflows/DEPLOYMENT_GUIDE.md)
- [Development workflow](workflows/DEVELOPMENT_WORKFLOW.md)
- [CI/CD workflow](workflows/CI_CD_WORKFLOW.md)
- [Implementation status](implementation/IMPLEMENTATION_STATUS.md)
- [Audit ledger hardening](AUDIT_LEDGER_HARDENING.md)

## Status conventions
- **Implemented**: supported by inspected repository code; automated validation may still be pending.
- **Validated**: evidence exists for a named test, CI run, or documented check.
- **Partial**: only a subset or limited integration is implemented.
- **Planned**: not represented as completed implementation.
- **Unverified**: deployment, hardware, external service or real-world behavior has not been confirmed.

Topic documents are descriptive references. If they conflict with code or `documentation.md`, reconcile them rather than silently treating the topic document as authoritative. Update this index when adding documents.
