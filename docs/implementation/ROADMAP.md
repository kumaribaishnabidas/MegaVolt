# MegaVolt Engineering Roadmap

## Documentation and verification
- Reconcile API inventory against OpenAPI.
- Reconcile database ERD and data dictionary.
- Keep optimizer benchmarks reproducible.
- Maintain traceability, release checklist and index checker.

## Software tracks inspired by the diagrams
1. **Energy-resource profile balance — initial implementation:** request-driven building/EV/PV/signed-storage profile accounting with workspace presentation. No state-of-charge or electrical dynamics.
2. **Remote monitoring summary — initial implementation:** request-driven timestamp freshness summary for supplied sample observations with workspace presentation. No physical connections.
3. **Conceptual topology validation — initial implementation:** parent-reference and cycle validation for a hierarchy with workspace input/result presentation. Visualization and synthetic aggregation remain planned.
4. Next: sample generators, provenance-aware comparisons, API-contract checks, regression tests and accessibility review.

## Physical hardware boundary
Physical charger/meter/controller/PLC/inverter/battery/network commissioning, control, firmware operations, electrical protection and real-time control are not capabilities of this software. Any separate real-world work requires qualified review and an independently defined scope.

## Status
Tracks 1–3 have initial software-only API/helper and workspace implementations, not validated electrical models or physical monitoring/control. Comprehensive contract/regression verification and deployment checks remain outstanding.
