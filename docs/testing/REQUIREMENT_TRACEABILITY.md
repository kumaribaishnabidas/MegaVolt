# Requirement Traceability (Initial)

| Theme | Evidence | Verification | Status |
|---|---|---|---|
| EV charging requests | EV schemas and routes | Backend tests | Implemented |
| Site demand limit/profile | Site config/load profile routes | Tests | Implemented |
| CP-SAT scheduling | Optimizer module | Optimizer tests/benchmarks | Implemented |
| Scenario persistence | History model/routes | API tests | Implemented |
| Forecasting | Forecast module/routes | Tests | Advisory implementation |
| Receive-only telemetry | Telemetry module/routes | Tests/config review | Software implementation; deployment unverified |
| Anomaly review | Detection module/routes | Tests | Software implementation |
| Audit ledger | Ledger modules/tests | Regression tests | Incremental; limits documented |
| Energy profile balance | `POST /api/energy/scenario`, Energy Models workspace | Scenario tests and frontend validation; CI still to verify | Initial implementation; not electrical simulation |
| Monitoring summary | `POST /api/model/monitoring/summary`, Energy Models workspace | Helper tests and frontend validation; CI still to verify | Initial software-only implementation |
| Topology validation | `POST /api/model/topology/validate`, Energy Models workspace | Helper tests and frontend validation; CI still to verify | Initial software-only implementation |

Keep status evidence-based. This table does not imply physical integrations or production deployment validation.
