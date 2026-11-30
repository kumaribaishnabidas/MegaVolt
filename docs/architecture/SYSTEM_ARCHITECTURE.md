# System Architecture

## Status
Reference summary based on the repository master documentation and inspected code. Not a certification or claim of live hardware integration.

## Approved stack
- React.js + Tailwind CSS: dashboard and visualization interface.
- Python + FastAPI: REST API, validation and orchestration.
- PostgreSQL: persistent application records.
- Google OR-Tools CP-SAT: schedule optimization.
- Pandas/NumPy: data analysis.
- Chart.js: charts.
- MQTT + ESP32: optional telemetry path; receive-only ingestion in the API.
- Docker Compose: local reproducible environment.

## Logical components
The browser UI calls FastAPI over HTTP/JSON. FastAPI validates inputs and coordinates database operations, analysis, scheduling and telemetry status. PostgreSQL stores EV inventory, site configuration, load-profile points, simulation history, optional telemetry, operational events and audit-ledger entries. The optimizer is a service module called by the API.

## Boundary
MegaVolt is a scheduling/simulation prototype. It is not electrical protection, does not trip breakers or control real chargers. Real meter, broker and hardware integrations require separate validation.

See root `documentation.md` for the canonical architecture and constraints.
