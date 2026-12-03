# MegaVolt — Architecture Overview

MegaVolt is an academic software prototype for EV charging coordination and load planning. This document describes the repository-level architecture and boundaries, not a validated electrical system.

## System context

```mermaid
flowchart TD
  U[User / Demo Operator] --> UI[React Web UI]
  UI --> API[FastAPI Backend]
  API --> DB[(PostgreSQL)]
  API --> OPT[Scheduling Optimizer]
  OPT --> API
  API --> SIM[Software Scenario & Analytics]
  SIM --> API
  API --> UI
```

## Components

| Component | Location | Responsibility |
|---|---|---|
| Web application | `frontend/` | User-facing dashboards, planning workspace, API interaction |
| API | `backend/` | REST endpoints, validation, application services |
| Optimization | `backend/app/optimizer.py` | Software scheduling optimization using the configured solver |
| Persistence | PostgreSQL via SQLAlchemy | Application data storage |
| Demo / scenarios | backend application modules | Scenario inputs and software-only outputs |
| Container setup | `docker-compose.yml` | Local development/demo orchestration |
| Automated checks | `.github/workflows/` | Backend, frontend and integration checks |

## Typical request flow

1. A user interacts with the React interface.
2. The UI submits a request to the API.
3. The backend validates the input and applies application rules.
4. For scheduling, the optimizer evaluates the software model and returns a schedule result.
5. The API stores or retrieves relevant records and returns a response.
6. The UI presents results and user-facing status.

## Live telemetry

The authenticated `GET /api/telemetry/stream?after_id=<reading-id>` endpoint
streams newly persisted telemetry as Server-Sent Events (`event: telemetry`).
Each event includes the reading ID as its SSE cursor so a client can reconnect
without replaying already-seen readings. The API checks for new database rows
once per second and sends periodic keepalive comments. The telemetry dashboard
uses an authenticated fetch stream (rather than native `EventSource`) so it can
send the API's bearer token and reconnect from the last reading ID.

This endpoint is a delivery path, not a sensor or data generator. Live values
only appear when an upstream source such as the optional MQTT subscriber is
configured and sending valid readings; MQTT remains disabled by default. The
stream is read-only and does not command chargers or protection equipment.

## Local environment

The recommended demo setup uses Docker Compose. See the README quick start and `documentation.md` for configuration, environment variables, troubleshooting and further detail.

## Boundaries and assumptions

- This is a software prototype and its inputs/results may be synthetic or unverified.
- Scenario/profile tools do not constitute validated electrical simulation.
- This repository does not establish electrical installation safety or commissioning.
- No remote actuation of physical charging equipment is represented as a supported feature.
- Consult qualified professionals and independently validate any future real-world system before use.

## Related documents

- [README](../README.md) — overview and quick start
- [Master documentation](../documentation.md) — project scope, implementation details and walkthrough
