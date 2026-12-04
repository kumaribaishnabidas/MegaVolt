# MegaVolt ⚡
### Smart EV Charging Load Coordination & Optimization

**MegaVolt** is a software prototype for coordinating electric-vehicle charging across residential communities and IT-park campuses—while helping operators plan around a configurable site electricity-import limit.

Rather than treating every vehicle's charging request independently, MegaVolt brings charging schedules, site demand, and planning constraints into one workspace. The goal is to make charging coordination easier to understand, evaluate, and demonstrate.

> **Project:** TX-ELE-03 · EV Charging Load Coordination System  
> **Status:** Prototype / academic engineering project

---

## What MegaVolt does

- **Coordinated charging schedules** — uses optimization to plan EV charging against a configurable site-import limit.
- **Load-profile planning** — provides a workspace for reviewing and working with site-load inputs.
- **Simulation and results** — run software scenarios and review their outcomes.
- **Operational overview** — explore schedules and the available project monitoring/analytics views.
- **API-backed architecture** — React frontend, FastAPI backend, PostgreSQL persistence and Google OR-Tools optimization.
- **Containerized setup** — start the project components together with Docker Compose.

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React |
| API | FastAPI / Python |
| Database | PostgreSQL |
| Optimization | Google OR-Tools |
| Deployment for local/demo use | Docker Compose |

## Get started

### Prerequisites
- Docker and Docker Compose

### Run the application
Clone the repository and start the containers:

```bash
git clone https://github.com/kumaribaishnabidas/MegaVolt.git
cd MegaVolt
docker compose up --build
```

Once the services are ready, open:

| Service | Address |
|---|---|
| MegaVolt dashboard | http://localhost:5173 |
| Backend API | http://localhost:8000 |
| API interactive documentation | http://localhost:8000/docs |

To stop the services:

```bash
docker compose down
```

For local development configuration, environment variables, troubleshooting, testing, and project details, see [the master documentation](./documentation.md).

## Architecture

See the [architecture overview](./docs/ARCHITECTURE.md) for a component map and request-flow diagram.

For repository description, topics, and Website-field setup, see the [GitHub profile metadata guide](./docs/REPOSITORY_PROFILE.md).

## How the project is organized

- `frontend/` — user interface and dashboard
- `backend/` — API, data models, and scheduling logic
- `docs/` — supporting technical and project documentation
- `.github/workflows/` — automated repository checks

Explore the [documentation index](./docs/DOCUMENTATION_INDEX.md) for topic-specific material, where available.

## Scope and responsible use

MegaVolt is an **advisory software prototype**, not a commissioned or validated electrical control system. Optimization outputs and demonstration data should not be interpreted as operational instructions.

- Demo and synthetic data are not real, verified utility or building telemetry.
- The prototype does not establish the safety or suitability of a physical installation.
- It is not a replacement for electrical design, protection systems, site assessment, or qualified professional review.
- Physical charging equipment is not commissioned or remotely controlled by the project.

For scope, assumptions, architecture, validation, and limitations, refer to [`documentation.md`](./documentation.md).

## Project walkthrough

For a structured demonstration of the prototype, see the [submission walkthrough and integrity checklist](./documentation.md#prototype-submission-walkthrough-software-only).

---

## Contributing

Interested in improving MegaVolt? Start with [CONTRIBUTING.md](./CONTRIBUTING.md) for development expectations and validation guidance.

## About

MegaVolt is an academic software engineering prototype for smart EV charging load coordination. It combines optimization-based scheduling, load-profile planning, scenario analysis, and a web dashboard to explore how charging demand can be coordinated against a configurable site-import limit. Built with React, FastAPI, PostgreSQL, and Google OR-Tools, the project emphasizes transparent assumptions, reproducible setup, and software-only demonstrations—not control of physical charging equipment.

*Built as a software engineering project for EV charging coordination and load planning.*

## Temporary authentication UI status

The login, sign-in and registration screens are temporarily removed from the active frontend flow. Backend authentication and authorization remain in place. See [`docs/AUTH_UI_TEMPORARILY_REMOVED.md`](docs/AUTH_UI_TEMPORARILY_REMOVED.md) and the preserved source in [`docs/auth-ui-temporary-backup/App-auth-enabled.jsx`](docs/auth-ui-temporary-backup/App-auth-enabled.jsx) for restoration notes.


## Security baseline

MegaVolt includes production authentication and role checks, HttpOnly session cookies with CSRF protection, strict CORS and host allowlists, request limits, AI usage ceilings, security headers, dependency audits and repository secret scanning. See [docs/SECURITY_HARDENING.md](docs/SECURITY_HARDENING.md) for the implementation details, limits and remaining deployment-owner actions. MegaVolt is an academic software prototype and has not been independently penetration-tested.
