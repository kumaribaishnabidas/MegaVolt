# Requirement Traceability (Initial)

| Requirement/theme | Existing code/document evidence | Verification | Status |
|---|---|---|---|
| EV charging requests | EV ORM/schema and API routes | Backend tests/CI | Implemented; exact CI checkpoint needed |
| Site limit and load profile | Site config/load-profile routes | Backend tests | Implemented |
| CP-SAT scheduling | `backend/app/optimizer.py` | Optimizer tests and benchmarks | Implemented; performance varies by scenario |
| Scenario persistence | Simulation history models/routes | API tests | Implemented |
| Forecasting | Forecast module and route | Forecast tests/API checks | Implemented; advisory baseline |
| Receive-only telemetry | MQTT/API telemetry module | Telemetry tests and config review | Implemented in software; deployment unverified |
| Anomaly review | Anomaly detection module and route | Tests | Implemented in software; input provenance dependent |
| Audit ledger | Audit module/router and tests | Ledger regression tests | Incremental; limits documented |
| PV/storage simulation | Not yet identified as a current code feature | Future tests | Planned |
| Remote hardware monitoring/updates | Not implemented as a physical feature | Future safe simulation tests | Planned; physical controls excluded |
| AMI/network topology | Not implemented as validated network model | Future tests | Planned |

Update this matrix only with source and test evidence. Planned rows must not be promoted to implemented without code review and validation.
