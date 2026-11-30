# API Specification Inventory

This is an endpoint inventory derived from route decorators in the inspected `backend/main.py`. Consult FastAPI's generated OpenAPI schema for exact fields, response shapes and status codes; this inventory does not replace it.

## Health/authentication
- `GET /health`
- `GET /health/ready`
- `GET /api/auth/config`
- `POST /api/auth/login`
- `GET /api/auth/me`

## EVs and site inputs
- `GET/POST /api/evs`
- `PUT/DELETE /api/evs/{ev_id}`
- `GET/PUT /api/site-config`
- `GET/POST /api/load-profile`
- `GET /api/demo/scenario`
- `GET /api/simulation/registered-scenario`

## Scheduling and history
- `POST /api/schedule/optimize`
- `POST /api/simulation/run`
- `GET /api/simulation/history`
- `GET /api/simulation/history/{run_id}`
- `POST /api/simulation/history/{run_id}/reschedule`
- `DELETE /api/simulation/history/{run_id}`

## Analytics
- `GET /api/analytics/load-profile`
- `GET /api/analytics/load-forecast`
- `POST /api/assistant/simulation/{run_id}/analysis`
- `POST /api/energy/scenario` — software-only profile-balance calculation with PV and signed storage profile inputs.

## Telemetry and operations
- `GET /api/telemetry/status`
- `GET /api/telemetry/devices`
- `GET /api/telemetry/readings`
- `GET /api/anomalies/telemetry`
- `GET /api/operations/health`
- `GET /api/notifications/status`
- `GET /api/notifications/history`

## Assistant and audit
- `GET /api/assistant/status`
- `POST /api/assistant/chat`
- `GET /api/audit/events`

## Contract rules
- Use the generated OpenAPI schema as the authoritative contract for fields.
- Authentication and role requirements are configuration dependent and must be tested.
- Telemetry ingestion is receive-only.
- The energy scenario API is profile accounting only; it does not simulate electrical dynamics or control equipment.
- Do not use this inventory to infer charger-control endpoints; none are listed.
