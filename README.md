# MegaVolt
**TX-ELE-03 — EV Charging Load Coordination System for Residential Apartments and IT Park Campuses**

MegaVolt coordinates EV charging under a configurable site import limit using the approved React + FastAPI + PostgreSQL + Google OR-Tools stack.

## Project documentation
Read **[documentation.md](./documentation.md)** first. It is the single source of truth for:
- Project scope and electrical constraints
- Approved technology stack and system architecture
- Repository structure and database design
- Backend API contract and optimization approach
- Frontend plan and optional IoT scope
- Installation, Docker setup, testing, current status, and next actions

## Quick start
```bash
docker compose up --build
```
- Dashboard: http://localhost:5173
- API: http://localhost:8000
- API documentation: http://localhost:8000/docs

Synthetic demo data is for software demonstration only and is not measured local utility or building telemetry. Read the limitations in `documentation.md`.


## Prototype demonstration
See the [submission walkthrough and integrity checklist](./documentation.md#prototype-submission-walkthrough-software-only) in the master documentation for a suggested demo flow and honest scope/validation checklist.
