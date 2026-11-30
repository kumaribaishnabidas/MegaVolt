# API Specification Inventory

This inventory is based on route decorators in the inspected `backend/main.py`; generated OpenAPI remains authoritative for exact contract details.

## Health/authentication
- `GET /health`
- `GET /health/ready`
- `GET /api/auth/config`
- `POST /api/auth/login`
- `GET /api/auth/me`

## EVs/site inputs
- `GET/POST /api/evs`; `PUT/DELETE /api/evs/{ev_id}`
- `GET/PUT /api/site-config`
- `GET/POST /api/load-profile`
- `GET /api/demo/scenario`
- `GET /api/simulation/registered-scenario`

## Scheduling/history
- `POST /api/schedule/optimize`
- `POST /api/simulation/run`
- `GET /api/simulation/history`
- `GET /api/simulation/history/{run_id}`
- `POST /api/simulation/history/{run_id}/reschedule`
- `DELETE /api/simulation/history/{run_id}`

## Analytics/scenarios
- `GET /api/analytics/load-profile`
- `GET /api/analytics/load-forecast`
- `POST /api/assistant/simulation/{run_id}/analysis`
- `POST /api/energy/scenario`: profile balance with building, EV, PV and signed-storage profiles; advisory only.
- `POST /api/model/topology/validate`: validates a conceptual software hierarchy.
- `POST /api/model/monitoring/summary`: timestamp freshness summary for supplied sample observations.

## Telemetry/operations
- `GET /api/telemetry/status`
- `GET /api/telemetry/devices`
- `GET /api/telemetry/readings`
- `GET /api/anomalies/telemetry`
- `GET /api/operations/health`
- `GET /api/notifications/status`
- `GET /api/notifications/history`

## Assistant/audit
- `GET /api/assistant/status`
- `POST /api/assistant/chat`
- `GET /api/audit/events`

The frontend Energy Models workspace calls these endpoints with editable synthetic sample inputs. All scenario-model endpoints are software-only, request-driven, and non-actuating. Authentication/role requirements depend on project configuration and should be validated against OpenAPI and tests.
