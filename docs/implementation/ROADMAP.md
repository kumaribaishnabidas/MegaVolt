# MegaVolt Engineering Roadmap

## Documentation
- Reconcile API inventory against OpenAPI.
- Reconcile database ERD and data dictionary.
- Keep optimizer benchmarks reproducible.
- Maintain traceability, release checklist and index checker.

## Software tracks inspired by the diagrams
1. **Energy-resource profile balance — initial implementation:** request-driven building/EV/PV/signed-storage profile accounting. No state-of-charge or electrical dynamics.
2. **Remote monitoring summary — initial implementation:** request-driven timestamp freshness summary for sample observations. Existing telemetry remains optional and receive-only; UI integration and persistent registry are planned.
3. **Conceptual topology validation — initial implementation:** parent-reference and cycle validation for a hierarchy. Visualization and synthetic aggregation are planned.
4. Frontend Energy Models workspace now exposes the three request-driven models. Next: sample generators, provenance-aware comparison, API-contract checks and regression tests.

## Physical hardware boundary
Physical charger/meter/controller/PLC/inverter/battery/network commissioning, control, firmware operations, electrical protection and real-time control are not capabilities of this software. Any separate real-world work requires qualified review and an independently defined scope.

## Status
Tracks 1–3 have initial software-only API/helper implementations, not full UI products or validated electrical models. Continue with UI integration and comprehensive test/contract verification.


- Refine the Energy Models workspace with frontend input validation, net-import profile visualization, metrics cards and observation freshness presentation. Await CI and regression verification.
