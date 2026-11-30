# MegaVolt Documentation Index

This index organizes supporting engineering documents. Root `documentation.md` remains the project master document and source of truth.

## Architecture
- [System architecture](architecture/SYSTEM_ARCHITECTURE.md)
- [Data flow](architecture/DATA_FLOW.md)
- [Architecture decisions](architecture/ARCHITECTURE_DECISIONS.md)
- [Optimizer model](architecture/OPTIMIZER_MODEL.md)
- [Reference diagram mapping and implementation boundaries](architecture/REFERENCE_ARCHITECTURE_MAPPING.md)
- [Energy-resource scenarios (planned)](architecture/ENERGY_RESOURCE_SCENARIOS.md)
- [Remote monitoring software model (planned)](architecture/REMOTE_MONITORING_MODEL.md)
- [Conceptual network topology (planned)](architecture/NETWORK_TOPOLOGY_MODEL.md)

## API and database
- [API endpoint inventory](api/API_SPECIFICATION.md)
- [Database schema](database/DATABASE_SCHEMA.md)
- [Entity relationship diagram](database/ENTITY_RELATIONSHIP_DIAGRAM.md)
- [Data dictionary](database/DATA_DICTIONARY.md)

## Design, security and testing
- [Design and UI guidelines](design/UI_UX_GUIDELINES.md)
- [Security architecture](security/SECURITY_ARCHITECTURE.md)
- [Threat model](security/THREAT_MODEL.md)
- [Testing strategy](testing/TEST_STRATEGY.md)
- [Optimizer benchmark protocol](testing/OPTIMIZER_BENCHMARKS.md)
- [Requirement traceability](testing/REQUIREMENT_TRACEABILITY.md)

## Workflows and implementation
- [Deployment guide](workflows/DEPLOYMENT_GUIDE.md)
- [Development workflow](workflows/DEVELOPMENT_WORKFLOW.md)
- [CI/CD workflow](workflows/CI_CD_WORKFLOW.md)
- [Implementation status](implementation/IMPLEMENTATION_STATUS.md)
- [Engineering roadmap](implementation/ROADMAP.md)
- [Release checklist](releases/RELEASE_CHECKLIST.md)
- [Audit ledger hardening](AUDIT_LEDGER_HARDENING.md)

## Status conventions
- **Implemented**: supported by inspected repository code; validation may still be pending.
- **Validated**: evidence exists for a named check or CI run on the stated commit.
- **Partial**: only a subset is implemented.
- **Planned**: not represented as completed implementation.
- **Unverified**: deployment, hardware, external service or real-world behavior has not been confirmed.

Supporting documents must not overrule the master document or contradict code. Update the index when adding documents.
