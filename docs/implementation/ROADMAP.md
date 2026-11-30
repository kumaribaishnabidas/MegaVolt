# MegaVolt Engineering Roadmap

## Track A — Documentation completion
- API contracts generated/checked against OpenAPI.
- Database ERD and data dictionary reconciliation.
- Optimizer model, constraints and reproducible benchmark protocol.
- Traceability matrix and release checklist.
- Documentation index and automated integrity check.

## Track B — Software models inspired by supplied diagrams
1. **Energy resource profile accounting — initial implementation complete:** software-only endpoint for building/EV/PV/signed-storage profiles and basic metrics; state-of-charge and electrical dynamics not modeled.
2. **Remote monitoring software — planned:** device inventory simulation, telemetry freshness, status and non-executable configuration history; existing telemetry remains receive-only.
3. **Conceptual network topology/AMI aggregation — planned:** topology visualization and synthetic meter aggregation, without electrical power-flow or protection calculations.
4. Scenario UI, profile generation and provenance-aware comparisons remain planned.
5. Add tests, documentation and explicit limitations at each milestone.

## Track C — Real-world hardware integration
This is not a current project capability. Any physical meter, charger, controller, PLC, inverter, battery, distribution network, remote configuration or firmware integration requires specialist review, safe hardware interfaces, authorization, validation, and a separate project scope. This software is not to be used as electrical protection or operational control.

## Status
Track B is incremental; only the profile-balance API calculator in item 1 is implemented at this point. Tracks 2–4 are planned. Do not imply all supplied reference-diagram features have been implemented in software or physically integrated.
