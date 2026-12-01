# MegaVolt — Project Master Documentation

> **Single source of truth for project scope, architecture, implementation decisions, setup, testing, and handover.**
> Update this file whenever a project decision or implementation milestone changes. Do not maintain competing architecture or setup documents.

## 1. Project identity

- **Project:** MegaVolt
- **Problem code:** TX-ELE-03
- **Title:** EV Charging Load Coordination System for Residential Apartments and IT Park Campuses
- **Domain:** Electrical Engineering — Smart Grid and EV Infrastructure
- **Target context:** Residential apartment and IT park campuses; Bhubaneswar, Odisha is the project context, not a source of measured load data.
- **Core objective:** Coordinate EV charging across time slots so the combined building and EV demand remains within a configured site import limit wherever feasible, while reporting unmet energy when the available charging window or capacity is insufficient.

### 1.1 Problem statement

When multiple EVs begin charging at similar times, their coincident demand can create a site demand peak. MegaVolt accepts a building-load profile, site capacity limit, and EV charging requests, then compares an unmanaged charging baseline with an optimized charging schedule.

### 1.2 Project boundaries

MegaVolt is initially a software scheduling and simulation prototype. It is not a certified electrical protection system. It does not operate relays, trip breakers, control a real charger, or replace transformer/feeder protection. An optional receive-only MQTT subscriber, telemetry API and ESP32 reference publisher are implemented in software. Real meter integration, calibrated readings, broker deployment and hardware communication remain unverified; MegaVolt does not control chargers or protection equipment.

All bundled load profiles and EV requests are synthetic demonstration data. They are not measured Bhubaneswar, apartment, campus, transformer, feeder, DISCOM, or relay-event data. Treat the 6 PM–10 PM peak window as a project assumption until local telemetry validates it.

### 1.3 Research context retained from the project literature review

The project literature review covered *ICT for Electric Vehicle Integration with the Smart Grid* (IET, 2019), edited by Nand Kishor and Jesús Fraile-Ardanuy. Concepts relevant to the design include:
- **Chapter 2:** M2M communication, sensing, data communication, processing, smart meters, gateways, and central servers.
- **Chapter 3:** Cloud-based EV charging/discharging scheduling. Vehicle-to-grid (V2G) is optional and is not part of the initial implementation.
- **Chapter 5:** EV power-demand management, aggregation, home energy management, mixed-integer optimization, and possible PV/storage coordination.
- **Chapter 6:** EV energy management, power balance, state-of-charge considerations, and network constraints.

These concepts support the high-level architecture and the use of capacity-aware scheduling. They do not establish local Bhubaneswar evening peak measurements or prove specific local relay incidents. Those claims require site data or must remain clearly labelled project assumptions.

## 2. Final approved technology stack

Use only this stack for all implementation decisions:

| Layer | Approved technology | Responsibility |
|---|---|---|
| Frontend | React.js + Tailwind CSS | User interface and dashboard |
| Backend | Python + FastAPI | REST API, validation, business logic |
| Database | PostgreSQL | Persistent project data |
| Optimization | Google OR-Tools CP-SAT | EV charging allocation |
| IoT | MQTT + ESP32 (optional) | Receive-only telemetry ingestion and reference device publisher |
| Data science | Pandas + NumPy | Load data processing and analysis |
| Visualization | Chart.js | Load and optimization charts |
| Deployment | Docker + Docker Compose | Reproducible local deployment |

Do not introduce Flutter, Flask, SQLite, FastAPI alternatives, other databases, other optimizers, other chart libraries, or other frontend frameworks.

## 3. System architecture

### 3.1 Logical architecture

```mermaid
flowchart TB
    U[User / Operator]
    FE[React.js + Tailwind CSS]
    API[Python FastAPI REST API]
    VAL[Pydantic Validation]
    DB[(PostgreSQL)]
    OPT[Google OR-Tools CP-SAT]
    DS[Pandas + NumPy Analytics]
    CH[Chart.js Visualizations]
    IOT[Optional MQTT Broker]
    ESP[Optional ESP32 / Meter telemetry publisher]
    DOCKER[Docker Compose Runtime]

    U --> FE
    FE <-->|HTTP / JSON| API
    API --> VAL
    API <--> DB
    API --> OPT
    API --> DS
    API --> FE
    FE --> CH
    ESP -. optional telemetry .-> IOT
    IOT -. receive-only telemetry .-> API
    DOCKER -. runs .-> FE
    DOCKER -. runs .-> API
    DOCKER -. runs .-> DB
```

### 3.2 Main data flow

1. The operator configures the site import limit.
2. EV charging requests are supplied with arrival slot, departure slot, requested energy, charger power, and priority.
3. The building-load profile supplies non-EV demand for each time slot.
4. FastAPI validates request fields and calls the scheduling service.
5. Google OR-Tools CP-SAT allocates charging power while respecting the site limit and EV availability.
6. The API returns the schedule, unmanaged baseline, coordinated load curve, performance metrics and a persisted history identifier.
7. React renders load charts, per-EV charging timelines, scenario sensitivity, benchmark analysis and printable reports.
8. PostgreSQL stores EV inventory, site configuration, load profiles, simulation history, migration versions and optional received telemetry. When enabled, the MQTT subscriber persists observations separately; telemetry is not automatically fed into the optimizer.

### 3.3 Electrical constraints

For each time slot (t):

`P_building(t) + Σ P_EV,i(t) ≤ P_site_limit`

For each EV (i):

- Charging power is non-negative.
- Charging power cannot exceed the EV's charger rating.
- Charging is allowed only from arrival slot up to, but excluding, departure slot.
- Delivered energy cannot exceed the requested energy.
- If the request cannot be completed, unmet energy must be reported rather than silently violating the site limit.

The configured site limit must eventually be based on verified transformer/feeder/site operating constraints. If building demand alone exceeds the site limit, EV charging is reduced to zero for that slot and the building-only overload remains visible.

## 4. Repository structure and ownership

Target repository: https://github.com/kumaribaishnabidas/MegaVolt

```text
MegaVolt/
├── frontend/
│   ├── src/
│   │   ├── components/       # Reusable UI components
│   │   ├── pages/            # Dashboard, EVs, simulation
│   │   ├── services/         # FastAPI client
│   │   ├── hooks/            # Reusable React hooks
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── Dockerfile
├── backend/
│   ├── app/
│   │   ├── analytics.py      # Pandas + NumPy load analysis
│   │   ├── database.py       # PostgreSQL engine and sessions
│   │   ├── demo.py            # Synthetic demonstration scenario
│   │   ├── models.py         # SQLAlchemy database models
│   │   ├── optimizer.py      # OR-Tools CP-SAT scheduling
│   │   └── schemas.py        # Pydantic request/response schemas
│   ├── tests/
│   │   ├── test_api.py
│   │   └── test_optimizer.py
│   ├── main.py               # FastAPI app and REST endpoints
│   ├── requirements.txt
│   ├── .env.example
│   └── Dockerfile
├── docs/                     # Reserved for optional supporting material
├── .github/workflows/
│   └── backend-tests.yml
├── docker-compose.yml
├── .gitignore
├── README.md
└── documentation.md          # This master document
```

This is the target layout. Keep project-wide explanations in this file; add separate files only when code, configuration, or a tool requires them.

## 5. Backend design

### 5.1 Responsibilities

- Expose REST endpoints using FastAPI.
- Validate incoming data using Pydantic.
- Persist EV inventory, site configuration, and building-load profiles in PostgreSQL.
- Invoke OR-Tools for charging schedule optimization.
- Use Pandas and NumPy for load-profile summaries.
- Return JSON payloads for the React dashboard.
- Expose health and database-readiness checks.

### 5.2 Database entities

**EV**
- `id`: primary key
- `name`: user-facing EV identifier
- `battery_capacity_kwh`: battery capacity
- `max_power_kw`: maximum supported charging power
- `arrival_slot`: first available charging slot (inclusive)
- `departure_slot`: final availability boundary (exclusive)
- `required_energy_kwh`: requested energy for the charging session
- `priority`: relative scheduling priority
- `created_at`: record creation timestamp

**SiteConfig**
- `id`: primary key
- `site_limit_kw`: configured maximum combined site demand
- `slot_minutes`: selected time-slot resolution (15, 20, 30, or 60 minutes)

**LoadPoint**
- `id`: primary key
- `slot`: unique time-slot index in the saved profile
- `building_load_kw`: non-EV demand for that slot

The latest user-managed building profile is stored as ordered slot rows. Simulation runs are persisted as JSON snapshots in PostgreSQL. Optional MQTT observations are stored separately in `telemetry_readings`; these observations are not currently consumed by the optimizer.

### 5.3 API contract

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | API process health |
| GET | `/health/ready` | PostgreSQL readiness |
| GET | `/api/evs` | List registered EVs |
| POST | `/api/evs` | Register an EV |
| PUT | `/api/evs/{ev_id}` | Update an EV |
| DELETE | `/api/evs/{ev_id}` | Delete an EV |
| GET | `/api/site-config` | Read site capacity |
| PUT | `/api/site-config` | Update site capacity and time-slot resolution |
| GET | `/api/load-profile` | Read saved building profile |
| POST | `/api/load-profile` | Replace saved building profile |
| GET | `/api/analytics/load-profile` | Return profile summary |
| GET | `/api/analytics/load-forecast?horizon=4` | Generate an experimental chronological building-load forecast and holdout metrics |
| GET | `/api/demo/scenario` | Return bundled synthetic scenario |
| GET | `/api/simulation/registered-scenario` | Build a scenario from saved EV requests, building profile, and site configuration |
| POST | `/api/schedule/optimize` | Calculate optimized schedule |
| POST | `/api/simulation/run` | Run baseline vs coordinated simulation and persist history |
| GET | `/api/simulation/history` | List saved simulation runs |
| GET | `/api/simulation/history/{run_id}` | Retrieve one saved simulation |
| DELETE | `/api/simulation/history/{run_id}` | Delete one saved simulation |
| GET | `/api/telemetry/status` | Read optional MQTT subscriber status |
| GET | `/api/telemetry/readings` | List persisted telemetry observations |
| GET | `/api/notifications/status` | Read optional Resend notification configuration |
| GET | `/api/notifications/history` | List persisted operational notification attempts |
| GET | `/api/audit/events` | List recent successful administrative API mutations (admin-only when auth is enabled) |
| GET | `/api/assistant/status` | Check optional AI assistant configuration |
| POST | `/api/assistant/chat` | Ask project-aware read-only AI questions |
| POST | `/api/assistant/simulation/{run_id}/analysis` | Generate a read-only AI interpretation of a saved simulation |
| GET | `/api/operations/health` | Inspect API, database and optional integration status |

Interactive API reference is generated by FastAPI at `/docs`.

### 5.4 Simulation request shape

```json
{
  "site_limit_kw": 100,
  "slot_minutes": 60,
  "building_load_kw": [38, 35, 33, 32],
  "evs": [
    {
      "id": "APT-01",
      "arrival_slot": 0,
      "departure_slot": 4,
      "required_energy_kwh": 12,
      "max_power_kw": 7.2,
      "priority": 1
    }
  ]
}
```

Slot indices are zero-based. The departure slot is exclusive. Supported slot lengths are 15, 20, 30, and 60 minutes. Each EV must have a unique ID and a valid availability window within the supplied load horizon.

### 5.5 Optimization method

The backend uses Google OR-Tools CP-SAT. Charging power is represented in integer watts and requested/delivered energy constraints are represented in watt-minutes to avoid floating-point constraint arithmetic.

The optimizer runs in two stages:
1. Minimize weighted unmet energy. Higher-priority EV requests receive a larger unmet-energy penalty when site capacity is insufficient.
2. Fix the best unmet-energy objective found and minimize a slot cost that favors charging in lower building-load slots.

The unmanaged baseline starts each EV at its maximum charger rating on arrival and continues until requested energy is delivered or the EV departs. It does not coordinate against the site import limit.

The solver returns:
- Charging power per EV per slot
- Total EV charging power per slot
- Coordinated and unmanaged combined load curves
- Delivered and unmet energy per EV
- Solver name and status
- Unmanaged/coordinated peak demand
- Peak reduction in kW and percent
- Overload slot counts and duration
- Total requested, delivered, and unmet energy
- Energy completion rate

The objective is a prototype policy and needs benchmarking against representative real data before field use. Solver status and unmet energy must always be retained in results.

### 5.6 Pandas and NumPy analytics

The backend analytics module summarizes a saved building-load profile:
- Slot count
- Peak demand
- Average demand
- 95th-percentile demand

These summaries are descriptive statistics, not forecasts. No ML forecasting accuracy should be claimed without multi-day timestamped measurements and chronological validation.

## 6. Frontend design

### 6.1 Planned screens

1. **Dashboard:** API/DB readiness, site limit, registered EV count, saved building peak, calculated headroom/utilization, load chart, latest simulation metrics and quick navigation.
2. **EV Management:** Create, edit and remove EV requests; search by vehicle name; filter by priority; view fleet energy totals and priority distribution.
3. **Load Profile:** View and update building demand slots; configure slot duration and site scheduling ceiling; inspect Pandas/NumPy summary statistics and load curve.
4. **Simulation:** Select synthetic demo or saved site data, refresh registered data, run the OR-Tools optimizer, compare unmanaged/coordinated curves and inspect solver status.
5. **Results and timeline:** Display aggregate metrics, per-EV charging allocations and the slot-level Gantt timeline; export slot-level results as CSV.
6. **History:** Browse, inspect, compare and delete persisted PostgreSQL simulation runs.
7. **Scenario lab:** Run sequential one-factor site-ceiling sensitivity sweeps and compare demand/energy outcomes.
8. **Benchmark:** Import raw/grouped synthetic benchmark CSV files and inspect research tables/charts.
9. **Telemetry:** Inspect optional MQTT subscriber status and recent receive-only observations.

### 6.2 Frontend engineering rules

- React components should be reusable and separated from API access.
- Put API calls in a dedicated service module.
- Use Tailwind CSS for responsive layouts and consistent styling.
- Use Chart.js for line/bar charts.
- Show loading, empty, success, and API-error states.
- Never present synthetic scenario results as live telemetry.
- Configure the API base URL through a Vite environment variable; do not hardcode a production server address.

## 7. Optional IoT architecture

The optional receive-only telemetry path is implemented in software. When `MQTT_ENABLED=true`, FastAPI starts a Paho MQTT subscriber, validates JSON messages using `TelemetryMessage`, and stores accepted observations in PostgreSQL. The React Telemetry page reads subscriber status and recent records. The ESP32 starter sketch publishes site-meter telemetry only when a calibrated sensor adapter is supplied; its default sensor function intentionally returns no reading.

This is not a validated hardware integration. Broker connectivity, credentials, TLS configuration, ESP32 compilation, sensor calibration, electrical isolation and end-to-end hardware tests remain deployment tasks. There is no MQTT command publisher or physical charger-control path. Any future command channel requires a separately designed security, authorization, acknowledgement and fail-safe architecture.

## 8. Synthetic demonstration scenario

The bundled 24-hour scenario uses this illustrative building-load profile in kW:

`[38,35,33,32,32,35,42,50,58,62,65,67,68,66,64,63,66,72,80,84,78,65,52,44]`

- Site import limit: 100 kW
- Slot length: 60 minutes
- EVs: six synthetic apartment/IT park requests
- Total requested energy: 128 kWh

The scenario exists to test the software workflow and demonstrate how coincident charging can create a peak. It is not measured local utility data. Recompute metrics using the current OR-Tools implementation; do not reuse historical heuristic-scheduler results as if they were current OR-Tools results.

### 8.1 Historical result from the retired heuristic scheduler

Before the migration to OR-Tools, an isolated test of the previous deterministic heuristic reported an unmanaged peak of 109.1 kW, a coordinated peak of 100 kW, an 8.34% peak reduction, three unmanaged overload hours, zero coordinated overload hours, and 128 kWh delivered with no unmet energy for the synthetic 100 kW scenario. These figures are historical outputs from the retired scheduler only. They are not verified results of the current OR-Tools implementation and must not be presented as such. Re-run the current optimizer and record its actual output before using results in a presentation or report.

## 9. Deployment and local setup

### 9.1 Docker Compose (recommended)

From the repository root:

```bash
docker compose up --build
```

Expected local services:
- React dashboard: http://localhost:5173
- FastAPI: http://localhost:8000
- FastAPI docs: http://localhost:8000/docs
- PostgreSQL: localhost:5432

Stop services:

```bash
docker compose down
```

Remove database volume only when intentionally resetting local data:

```bash
docker compose down -v
```

### 9.2 Backend without Docker

Start PostgreSQL first and set `DATABASE_URL` to a PostgreSQL connection string. From `backend/`:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```

PowerShell activation:

```powershell
.venv\Scripts\Activate.ps1
```

### 9.3 Frontend without Docker

Start FastAPI at `http://localhost:8000`, then from `frontend/`:

```bash
npm install
npm run dev
```

The Vite development server proxies `/api/*` and `/health*` requests to FastAPI. For a non-default backend address, change the proxy target in `frontend/vite.config.js` or set `VITE_API_URL` to the backend origin.

### 9.4 Frontend production routing

The production Nginx container serves the built React application and reverse-proxies `/api/*` and `/health*` to the Compose `api` service. The browser therefore uses same-origin relative API paths; it does not need to resolve the internal Docker hostname. The Vite proxy provides the equivalent behavior during local development.

### 9.5 Environment configuration

Backend `.env.example` documents:
- `DATABASE_URL`: PostgreSQL connection string
- `SIMULATION_HISTORY_RETENTION_DAYS`, `SIMULATION_HISTORY_MAX_RECORDS`: optional history cleanup limits; zero disables each rule
- `MQTT_ENABLED`, `MQTT_BROKER_HOST`, `MQTT_BROKER_PORT`, `MQTT_TOPIC`, `MQTT_CLIENT_ID`, `MQTT_USERNAME`, `MQTT_PASSWORD`, `MQTT_TLS`: optional receive-only MQTT subscriber configuration; disabled by default

Never commit production credentials or real device secrets. The Docker Compose credentials are development-only defaults and must be replaced for any shared or deployed environment.

## 10. Testing and quality gates

### Backend tests

Run from `backend/` after PostgreSQL is available and `DATABASE_URL` is configured:

```bash
pip install -r requirements.txt
pytest -q
```

Current automated test coverage is intended to include:
- Site import limit enforcement
- Feasible energy delivery
- Infeasible energy reporting
- Duplicate EV ID rejection
- Invalid EV availability window rejection
- Supported slot duration validation
- Building-only overload visibility
- Empty EV fleet handling
- FastAPI health and PostgreSQL readiness
- EV create/list/delete and invalid input
- Site configuration read/write
- Load profile persistence and analytics
- Demo scenario optimization

GitHub Actions runs the backend suite with a PostgreSQL service on pushes and pull requests to `main`. The frontend workflow installs dependencies and builds the production bundle. A configured workflow is not proof of passing tests; record actual run results after inspecting GitHub Actions.

### Release gates

Do not mark a phase complete until:
1. Code is committed to the repository.
2. Relevant automated tests pass.
3. API behavior is verified.
4. Frontend integration is checked when applicable.
5. This document records the exact implementation and verification status.

## 11. Current implementation status

Status reflects committed code, not intended future work. Update this section after each development session.

| Workstream | Status | Notes |
|---|---|---|
| Approved technology stack | Complete | Stack fixed in Section 2 |
| Architecture | Documented | Logical architecture and target repository layout in this file |
| FastAPI backend foundation | Implemented | REST routes and Pydantic schemas are committed |
| PostgreSQL integration | Implemented, runtime verification pending | SQLAlchemy + psycopg; Compose readiness dependency added |
| OR-Tools CP-SAT optimizer | Implemented, execution verification pending | Two-stage weighted unmet-energy and load-shaping objective; finite EV input checks added |
| Pandas + NumPy analytics | Implemented in source | Descriptive load-profile statistics; latest full-suite CI verification pending |
| Backend automated tests | Implemented and CI-verified | Full pytest suite passes against PostgreSQL 16 in GitHub Actions |
| GitHub Actions PostgreSQL CI | Verified success | Backend workflow run `46495196024` passed on commit `c4c8c29` |
| GitHub Actions frontend build | Verified success | Frontend workflow run `46495195886` passed tests and the Vite production build on commit `c4c8c29` |
| React + Tailwind frontend | Implemented in source | Dashboard, EV management, load profile, simulation pages; API requests now use same-origin paths by default |
| Chart.js | Implemented in source | Shared charts plus benchmark visualizations; latest frontend build verification pending |
| Frontend API routing | Implemented in source | Vite development proxy and Nginx production reverse proxy route API and health requests to FastAPI |
| Docker Compose | Verified success | Integration workflow run `46495195866` built and started the stack, then verified API/DB/frontend proxy, optimization, history and persistence on commit `c4c8c29` |
| EV charging Gantt timeline | Implemented in source | Slot-level plan visualization; browser verification pending |
| Printable simulation report | Implemented in source | Browser Print / Save as PDF; browser acceptance pending |
| Scenario sensitivity workbench | Implemented in source | Sequential site-ceiling sweep; experiment results require review |
| Research benchmark analysis | Implemented in source | Local CSV analysis and Chart.js charts; no measured-site claim |
| PostgreSQL migrations and retention | Implemented in source | Tracked additive migrations and opt-in cleanup; DB upgrade validation pending |
| MQTT + ESP32 telemetry | Software path implemented | Receive-only subscriber, API, UI and reference sketch; hardware validation pending |
| Final end-to-end verification | CI-verified; manual browser acceptance pending | Docker integration covers API, PostgreSQL persistence, scheduler and frontend proxy; human browser review of new UX remains pending |

## 12. Known limitations and next actions

### Current limitations
- Synthetic data only; no live Bhubaneswar building/feeder telemetry.
- No transformer thermal, voltage-drop, phase-imbalance, relay-curve, or fault-current model.
- No actual charger/relay actuation.
- No ML load forecasting; Pandas/NumPy currently provide descriptive data analysis.
- Simulation results are persisted in PostgreSQL. Optional age/count retention runs when a new simulation is persisted; zero disables cleanup.
- Commit `c4c8c29` has passing backend, frontend and Docker integration workflows (runs `46495196024`, `46495195886`, `46495195866`). Re-run the workflows after subsequent changes; do not carry earlier results forward.
- Docker API proxy, simulation history/provenance and telemetry endpoint checks are covered by the Docker integration workflow and passed on `c4c8c29`.
- Manual browser acceptance of responsive layouts, dialogs and the command palette remains pending even though automated build and Docker checks pass.

### Next development order
1. Verify the backend pytest suite against PostgreSQL after the latest fixture/migration changes.
2. Verify the frontend Node regression suite and Vite production build.
3. Run the Docker integration workflow and confirm simulation history, provenance and telemetry API checks.
4. Validate additive migrations against a copy of an existing PostgreSQL database before any deployed upgrade.
5. Test MQTT broker connectivity, credentials and TLS in an explicitly configured environment; keep MQTT disabled otherwise.
6. Compile and bench-test the ESP32 reference sketch with a calibrated, isolated meter interface before claiming hardware validation.
7. Review benchmark CSV outputs and document the exact experiment configuration, trial counts and solver statuses.

## 13. Project handover rule

For future work, read this file first. Treat it as the authoritative project record. Continue from the first incomplete item in Section 12, preserve the approved technology stack, update this file after implementation, and never claim a feature or test is complete without verifying it.


## 14. Integration hardening update — 2026-11-30

### Changes committed
- Frontend API client now defaults to same-origin relative requests, handles network-level fetch failures with a clear user-facing message, and retains optional `VITE_API_URL` override support.
- Vite development server proxies `/api` and `/health` requests to the local FastAPI service.
- Added `frontend/nginx.conf` so the production Nginx container reverse-proxies API and health requests to the Docker Compose `api` service while serving the React SPA.
- Updated the frontend Dockerfile to install that Nginx configuration and added a container HTTP health check.
- Updated Docker Compose with configurable development PostgreSQL password, PostgreSQL readiness checks, FastAPI database-readiness health check, and readiness-based startup dependencies.
- Pydantic simulation slot duration now accepts only the optimizer's supported values: 15, 20, 30, and 60 minutes.
- EV names and request IDs are whitespace-trimmed; load profile values are checked for finite, non-negative numbers.
- Optimizer now validates EV identifiers, integer availability windows, and finite energy/power/priority values before constructing the CP-SAT model.
- Added regression tests for non-finite EV parameters, non-finite building load, unsupported API slot duration, and non-finite saved load profiles.

### Verification status
- GitHub source changes were committed to the existing `main` branch.
- No local Docker executable is available in the current execution environment; Docker Compose validation/build/runtime has not been performed here.
- Full backend pytest and frontend npm build have not been executed in this session. Their GitHub Actions status must be inspected before claiming success.
- Do not interpret committed tests or workflow configuration as evidence that the tests passed.


## 15. CI failure investigation and correction — 2026-11-30

### Observed GitHub Actions evidence
- Backend workflow run for commit `eebf8c59d4d1abde6644e9a70ca72c6c2ff91dc1` failed during pytest collection, before executing test cases.
- The recorded error was `ModuleNotFoundError: No module named 'app'` for `test_api.py`, `test_optimizer.py`, and the legacy `test_scheduler.py`.
- The PostgreSQL service initialized and became ready; dependency installation completed successfully. The failure was Python module discovery, not a database connection or OR-Tools runtime failure.
- Frontend production build workflow for the same commit completed successfully.

### Corrective changes committed
- Added `backend/pytest.ini` with `pythonpath = .` and `testpaths = tests`, so the backend package root is explicitly available during test collection.
- Added `PYTHONPATH: .` to the backend GitHub Actions job environment as an explicit CI safeguard.

### Verification still required
- The corrective commit triggers a new backend CI run. Inspect its result and logs before marking backend tests as passing.
- Frontend CI had a successful production build on the preceding commit; confirm the new run remains green.
- No Docker Compose build or runtime test has yet been executed in this environment.


## 16. Persisted site capacity in simulation — 2026-11-30

- The Simulation screen now loads the saved site import capacity from `GET /api/site-config` alongside the bundled synthetic scenario.
- When the user runs a simulation, the frontend first saves the selected capacity through `PUT /api/site-config`, then submits the scenario to the optimizer.
- This keeps the Dashboard's configured capacity and the latest simulation capacity aligned across page reloads.
- Added an API regression test confirming that zero, negative, NaN, and infinite site capacities are rejected.
- The feature is committed; confirm the new frontend build and backend CI runs before treating it as verified.


## 17. Backend CI follow-up — 2026-11-30

- After fixing pytest import discovery, GitHub Actions collected and ran the suite: 22 tests passed and one failed.
- The remaining failure was in the test itself: the HTTP test client refuses to serialize Python `NaN` as strict JSON before the request reaches FastAPI. The API validator was therefore not being exercised by that test.
- Corrected non-finite-value API tests to send raw JSON tokens (`NaN`, `Infinity`, `-Infinity`) so FastAPI/Pydantic receives and rejects them at the request boundary.
- Replaced deprecated Pydantic `Field(strip_whitespace=True)` extras with `StringConstraints(strip_whitespace=True)` for EV names and request IDs.
- A fresh CI run is triggered by these commits; record the actual result before closing backend verification.


## 18. Safe validation error serialization — 2026-11-30

- The latest backend CI run reached 23 passing tests but exposed a production API defect: when Pydantic rejects NaN or Infinity, its validation error includes the non-finite input value. Starlette's strict JSON response encoder cannot serialize that value, so the expected 422 response became a 500.
- Added a FastAPI `RequestValidationError` handler that returns only each validation error's location, message, and type. It deliberately omits the raw input and other unsafe context.
- Strengthened API regression tests to assert that non-finite payloads return a valid 422 JSON response without echoing the invalid input.
- The correction is committed; a fresh CI run must pass before backend verification can be closed.


## 19. Docker integration CI added — 2026-11-30

- Added `.github/workflows/docker-integration.yml`.
- On pushes and pull requests to `main`, the workflow validates Compose configuration, builds the PostgreSQL/FastAPI/React-Nginx images, starts the complete stack, and smoke-tests the direct API readiness endpoint plus the frontend Nginx health/API reverse proxy.
- The workflow always tears down containers and its temporary database volume.
- This CI workflow is now configured; its first execution result is pending and must be checked before claiming Docker integration is verified.


## 20. Expanded optimizer acceptance tests — 2026-11-30

- Added a regression test asserting that every EV's charging schedule is zero outside its arrival/departure window and never exceeds its charger rating.
- Strengthened the demo API test to verify a valid CP-SAT solver status, the 100 kW coordinated site limit, the 128 kWh requested-energy total, and exact delivered-plus-unmet energy accounting.
- GitHub Actions verified the expanded suite: 35 backend tests passed, the frontend production build passed, and the Docker Compose integration smoke test passed.


## 22. User-managed EV charging scenario — 2026-11-30

### Backend changes committed
- Extended the PostgreSQL EV entity with `arrival_slot`, `departure_slot`, `required_energy_kwh`, and `priority`.
- Added additive PostgreSQL `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements at application startup so existing EV tables gain the new columns with safe defaults.
- Extended Pydantic EV create/read schemas with validation for positive charging power/energy/priority, valid availability windows, and requested energy not exceeding battery capacity.
- EV names are checked for duplicates before insertion.
- Added `GET /api/simulation/registered-scenario`, which assembles the saved EV requests, saved building load profile, and persisted site capacity into a scheduler-compatible request.
- The registered-scenario endpoint reports clear conflicts when EV records or a load profile are missing, duplicate EV names exist, or EV availability does not fit the saved profile horizon.
- Saved profile values use the configured site slot duration (15, 20, 30, or 60 minutes), defaulting to 60 minutes.

### Frontend changes committed
- EV Management now collects arrival slot, exclusive departure slot, requested energy, and scheduling priority in addition to battery capacity and charger rating.
- Registered EV list now displays energy request and availability window.
- Simulation now supports both the synthetic demonstration scenario and a custom scenario assembled from saved PostgreSQL data.
- Added a refresh action for saved site data and clear guidance when the required EV/profile data is not yet available.
- The selected site limit continues to be persisted before the optimizer runs.

### New acceptance tests committed
- EV charging request fields persist and are returned by the API.
- Registered scenario uses the saved site limit, building load, and EV request fields.
- Missing EV/profile data is reported as a conflict.
- Duplicate EV names are rejected.
- Invalid energy/battery combinations and invalid availability windows are rejected.
- Registered scenario can be submitted to OR-Tools and respects the site import limit.

### Verification
- The backend, frontend, and Docker integration workflows were green on the preceding milestone. These new backend/frontend changes have triggered fresh CI runs; do not mark this feature verified until those runs complete successfully.


## 23. User-managed scenario verification — 2026-11-30

The user-managed EV scenario feature is now verified in GitHub Actions on commit `20fa16ea9f3dbbe568250fad48141e4f2811d171`.

| Workflow | Result | Evidence |
|---|---|---|
| Backend/PostgreSQL tests | **34 passed, 1 warning** | [Run 46380479100](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46380479100) |
| React production build | **Passed** | [Run 46380479108](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46380479108) |
| Docker Compose build and smoke test | **Passed** | [Run 46380479022](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46380479022) |

The backend acceptance suite now covers EV request persistence, custom scenario assembly from PostgreSQL, custom scenario optimization, missing data, duplicate names, invalid EV windows, battery-energy validation, and site-capacity enforcement. The Docker workflow confirms the new database columns and startup migration do not prevent the full service stack from starting.

### Current user workflow
1. Open EV Management and register each EV with battery capacity, charger rating, arrival slot, departure slot, requested energy, and priority.
2. Open Load Profile, select the time-slot duration (15, 20, 30, or 60 minutes), and save the building demand values.
3. Open Simulation and select **Use my saved site data**.
4. Set the site import limit and run OR-Tools.
5. Review unmanaged/coordinated demand, peak reduction, energy delivered/unmet, and per-EV charging schedules.

### Remaining product improvements
- Add edit/update support for registered EV records.
- Add persistence for simulation runs and historical comparisons.
- Perform manual browser acceptance testing on desktop and mobile.
- Add optional MQTT/ESP32 telemetry only after the user-managed software workflow is stable.


## 24. Configurable time-slot resolution — 2026-11-30

### Backend
- Added `SiteConfig.slot_minutes` to persist the time resolution associated with the saved building profile.
- Added an additive PostgreSQL migration for existing installations, defaulting the new field to 60 minutes.
- Extended site-config GET/PUT responses and validation to support only 15, 20, 30, or 60 minutes.
- Registered-scenario generation now uses the persisted time resolution instead of assuming hourly data.

### Frontend
- Load Profile now lets the operator select 15-, 20-, 30-, or 60-minute slots and save that resolution with the site import limit.
- Simulation uses the saved slot duration for custom site scenarios and persists the selected scenario resolution when saving site settings.
- EV Management guidance now explains that arrival/departure indices follow the selected profile resolution rather than assuming hours.

### Tests
- Added API assertions for default 60-minute resolution, custom 15-minute resolution, and rejection of unsupported slot durations.
- Updated the custom registered-scenario optimization test to use a feasible 2 kWh request over three 15-minute slots.
- GitHub Actions verified this feature: 35 backend tests passed, the frontend production build passed, and Docker Compose image build/startup/API proxy smoke tests passed.


### Time-slot resolution verification evidence
- Backend/PostgreSQL: [run 46381036156](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46381036156) — 35 passed, 1 warning.
- Frontend production build: [run 46381036305](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46381036305) — passed.
- Docker Compose integration: [run 46381036246](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46381036246) — image build, stack startup, database readiness, API health proxy, and demo endpoint proxy passed.


## 18. CI verification milestone — 2026-11-30

### Verified GitHub Actions results

The following three workflows completed successfully for commit `239aeacf`:

| Workflow | Result | Verified steps |
|---|---|---|
| MegaVolt backend CI | Passed | PostgreSQL service ready, dependencies installed, `pytest -q` completed successfully |
| MegaVolt frontend build | Passed | Node 22 setup, `npm install`, `npm run build` completed successfully |
| MegaVolt Docker integration | Passed | Compose configuration validation, image builds, full stack startup, API/database readiness, and frontend reverse-proxy checks |

Run references:
- Backend: https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46381253163
- Frontend: https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46381253105
- Docker integration: https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46381253055

These results establish that the backend test suite, frontend production build, and basic Docker stack startup passed in GitHub-hosted runners. They do not imply that a physical EV charger, MQTT device, or electrical protection hardware has been tested.

### Expanded Docker end-to-end verification

The Docker integration workflow has now been extended beyond the original health checks. The new checks:
1. Register a test EV through the frontend's same-origin API route.
2. Save a building-load profile.
3. Save site capacity and 15-minute slot resolution.
4. Retrieve the registered scenario assembled from PostgreSQL records.
5. Run the OR-Tools optimizer and assert the requested energy is delivered without exceeding the configured site limit.
6. Restart the API container and verify the EV and load-profile records remain available from PostgreSQL.

The expanded workflow was committed after the successful run above. Its new run must complete successfully before these additional end-to-end assertions are marked verified.

### Current implementation notes

- EV registration stores battery capacity, maximum charger power, arrival slot, exclusive departure slot, requested energy, and scheduling priority.
- The registered-scenario endpoint combines EV requests, saved building-load values, and site configuration into one optimizer input.
- Site configuration persists both the site import limit and slot duration.
- EV names are unique; requested energy cannot exceed declared battery capacity; availability windows must be valid and fit within the saved load-profile horizon.
- PostgreSQL schema compatibility currently uses additive `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` statements during API startup. This is a lightweight prototype migration approach; a formal migration framework is not part of the approved stack and should not be added without approval.
- Simulation output is returned to the frontend but is not yet stored as historical simulation records.

### Next verification steps

1. Confirm the expanded Docker integration workflow succeeds, including optimizer and persistence assertions.
2. Add API regression coverage for EV deletion not affecting unrelated records and for invalid registered-scenario edge cases as needed.
3. Verify UI workflow manually or with browser automation where available: register EV, save load profile, switch to saved-site scenario, run optimization, and inspect result metrics.
4. Review accessibility, responsive behavior, and error/loading states.
5. Decide whether simulation history is required for the final hackathon scope before implementing it.


## 25. Latest CI verification and time-axis clarity — 2026-11-30

### Verified latest GitHub Actions results

All three workflows completed successfully for commit `bd15f4874f42ac4bf79136f47a8f5ac9d290f961`:

| Workflow | Result | Evidence |
|---|---|---|
| Backend/PostgreSQL tests | Passed | [Run 46383096799](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46383096799) |
| React production build | Passed | [Run 46383096715](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46383096715) |
| Docker Compose end-to-end integration | Passed | [Run 46383096678](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46383096678) |

The expanded Docker workflow successfully registered a test EV through the frontend Nginx API proxy, saved a building-load profile and site settings, assembled the registered scenario from PostgreSQL, ran the OR-Tools optimizer, checked delivered energy and the configured site limit, restarted the API container, and verified that EV/profile records remained persisted.

### Frontend time-axis improvement

- Dashboard and Simulation charts now display 24-hour clock labels derived from the configured slot duration (15, 20, 30, or 60 minutes), rather than incorrectly treating every slot as one hour.
- The chart time labels are display labels only; the optimizer's slot-index and energy calculations are unchanged.

### Remaining acceptance work

- Run manual browser acceptance tests on desktop and mobile.
- Add EV edit/update support only if required by the final workflow.
- Decide whether persistent simulation history is necessary before implementing it.
- Keep MQTT/ESP32 optional and out of the critical path until the software workflow is stable.


## 26. EV request editing — 2026-11-30

### Backend
- Added `PUT /api/evs/{ev_id}` to update an existing EV name, battery capacity, charger power, arrival/departure slots, requested energy, and scheduling priority.
- Reuses the EV registration Pydantic validation rules.
- Returns 404 for an unknown EV and 409 when the requested name belongs to another EV.
- Updates the existing PostgreSQL record rather than deleting/recreating it.

### Frontend
- EV Management now provides an Edit action for each registered vehicle.
- Selecting Edit pre-fills the form; Save changes submits the update and refreshes the persisted fleet list.
- Cancel edit restores the blank registration form.
- Existing registration and deletion flows remain available.

### Regression coverage
- Added API tests for persisted field updates, duplicate-name conflicts, missing EV IDs, and invalid charging requests.
- Backend, frontend, and Docker CI must pass on the resulting commit before this milestone is considered verified.


## 27. EV editor edge-case hardening and CI verification — 2026-11-30

### EV management correction
- Deleting an EV that is currently open in the edit form now clears the edit state and resets the form.
- This prevents a stale editor from submitting an update for a record that has already been deleted.
- Existing delete confirmation, API error handling, and list refresh behavior are preserved.

### Verification evidence for the preceding integrated release
All three GitHub Actions workflows completed successfully for commit `155845ca672673763c4d625026d8cb13558f7944`:

| Workflow | Result | Evidence |
|---|---|---|
| Backend/PostgreSQL tests | Passed | [Run 46384578767](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46384578767) |
| React production build | Passed | [Run 46384578776](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46384578776) |
| Docker Compose integration | Passed | [Run 46384579022](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46384579022) |

The Docker integration run completed successfully with the expanded stack checks. The EV edit endpoint and frontend edit workflow are included in the verified release. The editor deletion edge-case correction in this section is a subsequent small frontend change; its own CI results must be checked separately.

### Remaining acceptance work
- Perform manual browser acceptance testing on desktop and mobile.
- Confirm the full operator workflow with representative project data: register/update EVs, save site settings and building profile, run the registered-site optimizer, and review the resulting schedule.
- Decide whether persistent simulation history is required for the hackathon deliverable before adding it.
- Keep physical MQTT/ESP32 integration optional and clearly separate from the verified software-only demonstration.


## 28. Load-profile and EV-window consistency — 2026-11-30

### Backend protection
- The load-profile save endpoint now checks all registered EV departure slots before replacing the existing profile.
- If the proposed profile is shorter than an EV's exclusive departure slot, the API returns HTTP 409 with the affected EV name, required departure slot, and corrective action.
- The validation runs before deleting or inserting load points, so a rejected shorter profile leaves the previously saved PostgreSQL profile unchanged.

### Frontend validation
- Load Profile now validates the site import capacity as a finite positive number before sending either save request.
- This avoids saving a new load profile when the capacity field is invalid.

### Regression test
- Added a backend API test that saves an existing profile, registers an EV whose departure slot requires that horizon, attempts to save a shorter profile, and verifies both the 409 response and preservation of the original profile.
- GitHub Actions results for these latest changes are pending; do not mark this milestone verified until backend, frontend, and Docker workflows complete successfully.

- Load Profile now explicitly warns that changing slot duration changes the real-time interpretation of all registered EV arrival/departure indices; operators should review EV requests after changing the resolution.


## 29. Backend CI correction and optimizer status semantics — 2026-11-30

- Updated the registered-scenario/profile-horizon regression test to match the API's current validation boundary: when a proposed building-load profile is shorter than a registered EV's departure slot, `POST /api/load-profile` rejects the change with HTTP 409 Conflict before replacing the existing profile. The test now asserts this conflict and identifies the incompatible EV.
- Corrected the OR-Tools result status for the two-stage lexicographic objective. The first stage minimizes weighted unmet energy; the second stage minimizes charging cost while preserving the first-stage incumbent. The overall result is now labelled `OPTIMAL` only when **both** stages return CP-SAT `OPTIMAL`; if either stage returns only `FEASIBLE`, the overall result is `FEASIBLE`. This prevents the API and UI from overstating proof of optimality.
- The solver's per-stage time limit remains 8 seconds. A `FEASIBLE` result is a valid incumbent schedule, but optimality has not been proven for the complete two-stage objective.
- Verification is pending for the latest commits; consult the GitHub Actions workflows before treating this milestone as CI-verified.

 
## 30. Indian EV charging regulatory framework and academic foundation — 2026-11-30

This section records the Indian legal/regulatory context and the academic literature that informed MegaVolt's problem definition, architecture and optimization approach. It distinguishes requirements relevant to a real charging installation from functions actually implemented by this software prototype.

### 30.1 Indian legal and regulatory framework relevant to MegaVolt

#### A. Ministry of Power — Guidelines for Installation and Operation of Electric Vehicle Charging Infrastructure, 2024

- Issued by the Government of India, Ministry of Power on **17 September 2024**. The 2024 guidelines supersede earlier Ministry of Power versions and expressly cover private parking, office buildings, educational institutions, hospitals and group housing societies, in addition to public charging locations.
- The guidelines define a **Charger Management System (CMS)** as a system used by fleet operators, charge point operators and others to monitor and optimize EV charging operations. They define **smart charging** as optimization according to distribution-grid constraints, renewable-energy availability and customer preferences, with stated benefits including reduced transformer-overloading requirements and mitigation of voltage fluctuations.
- The guidelines describe EV charging infrastructure as including a Power Management System for energy optimization, energy distribution and grid stability. They also state an objective of preparing the electricity grid for increased EV demand and encouraging charging during solar hours.
- The guidelines state that setting up and operating EV charging stations is a **de-licensed activity**, subject to compliance with the guidelines and applicable technical/safety requirements. They also address electricity connections, metering, tariffs, charger standards and connectivity.

**How this informs MegaVolt:** This is the most directly relevant policy basis for our use case: residential apartments and office/IT-park campuses are explicitly within the guideline's applicability. MegaVolt's software acts as a prototype supervisory scheduling / energy-management layer: it accepts a site import-capacity setting, a building-load profile and EV arrival/departure/energy requests, then calculates a coordinated charging schedule. The connection to the CMS and smart-charging concepts is conceptual and architectural; MegaVolt is not itself a licensed electricity distributor, public charge-point operator or certified CMS product.

**What we use in the implementation:**
- Site-level capacity constraint and coordinated EV charging to represent grid-aware demand management.
- Building demand plus EV demand as the combined site-load quantity used for scheduling and comparison.
- EV availability windows and requested energy to represent customer charging requirements.
- A configurable slot resolution and load profile so the operator can test different demand patterns.
- A future extension point for solar-hour / renewable-aware scheduling; this is **not yet implemented** as a solar forecast or renewable dispatch model.

The guideline's tariff provisions (including time-of-day treatment) are regulatory context only. MegaVolt does not calculate a compliant consumer bill, determine a DISCOM tariff, or claim that its slot-cost objective reproduces the notified tariff structure. The 2024 guideline text provides a tariff framework through 31 March 2028; actual applicability and state implementation must be checked against the relevant State Electricity Regulatory Commission and DISCOM orders at deployment time.

#### B. Electricity Act, 2003 and electricity-connection framework

- The Ministry of Power's 2024 guideline is issued under the wider Indian electricity framework and explicitly states the de-licensed nature of EV charging-station setup and operation.
- The 2024 guideline links new electricity connections to the **Electricity (Rights of Consumers) Rules, 2020**, as amended, and specifies connection-related procedures and timelines. It also provides for a separate LT connection up to 150 kW for an EV charging station where the prescribed conditions and application route are met.

**How this informs MegaVolt:** The project assumes a site has an authorized electrical connection and a defined import-capacity value supplied by the site operator / electrical design. The configured site_limit_kw is an operational scheduling ceiling for the simulation. It is **not** a legal entitlement to a particular sanctioned load, a substitute for a DISCOM connection approval, or proof that a site's existing electrical infrastructure can safely support that value.

#### C. Central Electricity Authority — Measures relating to Safety and Electric Supply Regulations, 2023

- The CEA regulations are made under the Electricity Act, 2003. Chapter XI (regulations 123–128) sets additional safety requirements for EV charging stations, in addition to the general electrical-safety provisions.
- The provisions address, among other things, input/output overload protection, charging-point installation and connection practices, lightning protection, protection against uncontrolled reverse power flow, dedicated sub-circuits and overcurrent protection, coordination of protective devices, earth-continuity monitoring, fire prevention, testing and retention of inspection/test records.

**How this informs MegaVolt:** These requirements establish why an EV charging coordination solution must be treated as part of a wider electrical installation and safety regime. They inform the project's risk statement and future integration requirements: a production deployment would need suitably designed and certified EVSE, protection, earthing, fire-safety measures, inspection and testing by competent parties. MegaVolt's current OR-Tools scheduler does **not** implement or certify any of those protections. It does not operate breakers, relays, contactors or chargers, and it does not perform protection coordination, fault analysis, earthing verification, thermal analysis or fire-safety monitoring.

**2026 amendment note:** The CEA (Measures relating to Safety and Electric Supply) Amendment Regulations, 2026 have been notified with commencement on **1 April 2027**. As of this documentation date (30 November 2026), those amendments are not yet in force. The amendment primarily introduces battery-energy-storage-system definitions and additional BESS safety provisions; it should not be represented as an already-operative change to the EV charging requirements. Any future deployment or project update after commencement must re-check the consolidated regulations.

#### D. State-level rules and local approvals

Electricity supply, distribution connection conditions, tariff orders and local implementation involve the relevant State Electricity Regulatory Commission and Distribution Licensee. For a real installation in Odisha, the applicable OERC orders, the relevant DISCOM's supply code / connection procedure, sanctioned-load conditions, metering requirements and local building/fire permissions must be checked before commissioning. MegaVolt currently uses a user-configured site limit and synthetic/demo profiles; it does not connect to an Odisha DISCOM or validate a site's sanctioned load.

### 30.2 Regulatory-to-feature traceability

| Regulatory / policy context | Relevance to the problem | MegaVolt treatment | Boundary / not claimed |
|---|---|---|---|
| MoP EVCI Guidelines 2024: residential group housing and office buildings are in scope | Apartments and IT-park campuses are valid deployment contexts | Both are the target site types in the use case | No real site has been commissioned or approved |
| MoP definition of CMS and smart charging | Monitoring and optimizing EV charging against grid constraints and user needs | OR-Tools schedules EV power against building demand, site limit and EV availability | No certified CMS, charger protocol integration or live telemetry |
| MoP objective to prepare the grid for rising EV demand | Avoid coincident charging peaks | Compare unmanaged and coordinated site-load profiles | No distribution-network power-flow simulation |
| MoP encouragement of solar-hour charging | Potential future demand shifting toward renewable availability | Kept as a future enhancement | No solar forecast, PV model or tariff-compliant dispatch currently |
| CEA 2023 EV charging safety requirements | Real charging equipment needs independent electrical safety systems | Documented as deployment prerequisites and explicit scope limits | No relay/protection, earthing, fire, thermal or EVSE safety certification |
| Electricity Act / consumer connection framework | A site needs an authorized supply connection and suitable sanctioned capacity | Operator supplies a configured site-capacity ceiling | No connection application, sanctioned-load verification or DISCOM integration |
| Odisha state regulatory / DISCOM conditions | Local connection, tariff and building requirements govern actual deployment | Identified as pre-deployment verification | Not encoded as legal rules or tariff engine |

### 30.3 Academic foundation and research literature used in the project

**Primary academic reference used for the project's research direction:**

Kishor, N., and Fraile-Ardanuy, J. (eds.). (2019). *ICT for Electric Vehicle Integration with the Smart Grid*. The Institution of Engineering and Technology (IET), 442 pages. ISBN 978-1-78561-762-1.

This IET edited research volume was used as the project's principal academic foundation for understanding EV-grid integration, communication-enabled charging infrastructure, smart charging and optimization. It is an edited academic book, **not a thesis/dissertation**; it should be cited by its correct bibliographic identity in the final report unless the team separately supplies a specific thesis document.

The book's stated coverage includes transport / energy-system modelling, simulation and optimization, online vehicle control, estimation and prediction, energy-system planning, and smart-grid services such as smart charging. The project research notes drawn from the book also focused on M2M communication, cloud-enabled EV charging, demand management, home energy management, MILP-based scheduling, power balance and state-of-charge (SOC) concepts.

**How the academic work shaped MegaVolt:**
1. **Problem formulation:** The research context highlights that uncontrolled EV charging adds a new, time-varying load to distribution systems. This informed the focus on coincident apartment / campus charging demand rather than treating every EV as an isolated charger.
2. **Power-balance thinking:** The project expresses the site constraint as P_building(t) + Σ P_EV,i(t) ≤ P_site_limit(t). This is a simplified site-level power-balance constraint inspired by smart-grid demand-management concepts; it is not a full feeder or network power-flow equation.
3. **Optimization approach:** The literature's treatment of scheduling and mathematical optimization informed the use of Google OR-Tools CP-SAT. MegaVolt first minimizes priority-weighted unmet energy and then minimizes a load-sensitive charging cost while preserving the first-stage result. This is our implemented two-stage integer optimization model; it should not be described as a reproduced MILP formulation from the book.
4. **User constraints:** EV arrival time, departure time, requested energy and charger rating represent the scheduling requirements of EV owners. SOC is a relevant concept in the wider literature, but the current product accepts requested energy and does not estimate live battery SOC.
5. **ICT / architecture direction:** The book's emphasis on communication and information architectures supports the longer-term rationale for a backend API and optional MQTT/ESP32 integration. The current prototype uses REST APIs and PostgreSQL; live M2M communication, cloud-to-charger control and MQTT/ESP32 hardware integration are not currently implemented.
6. **Evaluation:** The project compares an unmanaged charging baseline with the coordinated schedule using peak demand, overload slots/duration, delivered energy, unmet energy and completion rate. These are project-defined simulation metrics used to evaluate the scheduling method, not measured results from the IET book or a live utility network.

**Academic integrity and evidence boundary:** The IET book provides the conceptual and research foundation; it does not validate MegaVolt's code, data, optimization output or claimed performance. The project implementation, constraints, assumptions, synthetic test scenarios and measured CI evidence are our own. Cite the book in the literature-review / references section and cite the Ministry of Power and CEA instruments separately in the regulatory framework section. Do not attribute a specific algorithm, result or numerical improvement to the book unless the relevant chapter/page has been independently checked.

### 30.4 Reference links

1. Ministry of Power, Government of India. (17 September 2024). *Guidelines for Installation and Operation of Electric Vehicle Charging Infrastructure-2024*. Official PDF: https://beeindia.gov.in/sites/default/files/Guidelines%20and%20Standards%20for%20EVCI%20dated%2017-09-2024_compressed.pdf
2. Central Electricity Authority. *Central Electricity Authority (Measures relating to Safety and Electric Supply) Regulations, 2023*. Official CEA regulations index: https://www.cea.nic.in/regulations-subcategory/e089d2b8-8f0d-4428-a927-c3c450011131?lang=en
3. Central Electricity Authority. *Central Electricity Authority (Measures relating to Safety and Electric Supply) Amendment Regulations, 2026* (not in force until 1 April 2027). Official Gazette: https://egazette.gov.in/WriteReadData/2026/271455.pdf
4. Bureau of Energy Efficiency, Ministry of Power. *E-Mobility / EV charging guidelines and standards repository*: https://www.beeindia.gov.in/show_content.php?lang=1&level=2&lid=67&ls_id=345
5. The Institution of Engineering and Technology. *ICT for Electric Vehicle Integration with the Smart Grid* (2019), edited by Nand Kishor and Jesús Fraile-Ardanuy: https://shop.theiet.org/ict-for-electric-vehicle-integration-with-the-smart-grid
6. Press Information Bureau, Ministry of Heavy Industries. *Installation of EV Charging Stations* (9 December 2025), summarizing the 2024 guidelines and PM E-DRIVE charging-infrastructure support: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2200851&lang=1&reg=6

**Use note:** This documentation is a technical project summary, not legal advice. Before any real installation or commercial operation, verify the latest consolidated central regulations, Odisha-specific regulatory orders, DISCOM requirements, applicable BIS standards, building/fire approvals and professional electrical design requirements.


## 31. Literature review, research gap and research methodology — 2026-11-30

This section converts the academic foundation in Section 30 into a clear research structure for the report. It distinguishes the project's own implementation from concepts found in the literature.

### 31.1 Literature review synthesis

The primary academic source used by the team is Kishor and Fraile-Ardanuy (eds.), *ICT for Electric Vehicle Integration with the Smart Grid* (IET, 2019). The following table synthesizes the themes captured in the team's research notes; it is not a claim that every item is a verbatim finding or a particular algorithm from the book.

| Literature theme | Engineering relevance | MegaVolt application |
|---|---|---|
| EV integration with the smart grid | EV charging introduces time-varying demand that must be considered alongside other loads | EV charging is modelled as additional demand on a building-load profile |
| M2M communication and smart metering | Measurements and communication can support monitoring and coordinated decisions | REST API and PostgreSQL provide the current software data path; MQTT, ESP32 and live meter data remain future work |
| Cloud-enabled charging management | A centralized service can receive charging requests and calculate schedules | FastAPI hosts the scheduling API and OR-Tools service |
| Demand-side management and aggregation | Multiple EV requests can be considered together rather than independently | The optimizer allocates charging power across the registered EV fleet |
| Home energy management and user requirements | Charging must respect availability and energy needs | Each EV has arrival/departure slots, requested energy, charger power and priority |
| Mathematical optimization / MILP concepts | Decision variables and constraints provide a systematic scheduling framework | MegaVolt implements an integer CP-SAT model; it does not claim to reproduce a specific MILP from the book |
| Power balance and SOC | Charging demand must be reconciled with available supply and battery requirements | A simplified site-capacity constraint and requested-energy accounting are used; live SOC estimation is not implemented |

### 31.2 Research gap

The scoped problem is that multiple apartment or campus EVs may charge concurrently while the site also serves non-EV building demand. A site operator needs a way to compare unmanaged charging with a coordinated schedule using the site's demand profile, an operational capacity ceiling and each EV's charging requirements.

**Research question:** How can a software-based scheduling method coordinate multiple EV charging requests against a time-varying building load and a configurable site import limit, while respecting EV availability and requested-energy constraints, and quantify the difference from an unmanaged baseline?

The project does not claim that no prior EV charging scheduler exists. Its contribution is an integrated, inspectable demonstration of this use case using the approved stack, persistent site inputs, a two-stage CP-SAT scheduling process and a user-facing comparison workflow.

### 31.3 Research objectives

1. Represent an apartment/campus site using a building-load profile and configurable site import limit.
2. Represent EV sessions using charger rating, arrival/departure window, requested energy and priority.
3. Generate unmanaged and coordinated charging profiles.
4. Enforce site capacity and EV operating constraints wherever a feasible schedule exists.
5. Quantify peak demand, overload duration, energy delivered and unmet energy.
6. Deliver the workflow through React, FastAPI and PostgreSQL.

Questions to evaluate experimentally include how site capacity, building-load shape, fleet size and EV availability affect feasibility, completion rate and peak demand. These are research questions, not pre-established performance claims.

### 31.4 Mathematical formulation of the implemented model

Let (i\in I) denote EVs and (t\in T) time slots. Let (B_t) be building demand in kW, (C) the configured site import limit in kW, (R_i) the EV charger rating in kW, (a_i) the inclusive arrival slot, (d_i) the exclusive departure slot, (E_i^{req}) requested energy in kWh, and \(\Delta\) slot duration in minutes. Let (x_{i,t}\) be the non-negative integer charging-power decision in watts.

**Site capacity**

\[
B_t+\sum_{i\in I}\frac{x_{i,t}}{1000}\le C
\qquad \forall t\in T
\]

**Charger rating and availability**

\[
0\le x_{i,t}\le 1000R_i
\qquad \forall i,\ t\in[a_i,d_i)
\]

\[
x_{i,t}=0
\qquad \forall i,\ t\notin[a_i,d_i)
\]

**Energy accounting**

\[
E_i^{del}=\frac{\Delta}{60,000}\sum_{t\in T}x_{i,t},
\quad
0\le E_i^{del}\le E_i^{req},
\quad
E_i^{unmet}=E_i^{req}-E_i^{del}
\]

The factor 60,000 converts watt-minutes to kWh. The implementation uses integer watts and watt-minutes for CP-SAT arithmetic.

**Implemented two-stage objective**

Stage 1 minimizes priority-weighted unmet energy:

\[
\min\sum_{i\in I}w_iE_i^{unmet}
\]

Stage 2 fixes the best unmet-energy objective value found by Stage 1 and minimizes a slot cost favouring charging in lower-building-load slots. Overall solver status is OPTIMAL only when both stages prove optimality; otherwise a feasible incumbent is reported as FEASIBLE where applicable.

**Important boundary:** Stage 2 is a load-sensitive slot-cost objective, not direct minimization of the maximum combined site demand. Peak demand and peak reduction are evaluation metrics, not a guaranteed minimax objective. If building demand alone exceeds the configured limit, EV scheduling cannot remove that building-only overload; the condition remains visible. The configured site limit is not a verified transformer rating, sanctioned load or DISCOM-approved capacity.

### 31.5 Research methodology

The project uses a quantitative, simulation-based engineering methodology:

1. Select a building-load profile, site limit and slot duration. Clearly label demo inputs as synthetic.
2. Define EV charging requests with rated power, arrival slot, exclusive departure slot, requested energy and priority.
3. Validate numeric inputs, supported slot duration, unique EV identifiers and availability windows.
4. Construct the unmanaged baseline: each EV charges at rated power after arrival until its requested energy is delivered or it departs. This baseline does not coordinate against the site limit.
5. Run the two-stage OR-Tools CP-SAT optimizer.
6. Compare unmanaged and coordinated load curves using identical input data.
7. Calculate peak demand, peak reduction, overload slots/duration, delivered energy, unmet energy and completion rate.
8. Repeat controlled experiments by varying one input dimension at a time, such as site capacity or EV availability.
9. Record the scenario inputs, solver status, outputs and software version alongside every reported result.

### 31.6 Evaluation metrics

| Metric | Interpretation |
|---|---|
| Unmanaged peak (kW) | Maximum building plus baseline EV demand |
| Coordinated peak (kW) | Maximum building plus scheduled EV demand |
| Peak reduction (kW / %) | Difference between the two outputs for the same scenario; not proof of global peak optimality |
| Overload slots / duration | Number of slots and minutes above the configured site limit |
| Delivered energy (kWh) | Total EV energy served |
| Unmet energy (kWh) | Requested energy not delivered |
| Completion rate (%) | Delivered energy divided by requested energy, when the denominator is positive |
| Solver status | Whether optimality was proven or only a feasible incumbent was found |

The unmanaged and coordinated runs must use identical building demand, site limit, EV requests and slot duration. Report input conditions and solver status with the metrics. One synthetic scenario cannot establish performance for all real sites.

### 31.7 Assumptions and limitations

- Bundled data is synthetic, not measured Bhubaneswar or Odisha utility data.
- The model uses one aggregate site limit; it does not model feeder topology, power flow, voltage drop, phase imbalance or transformer thermal dynamics.
- No live smart-meter telemetry or charger actuation is implemented.
- EV requested energy is an input; SOC estimation, charging efficiency curves, tapering, temperature and battery degradation are not modelled.
- The slot cost is not a compliant tariff engine and does not establish minimum electricity bills.
- A FEASIBLE solver result is not an optimality proof.
- The unmanaged baseline is a deliberately simple rated-power policy, not a universal model of real user behaviour.
- Field conclusions require representative timestamped measurements, verified site capacity, real EV sessions and professional electrical review.

### 31.8 Validation required before stronger claims

1. Collect anonymized, timestamped building and EV charging data across representative weekdays, weekends and seasons.
2. Verify sanctioned load and site electrical constraints using authorized records and a competent electrical engineer.
3. Calibrate slot duration and charger assumptions against actual meters and EVSE.
4. Compare against transparent benchmark policies using identical input data.
5. Test multiple capacities and fleet sizes, including infeasible and building-only overload cases.
6. Report solver status, runtime and sensitivity to priority weights.
7. If forecasting is later added, use chronological train/validation/test splits and report MAE/RMSE only on out-of-sample data.
8. Treat MQTT/ESP32 and charger control as a separate hardware and safety-validation phase.

### 31.9 Defensible research contribution statement

> MegaVolt is a software prototype for capacity-aware EV charging coordination in residential apartment and IT-park campus scenarios. It combines a building-load profile, a configurable site import limit and individual EV charging requirements in a two-stage OR-Tools CP-SAT scheduling model. The prototype compares an unmanaged charging baseline with a coordinated schedule and reports demand, overload and energy-fulfilment metrics. Its academic direction is informed by research on ICT-enabled EV integration and smart-grid demand management, while its Indian deployment context is informed by the Ministry of Power's 2024 EV charging infrastructure guidelines and the CEA's 2023 electrical-safety regulations. Results demonstrate software behaviour on synthetic scenarios, not field-validated electrical performance.

### 31.10 Academic reference and citation integrity

Kishor, N., & Fraile-Ardanuy, J. (Eds.). (2019). *ICT for Electric Vehicle Integration with the Smart Grid*. The Institution of Engineering and Technology. ISBN 978-1-78561-762-1. https://shop.theiet.org/ict-for-electric-vehicle-integration-with-the-smart-grid

Cite this source as an edited academic book, not as a thesis or dissertation. If the team intended to use a separate thesis, add it only after its author, title, institution, year and document have been verified.


## 32. Optimizer objective regression tests — 2026-11-30

Two focused regression tests have been added to make the implemented two-stage objective observable and protect it from accidental changes:

1. **Priority allocation under scarcity:** two EVs each request 1 kWh in the same one-hour slot, while the site can supply only 1 kW of EV charging. The higher-priority request has priority 2 and the lower-priority request priority 1. The test verifies that the weighted-unmet-energy first stage serves the higher-priority request first and reports the lower-priority request's unmet energy.
2. **Load-sensitive slot selection:** one EV requests 2 kWh across two available one-hour slots. Both slots can meet the request, but the building load differs (1 kW versus 2 kW). The test verifies that the second-stage slot cost selects the lower-building-load slot when the unmet-energy objective is tied.

These are deterministic, small regression scenarios. They validate the documented priority and load-sensitive allocation behaviour; they do **not** establish that the optimizer globally minimizes the maximum site peak, nor do they constitute a broad performance benchmark across real sites.

The peak-reduction metric remains an outcome calculated after scheduling. A future peak-minimization experiment should compare the current two-stage model against a separately formulated minimax objective using identical input scenarios and should report solver status, runtime, delivered/unmet energy and peak metrics for both methods.

**Verification:** backend, frontend and Docker integration workflows for the test commit must all complete successfully before these regression additions are marked CI-verified.



## 33. Isolated minimax peak-demand benchmark — 2026-11-30

A separate benchmark-only implementation has been added at `backend/app/minimax_benchmark.py`. It is intentionally not wired into the production API or frontend and does not change the default scheduling behaviour.

### 33.1 Benchmark formulation

The benchmark uses the same integer-watt charging variables, watt-minute energy accounting, EV arrival/departure windows, charger-power limits, site-capacity headroom and priority-weighted unmet-energy first stage as the production optimizer. Its second stage fixes the best first-stage weighted unmet-energy value and minimizes an explicit peak-demand variable:

`minimize P_peak`

subject to, for every slot (t):

`P_peak >= P_building(t) + Σ P_EV,i(t)`

This makes the second-stage objective a true minimax objective over the modelled site-load slots. It is distinct from the production optimizer's load-sensitive linear slot cost.

### 33.2 Multi-scenario comparison protocol

The regression suite compares both objective variants on identical inputs and now includes the following controlled cases:

| Scenario | Building-load profile (kW) | Site limit (kW) | Fleet characteristic |
|---|---|---:|---|
| Evening-load peak | [1, 4, 1] | 6 | One EV with a flexible three-slot window |
| Mixed fleet | [2, 3, 1, 2] | 5 | Two EVs with different charger ratings and overlapping availability |
| Restricted windows | [1, 2, 1] | 3 | Two EVs with constrained, partially overlapping windows |

For each scenario, tests require the minimax solver to prove OPTIMALity, preserve the same total delivered and unmet energy as the production objective, produce a peak no higher than the production schedule, and respect the configured site limit. The earlier benchmark regression also checks per-EV availability and charger ratings.

The benchmark is isolated and currently intended for controlled experiments, not end-user scheduling. It records each stage's solver status, wall-clock runtime and combined solver runtime. Each stage has an independent eight-second solver limit; therefore a FEASIBLE result must not be presented as a proof of optimality. The current tests assert optimal status on these small scenarios and verify that runtime fields are populated with non-negative values. These measurements are scenario-level observations, not statistically meaningful runtime distributions. A larger generated scenario set and repeated trials are still required for a defensible performance study.

### 33.3 Interpretation and limitations

- The production optimizer remains the default. No API contract or UI behaviour has changed.
- These are small deterministic synthetic regression scenarios, not a statistically representative benchmark or evidence of real-site savings.
- Future evaluation should vary building-load shapes, EV fleet sizes, site limits, priorities, availability windows and slot durations.
- Report peak demand, energy delivered/unmet, solver status and runtime for both models on identical inputs.
- Neither objective models transformer thermal loading, voltage, phase imbalance, feeder power flow or protection behaviour.
- Synthetic benchmark results must remain labelled synthetic and must not be represented as measured Bhubaneswar site performance.


### 33.4 Repeatable synthetic benchmark runner

A standalone runner is available at `backend/scripts/benchmark_objectives.py`. From the `backend/` directory, execute:

```bash
python scripts/benchmark_objectives.py
```

The default experiment runs two deterministic trials for each combination of the default fleet sizes 2, 5 and 10 EVs, configured site scheduling limits of 6, 8 and 10 kW, medium EV availability windows and the default mixed-priority distribution. It uses an eight-slot synthetic building-load shape and 30-minute slots. The generated file is `backend/benchmark-results/objective-comparison.csv` when run from the backend directory. The output directory is created automatically and the CSV is an experiment artifact; it is not committed as a purported measurement.

Optional controls:

```bash
python scripts/benchmark_objectives.py --repeats 5 --fleet-sizes 2 5 10 20 --site-limits 6 8 10 12
python scripts/benchmark_objectives.py --repeats 3 --output benchmark-results/custom-run.csv
```

Each trial constructs one deterministic synthetic scenario and passes the exact same building profile, EV requests, priorities, availability windows, slot duration and site limit to both objective implementations. The CSV records each solver's status, runtime, coordinated peak, peak reduction against the production model's common unmanaged baseline, delivered energy and unmet energy. It also records the minimax stage statuses and stage runtimes, plus the minimax-minus-production peak difference.

Production runtime is measured as end-to-end wall-clock time around the production optimizer call. Minimax runtime fields are the benchmark module's two solver-stage wall-clock measurements; they are not directly identical timing scopes. Compare runtime cautiously and always report solver statuses. A FEASIBLE result does not prove objective optimality.

The runner is an experiment utility only. It does not alter the production scheduler, API, frontend or database. No benchmark output or performance conclusion is asserted in this documentation until the runner has been executed, its CSV reviewed, and the experiment repeated sufficiently to characterize variability. All generated scenarios are synthetic and must not be described as measured Bhubaneswar or Odisha site data.


### 33.5 Grouped benchmark summary

In addition to the raw trial-level CSV, the runner writes a companion file named `objective-comparison-summary.csv` beside it. This summary groups trials by EV fleet size and site limit and reports mean coordinated peaks, sample standard deviations, mean peak difference, delivered/unmet energy, mean runtime and runtime standard deviation. It also counts how many trials returned OPTIMAL status for each objective.

For a single trial, sample standard deviation is written as zero because there is no repeated sample from which to estimate variability. Increase `--repeats` before interpreting dispersion. The summary does not replace the raw CSV: retain both files so every aggregate can be traced to its deterministic trial seeds and solver statuses.

The production optimizer's reported wall-clock timing wraps its full function call, while minimax timing sums its two solver-stage measurements. These timing scopes are not perfectly identical; the summary is useful for exploratory comparison, not a controlled solver-runtime claim. Report this limitation alongside any academic table or chart.


### 33.6 Building-load profile sensitivity experiments

The benchmark runner now supports three named deterministic synthetic building-load shapes:

| Profile key | Shape | Purpose |
|---|---|---|
| `evening_peak` | Demand rises toward the middle of the eight-slot horizon and then falls | Explore an evening-coincident demand pattern |
| `morning_peak` | Demand is highest in the early slots and declines before a modest recovery | Test whether the objective comparison changes when the building peak occurs earlier |
| `flat` | Approximately constant demand across the horizon | Provide a low-variation reference case |

The profiles are illustrative inputs, not measured apartment, campus, Bhubaneswar or Odisha demand curves. Small deterministic jitter is applied using the scenario seed. The selected profile, EV availability mode and priority mode are included in every raw CSV row and are part of the summary grouping key, preventing results from different demand shapes or flexibility assumptions from being averaged together.

Run all three profile types with:

```bash
python scripts/benchmark_objectives.py --profiles evening_peak morning_peak flat --availability-modes flexible medium narrow
```

A broader experiment can combine profiles, fleet sizes, site limits and repeats:

```bash
python scripts/benchmark_objectives.py --profiles evening_peak morning_peak flat --fleet-sizes 2 5 10 20 --site-limits 6 8 10 12 --repeats 3
```

This example produces 144 paired trials (3 profiles × 4 fleet sizes × 4 site limits × 3 repeats), with two solver implementations per trial. Larger experiments can take materially longer because each optimizer stage has its own time limit. Begin with a smaller run, inspect solver statuses, then scale up.

Interpret each profile/fleet/capacity group separately. Do not pool distinct load profiles into a single average. A profile comparison tests sensitivity to the assumed shape; it does not establish the frequency or representativeness of that shape in real sites.


### 33.7 EV availability-window sensitivity experiments

The benchmark runner supports three deterministic EV connection-window modes across the eight-slot (four-hour) horizon:

| Mode | Availability window | Interpretation |
|---|---:|---|
| `flexible` | All 8 slots (4 hours) | EV is available throughout the complete modelled horizon |
| `medium` | 4–6 slots (2–3 hours) | EV has a moderately constrained connection window |
| `narrow` | 2–3 slots (1–1.5 hours) | EV has a short charging opportunity |

For medium and narrow modes, each EV receives a deterministic window generated from the trial seed. Requested energy is capped using the EV's rated power and available duration so each generated request is physically deliverable by that charger in isolation; site congestion can still make the fleet-level request infeasible. The modes are controlled synthetic assumptions, not measured user arrival/departure distributions.

Run an availability sensitivity experiment with:

```bash
python scripts/benchmark_objectives.py --availability-modes flexible medium narrow
```

Combine availability with building-load profiles, fleet sizes, site limits and repeated trials:

```bash
python scripts/benchmark_objectives.py \\
  --profiles evening_peak morning_peak flat \\
  --availability-modes flexible medium narrow \\
  --fleet-sizes 2 5 10 20 \\
  --site-limits 6 8 10 12 \\
  --repeats 3
```

This design yields 432 paired trials (3 profiles × 3 availability modes × 4 fleet sizes × 4 site limits × 3 repeats), with production and minimax objective runs for each paired input. Start with a smaller subset because each run invokes two optimizers and solver stages have time limits. The summary CSV groups by profile, availability mode and priority mode as well as fleet size and site limit. Interpret those groups separately; do not pool flexibility modes into one average.

The comparison should examine solver status, peak demand, peak reduction against the shared unmanaged baseline, delivered and unmet energy, and runtime. A shorter window can reduce the feasible charging opportunity, but no universal ranking between objectives is assumed. The production optimizer remains the production default; the minimax implementation remains benchmark-only. These synthetic trials do not demonstrate actual user behaviour or field performance.


### 33.8 EV priority-distribution sensitivity experiments

The runner now supports three priority patterns. These are controlled synthetic scenarios designed to expose the effect of the existing priority-weighted unmet-energy objective; they are not policy recommendations for deciding which real users deserve charging access.

| Mode | Generated priority weights | Interpretation |
|---|---|---|
| `uniform` | Every EV receives weight 1.0 | No priority differentiation |
| `mixed` | Each EV receives one of 1.0, 1.5 or 2.0 from the deterministic trial seed | Heterogeneous priority weights |
| `high_first` | The first ceiling-third of EV records receives 2.0; remaining EVs receive 1.0 | A deliberately concentrated high-priority group |

The first-third assignment is based on the generated EV record order, not on arrival time, identity, income, disability, medical need or any real-world protected characteristic. It is a synthetic stress case only. The mixed pattern preserves the default benchmark's previous random priority assignment. The production optimizer's priority-weighted unmet-energy objective and default API behaviour are unchanged.

Run all priority patterns with:

```bash
python scripts/benchmark_objectives.py --priority-modes uniform mixed high_first
```

A combined experiment across building-load profiles, availability windows, priority patterns, fleet sizes, site limits and repeats can be run as follows:

```bash
python scripts/benchmark_objectives.py \\
  --profiles evening_peak morning_peak flat \\
  --availability-modes flexible medium narrow \\
  --priority-modes uniform mixed high_first \\
  --fleet-sizes 2 5 10 20 \\
  --site-limits 6 8 10 12 \\
  --repeats 3
```

This full factorial design produces 1,296 paired trials (3 profiles × 3 availability modes × 3 priority modes × 4 fleet sizes × 4 site limits × 3 repeats), with both objective implementations evaluated on each paired scenario. The prior 432-trial availability experiment remains available by omitting `--priority-modes`, which defaults to `mixed`. Start with a small subset before scaling up because each trial invokes both optimization implementations and their solver stages may consume their configured time limits.

For each group, report the number of OPTIMAL and FEASIBLE results, peak demand, peak reduction against the shared unmanaged baseline, delivered and unmet energy, and runtime. Compare completion and unmet energy alongside demand metrics: a lower peak is not a useful result if it is achieved by silently sacrificing requested energy. Do not interpret the synthetic high-priority-first ordering as a fairness policy. A real deployment would require transparent, stakeholder-approved priority rules, auditable access controls and review for discriminatory outcomes.


## 34. Frontend usability and workflow improvements — 2026-11-30

The React frontend received a focused usability and visual-design update without changing the approved technology stack or backend API contracts.

### 34.1 Application shell and responsive navigation

- Reworked the application header and navigation into a consistent MegaVolt shell with a prototype-status indicator, clearer section hierarchy and responsive navigation controls.
- Added keyboard-visible focus styling, reduced-motion support and consistent panel, form and button treatments.
- Preserved the four existing workflows: Overview, EV fleet, Load profile and Simulation.

### 34.2 Dashboard capacity insights

- Added a manual refresh action that reloads API readiness, site configuration, registered EVs and the saved building profile.
- Added saved building peak, average demand, calculated remaining headroom and percentage utilization relative to the configured site scheduling ceiling.
- Added a capacity utilization bar and a warning when the saved building demand alone exceeds the configured ceiling. EV scheduling cannot solve a building-only overload.
- Added quick navigation to EV management, load profile editing and simulation.
- Retained latest simulation metrics and load-curve comparison on the dashboard.

The utilization calculation is a descriptive comparison of the saved building profile with the operator-configured scheduling ceiling. It is not transformer loading, a protection assessment, sanctioned-load verification or a real-time measurement.

### 34.3 EV fleet usability

- Added vehicle-name search and priority filters (all, high priority, standard priority).
- The visible fleet is sorted by descending priority and then vehicle name.
- Added summary cards for registered EV count, total requested energy and number of high-priority requests (weight at least 2.0).
- Added an explicit priority column to the vehicle table. Priority weights remain user-entered scheduling inputs; the UI does not infer personal characteristics or decide real-world eligibility.

### 34.4 Simulation result export

- Added a browser-side CSV export after a successful simulation.
- Each row represents one modelled time slot and includes slot index, time label, building demand, unmanaged aggregate demand, coordinated aggregate demand, configured site limit and one charging-power column per EV.
- Exported values are the simulation response, not a historical record or telemetry archive. The file is generated locally in the browser and is not persisted to PostgreSQL.

### 34.5 Scope and verification

- No new frontend framework, chart library, backend endpoint, telemetry integration or charger-control capability was introduced.
- The frontend still uses React, Tailwind CSS and Chart.js, with FastAPI as its API source.
- The site limit remains an operator-configured scheduling ceiling. Dashboard capacity indicators do not establish a transformer rating or DISCOM-approved capacity.
- Production browser interaction and visual acceptance should still be checked at desktop and mobile widths. A successful Vite build validates compilation, not every interactive browser state.
- GitHub Actions frontend build and Docker integration must be checked for this milestone before describing the UI update as CI-verified.


## 34. Persistent simulation history and comparison

### 34.1 Capability

Simulation results are now persisted in PostgreSQL after a successful optimizer run. Each record stores its creation timestamp, scenario type, solver status, configured site ceiling, slot duration, EV count, metrics and complete result payload. The API exposes a bounded history list, a single-run detail endpoint and deletion of an individual run.

### 34.2 API

- `GET /api/simulation/history?limit=20` — newest runs first; limit is 1–100.
- `GET /api/simulation/history/{run_id}` — full stored result for one run.
- `DELETE /api/simulation/history/{run_id}` — delete one saved run.
- `POST /api/simulation/run` and `POST /api/schedule/optimize` — retain their optimization response and additionally return `history_id` and `history_created_at` after successful persistence.

The History page displays saved runs, opens a stored run for inspection, compares selected runs using their stored metrics, and permits deletion. Historical records are retained across application restarts because they are stored in PostgreSQL. Optional age/count retention is configurable through `SIMULATION_HISTORY_RETENTION_DAYS` and `SIMULATION_HISTORY_MAX_RECORDS`; both default to zero (disabled), and cleanup runs on successful simulation persistence.

### 34.3 Interpretation and limitations

Simulation records now carry explicit provenance: `synthetic_demo`, `user_supplied_unverified` or `unspecified` for older clients. Existing rows are not retroactively guessed. Persisted outputs remain simulation records, not charger telemetry, metered energy or proof of physical delivery. Schema evolution uses a project-specific tracked additive migration runner (`schema_migrations`), not Alembic; validate upgrades against a database backup before deployment.


## 35. EV charging Gantt timeline — 2026-11-30

The Simulation results page now includes a slot-level EV charging timeline generated directly from the production optimizer response.

- Each EV is rendered as a separate row and each modelled time slot as a discrete column.
- Active cells display scheduled charging power in kW; empty cells indicate no charging allocation.
- The timeline derives its horizon and slot resolution from the returned simulation payload, supporting 15-, 20-, 30- and 60-minute slots without hard-coded time assumptions.
- Per-EV delivered energy and unmet energy are displayed alongside the row. The first and last active slot are shown as a start-inclusive/end-exclusive interval.
- The visualization is horizontally scrollable for long horizons and retains a readable vehicle label column on narrow screens.
- The component consumes the existing optimizer response. No optimizer, API, schema, database or persisted-history contract was changed.

**Interpretation:** the timeline visualizes the planned software allocation returned by OR-Tools. It is not a charger command, a live telemetry trace, or evidence that energy was physically delivered. The production objective remains lexicographic: minimize priority-weighted unmet energy first, then minimize load-sensitive slot cost. It does not directly minimize global maximum demand.

**Verification status:** the component and Simulation-page integration have been committed to `main`. A frontend build and the repository's current GitHub Actions run must be checked before this milestone is described as build- or CI-verified.


### 35.1 Timeline regression coverage and frontend CI

The timeline's slot formatting and row derivation are isolated in `frontend/src/utils/chargingTimeline.js` and covered by Node's built-in test runner in `frontend/tests/chargingTimeline.test.js`. Regression cases cover all supported slot resolutions, power-label formatting, active charging interval detection, per-EV delivered/unmet energy, unscheduled EV rows and missing result data.

The frontend package now exposes `npm test`, and `.github/workflows/frontend-build.yml` runs the regression suite before `npm run build`. The repository's push-triggered workflow result must be inspected before calling these tests or the build passed in CI.


## 36. Printable simulation report — 2026-11-30

The Simulation results page now offers a **Print / Save PDF report** action. The report is assembled from the exact result object returned by the existing optimizer endpoint and includes:

- Scenario label, generation timestamp, solver identity/status, site scheduling ceiling and slot resolution.
- Aggregate performance metrics: unmanaged/coordinated peaks, peak difference, requested/delivered/unmet energy, completion rate and overload duration.
- Per-EV delivered/unmet energy and the non-zero slot-level charging allocations.
- Slot-level building demand, unmanaged demand, coordinated demand and configured site ceiling.
- Data provenance and explicit model/safety limitations.

The export uses the browser's native print dialog and A4 landscape print styling. The user can select **Save as PDF** in the browser or system print dialog. No third-party PDF framework, backend endpoint, database schema change or additional runtime dependency is introduced. The report is generated client-side and is not stored in PostgreSQL.

The report labels the selected scenario as either a synthetic demonstration or user-managed saved scenario. It does not infer that user-supplied load values are measured telemetry. It explicitly states that the optimizer is not a charger controller or electrical protection system and that the production objective is not a global minimax peak objective.

**Verification status:** implementation and documentation are committed. Browser print-dialog behaviour and the frontend build must be checked in the deployed/browser environment; a GitHub Actions run result is not yet available through the connector's push-run listing.


## 37. Scenario comparison and site-limit sensitivity workbench — 2026-11-30

A new **Scenario lab** frontend page performs a controlled sensitivity sweep over the configured site import scheduling ceiling.

### 37.1 Experiment controls and execution

- Choose the bundled synthetic demonstration inputs or the registered EV requests and saved building-load profile.
- Set a centre site ceiling, a positive kW increment and an experiment size of 3, 5 or 7 points.
- The page creates an ordered, symmetric sequence around the centre value, rejecting the sweep if any candidate would be non-positive.
- For every candidate, the page calls the existing `POST /api/simulation/run` endpoint with the same EV requests, building profile and slot resolution. Only `site_limit_kw` changes.
- Runs are executed sequentially to avoid a burst of simultaneous CP-SAT solver jobs. Each successful run is automatically persisted by the existing history mechanism.
- Partial results remain visible if a later run fails. Each row includes solver status and history ID so the record can be reopened in the History page.

### 37.2 Research outputs

The workbench provides a scenario matrix with unmanaged/coordinated peak demand, peak difference, delivered/unmet energy and completion rate. Separate Chart.js plots show coordinated peak versus configured ceiling and unmet energy versus configured ceiling. Energy and demand are kept on separate plots because they have different physical units.

The sensitivity helper and Node regression suite cover ordered sweeps, 3/5/7-point experiment sizes, positive lower-bound clamping and invalid parameter rejection. The frontend CI workflow runs these tests before the Vite production build.

### 37.3 Interpretation and limitations

This is a one-factor-at-a-time sensitivity experiment for the **software scheduling ceiling**. It is not a transformer-rating sweep, electrical-network simulation, measured-load study or proof of peak-minimization. The production optimizer still minimizes priority-weighted unmet energy first and then a load-sensitive slot cost; it does not directly minimize global maximum demand. Compare solver statuses, unmet energy and completion alongside peak metrics. Do not infer that a lower configured ceiling is physically safe or achievable at a real site.

The API persists the selected input provenance (`synthetic_demo` or `user_supplied_unverified`) for new Scenario Lab runs. Older records remain `unspecified` unless their original source can be independently established.


## 38. Research benchmark analysis interface — 2026-11-30

The frontend now includes a **Benchmark** page for reviewing output from the existing deterministic synthetic objective-comparison runner.

### 38.1 Input files

The page accepts the runner's two local CSV artifacts:
- Raw `objective-comparison.csv` (one row per paired production/minimax trial).
- Grouped `objective-comparison-summary.csv` (group means, sample standard deviations and optimality counts).

Files are parsed in the browser using a small dependency-free CSV utility that supports quoted commas, escaped double quotes, embedded newlines, CRLF line endings and a UTF-8 BOM. Empty numeric cells are preserved as missing values rather than coerced to zero. Files are not uploaded or stored by the application.

### 38.2 Research outputs

- Raw trial table with profile, availability, priority, fleet size, site limit, trial, solver statuses, peak demand, unmet energy and runtime.
- Grouped summary table with trial count, production/minimax OPTIMAL counts, mean peaks and standard deviations, mean peak difference and mean unmet energy.
- Chart.js comparison of mean production and minimax coordinated peak demand.
- Separate Chart.js comparison of mean unmet energy.
- Counts of OPTIMAL outcomes for each objective based on the raw trial file.

CSV parsing regression tests cover quoting, embedded newlines, CRLF, BOM handling, malformed input and missing numeric values. The frontend CI workflow executes all Node test files before the Vite build.

### 38.3 Interpretation constraints

The runner's `data_class` field identifies these files as deterministic synthetic experiments. The interface does not relabel them as measured site data. Report solver statuses and unmet energy with peak metrics. The production and minimax runtime scopes differ: production is end-to-end optimizer-call wall time, while minimax is the sum of its two solver-stage measurements. Runtime differences must therefore be interpreted cautiously. A FEASIBLE result is not proof of optimality.

The page analyses uploaded experiment outputs only; it does not launch the benchmark runner from the browser or create a new backend benchmark API. Retain the raw trial CSV alongside the grouped summary for traceability.


## 39. PostgreSQL migration tracking, provenance and history retention — 2026-11-30

### 39.1 Versioned schema migrations

Startup schema changes are now recorded in a PostgreSQL `schema_migrations` table. The migration runner applies each version once and uses additive, idempotent DDL:

1. `legacy_ev_charging_fields` — adds EV availability, requested energy and priority columns plus site slot resolution for older installations.
2. `simulation_run_data_provenance` — adds a non-null provenance field to simulation records, defaulting existing rows to `unspecified`.
3. `simulation_history_ordering_index` — adds a composite descending index for newest-first history retrieval.
4. `telemetry_reading_device_time_index` — adds a composite device/timestamp index for telemetry lookup.
5. `telemetry_boot_session_deduplication` — adds an optional device boot identifier and a partial unique index on device, boot session and sequence for idempotent MQTT ingestion.
6. `telemetry_server_receive_timestamp` — records server-side receipt time separately from device measurement time and indexes it for freshness queries.

The application first creates missing tables from SQLAlchemy metadata, then applies tracked migrations. This preserves the existing PostgreSQL database and avoids destructive table recreation. Migrations are additive; take a database backup before deployment and validate the migration path against a copy of any production database.

### 39.2 Explicit input provenance

The simulation request now accepts an optional, backward-compatible `data_provenance` value:
- `synthetic_demo` — bundled demonstration scenario.
- `user_supplied_unverified` — registered EV requests and user-saved building profile that have not been independently verified as measured telemetry.
- `unspecified` — default for older clients that omit the field.

New simulation result snapshots and history list/detail responses persist and expose this value. The Simulation page and Scenario lab send the appropriate value, and History displays it. Existing rows are migrated as `unspecified`; no historical source is guessed or rewritten.

### 39.3 Configurable retention

Automatic history cleanup runs in the same database transaction as a newly persisted simulation:
- `SIMULATION_HISTORY_RETENTION_DAYS` removes records older than the configured age.
- `SIMULATION_HISTORY_MAX_RECORDS` retains only the newest configured number of records.
- Both default to `0`, which disables that retention rule and preserves the previous unlimited-retention behaviour.

The limits are exposed through Docker Compose and documented in `backend/.env.example`. When both are non-zero, age-based expiry runs first and the maximum-record limit is applied second. Cleanup occurs when a new simulation is successfully persisted; it is not a background scheduler and does not run while the application is idle.

### 39.4 Regression coverage and limitations

Backend API tests now verify migration-version tracking, maximum-record retention and age-based retention. Existing history list/detail/delete behaviour and simulation response fields remain available. Provenance defaults preserve compatibility with older clients.

Retention is irreversible deletion from the application's history table; choose values according to the project's research-record retention requirements and export records before enabling aggressive cleanup. The policy does not constitute a legal retention schedule or backup strategy.


## 40. Optional MQTT + ESP32 receive-only telemetry layer — 2026-11-30

### 40.1 Backend MQTT subscriber

The optional telemetry path is now implemented as a receive-only service in `backend/app/telemetry.py`. It uses the already-approved Paho MQTT dependency and is disabled by default.

- Set `MQTT_ENABLED=true` to start the subscriber during FastAPI startup. It connects asynchronously and subscribes to the configured topic (default `megavolt/telemetry/#`) at QoS 1.
- Optional broker configuration includes host, port, topic, client ID, username/password and TLS certificate validation.
- Incoming UTF-8 JSON messages are validated with the Pydantic `TelemetryMessage` schema before persistence.
- Valid readings are stored in PostgreSQL `telemetry_readings`, including device identity/type, receive or supplied timestamp, optional power/energy/voltage/current, optional charger state, sequence and original validated payload.
- New publishers can include a `boot_id`; the combination of device ID, boot ID and sequence is idempotent under MQTT QoS 1 redelivery. A new boot ID allows a device's sequence counter to restart after reboot. Legacy publishers without a boot ID remain accepted but cannot receive durable sequence-based deduplication.
- Invalid payloads are rejected and logged; they are not stored.
- `GET /api/telemetry/status` reports whether MQTT is enabled/connected, the configured broker/topic and last message/error metadata.
- `GET /api/telemetry/readings?limit=100` returns recent stored readings (limit 1–1000), including device measurement time and server receipt time.
- `GET /api/telemetry/devices` returns each device latest-received reading with its age and `fresh` / `stale` classification. The default stale threshold is 120 seconds and is configurable through `TELEMETRY_STALE_AFTER_SECONDS`.
- FastAPI shutdown disconnects the subscriber cleanly.

### 40.2 Message contract

Example site-meter message:

```json
{
  "device_id": "site-meter-01",
  "device_type": "site_meter",
  "boot_id": "device-session-id",
  "power_kw": 18.4,
  "sequence": 12
}
```

Supported device types are `site_meter` and `charger`. At least one measurement or charger state is required. Non-finite and negative numeric readings are rejected. If `measured_at` is omitted, the backend records its receive time in UTC. The subscriber does not publish commands, start/stop charging, change setpoints or interact with protection relays.

### 40.3 ESP32 reference firmware

`firmware/esp32_site_meter_example.ino` is a starter publisher using the ESP32 Arduino Wi-Fi core, PubSubClient and ArduinoJson. It publishes a site-meter power field, a per-boot identifier derived from the chip identity plus a boot nonce, and a monotonically increasing sequence number scoped to that boot session. This supports durable duplicate suppression without confusing a post-reboot sequence reset with an earlier session.

The sensor adapter `readCalibratedPowerKw()` intentionally returns `NAN` until a real, isolated and calibrated meter interface is supplied. Therefore the sample does not fabricate readings or publish synthetic values by default. The sketch is reference firmware, not a tested hardware integration. Broker TLS, certificate provisioning, secure device credentials, watchdog behaviour, enclosure/electrical isolation and sensor calibration must be completed before deployment on a real network.

### 40.4 Database and engineering limitations

Migration version 4 adds the telemetry device/measurement-time index; version 5 adds the nullable boot-session field and partial unique deduplication index; version 6 adds server receipt time and its freshness-query index; version 7 adds persistent operational notification history; version 8 adds the audit actor field. Existing rows are backfilled from their stored measurement timestamp because an independent receipt timestamp was not previously retained; only newly ingested readings have an independently recorded server receipt time. The telemetry database table is created from SQLAlchemy metadata and is available even when MQTT is disabled. The default Compose and `.env.example` configuration keeps MQTT disabled.

Telemetry records are observational inputs only. They are not automatically fed into the production optimizer, and the current code does not establish metering accuracy, charger interoperability, real-time performance, physical control, transformer protection or electrical safety certification. No hardware validation or live telemetry test is claimed. The site import ceiling remains a software scheduling parameter, not a transformer rating or sanctioned load.


### 40.4.1 QoS 1 duplicate handling

When a message contains both `boot_id` and `sequence`, the ingestion service returns the previously stored row for a repeated `(device_id, boot_id, sequence)` key. A PostgreSQL partial unique index enforces this invariant under concurrent delivery; the application also handles the uniqueness race by rolling back and retrieving the committed row. The first accepted payload remains authoritative if a duplicate arrives with altered measurement fields. Messages without either identifier remain backward-compatible and are stored as received, without a durable deduplication guarantee.

### 40.5 Frontend telemetry monitor

The React navigation now includes a **Telemetry** page. It reads the two telemetry GET endpoints, shows MQTT enabled/connection state, broker/topic metadata, last-message time, stored reading count and latest site-meter power when present. A recent-readings table displays device identity/type, timestamp, power, energy, voltage, current, charger state, boot-session identifier and sequence number. Refresh is manual; the UI does not imply a continuous live stream when no messages have been received.

The monitor is observational only. It does not feed telemetry into the optimizer, issue charger commands or establish that a device or sensor is calibrated or electrically safe.


### 40.6 Device freshness and reporting health

The telemetry model stores `received_at` separately from `measured_at`. The latter may originate from a device clock and can be delayed, skewed or incorrect; freshness therefore uses the API server UTC receipt timestamp. Migration version 6 backfills historical rows from `measured_at`, so historical freshness estimates are approximate until each device reports again.

`GET /api/telemetry/devices` uses a database window query to select the latest received record per device and returns its age, boot-session/sequence identity and freshness classification. `TELEMETRY_STALE_AFTER_SECONDS` defaults to 120 and must be a positive integer. A device is `fresh` when its latest server receipt is no older than the threshold; otherwise it is `stale`. Devices with no stored readings are not enumerated or labelled healthy/stale. The React monitor displays this per-device reporting state alongside the readings table.

Freshness describes message arrival at the API only. It does not prove sensor validity, physical device availability, measurement accuracy, MQTT end-to-end delivery guarantees or electrical safety. Delayed and out-of-order messages remain stored as observations; they are not discarded based on timestamps.


## 41. Verification hardening — 2026-11-30

### 41.1 Test database initialization

Both backend API test fixtures now invoke the tracked migration runner after recreating SQLAlchemy-managed tables. This makes fixture setup explicitly exercise migration idempotency and ensures the versioned schema is present before assertions, including when the test database is reused across cases.

### 41.2 Docker end-to-end coverage

The Docker integration workflow now additionally:
- submits a registered-site simulation with user_supplied_unverified provenance;
- checks provenance in the immediate simulation response, history list and history detail;
- verifies the default MQTT state is disabled and the telemetry readings endpoint returns an empty list;
- restarts the API container and confirms the saved simulation history remains available in PostgreSQL.

These checks are part of the push-triggered Docker workflow. They are not considered passed until the corresponding GitHub Actions run for the current commit completes successfully.

### 41.3 Concurrent startup protection

The migration runner now obtains a PostgreSQL transaction-scoped advisory lock before reading or applying migration versions. This serializes startup migration work across API replicas sharing the same database and releases the lock automatically when the migration transaction commits or rolls back. This is PostgreSQL-specific by design, consistent with the project's required database.

A regression test reconstructs a representative legacy schema by removing migrated columns and indexes, clears the migration ledger, runs two migration invocations concurrently followed by an idempotent repeat, and checks that the required columns, indexes and version records are restored without duplicate-version failures.

### 41.4 Current verification boundary

The GitHub connector reports Vercel status checks as failed due to a Vercel build-rate-limit response. Those statuses are separate from the repository's GitHub Actions backend, frontend and Docker workflows. The connector available in this session does not expose push-triggered workflow-run details, so the latest Actions conclusions remain unverified. The last previously verified baseline was commit 6f231a5c; it must not be treated as verification of the later commits.

A local Git clone could not be obtained in this session because the execution environment could not resolve GitHub. No local pytest, Node test, Vite build or Docker command is claimed as executed here.

### 41.5 Telemetry freshness milestone verification

The receive-time and device-freshness implementation is committed on `main` in commit `6c4093930fa03cbd994e3249257ab0172ff08542`. A repository-source inspection checked 13 implementation and regression-coverage conditions, including migration version 6, server-side receipt timestamps, the per-device latest-reading query, stale/fresh classification, backend regression cases, frontend integration and Docker/environment configuration. This is source-level inspection only; it is not a substitute for executing the backend test suite, frontend test/build or Docker integration workflow.

At the time of this update, the GitHub Actions workflow-run listing available to the development session returned no runs for the commit. The reported Vercel backend and frontend statuses remain failed due to the external Vercel build-rate-limit response. No local pytest, Node test, Vite build or Docker execution is claimed.



## 42. Optional Sentry error monitoring — 2026-11-30

MegaVolt now supports opt-in error reporting for its existing React frontend and FastAPI backend. Sentry is an operational monitoring integration; it does not change the approved application stack, PostgreSQL schema, simulation objective, telemetry flow or charger-control boundary.

### 42.1 Frontend

- The existing React entry point initializes `@sentry/react` only when `VITE_SENTRY_DSN` is non-empty.
- A React error boundary provides a controlled fallback view for uncaught rendering errors and reports them when Sentry is configured.
- The frontend environment is taken from Vite's build mode. Performance tracing is disabled in this first integration (`tracesSampleRate: 0`). The browser SDK disables default PII collection.
- Do not attach EV owner names, personal contact details, credentials, access tokens, meter identifiers that identify a person, or raw telemetry payloads to error events.

### 42.2 Backend

- The backend installs `sentry-sdk` 3.x and initializes the SDK only when `SENTRY_DSN` is configured. FastAPI integration is enabled by the SDK's supported automatic integration detection.
- `SENTRY_ENVIRONMENT` labels the deployment; it defaults to `development`.
- Performance tracing is disabled. The SDK's granular `data_collection` settings disable user identity, request-body and database-query collection, and restrict stack-frame variable collection. Review Sentry account-side scrubbing and retention before production use.

### 42.3 Configuration and deployment

For local development, copy the example settings into the appropriate untracked environment file and add the DSNs from separate Sentry projects:
- Backend: `SENTRY_DSN` and optionally `SENTRY_ENVIRONMENT`; copy `backend/.env.example` as a starting point.
- Frontend: `VITE_SENTRY_DSN`; see `frontend/.env.example`. This value is supplied as a Docker build argument and embedded in the static browser bundle at build time; rebuild the frontend image after changing it.

An empty DSN disables reporting. Never commit real environment files or private credentials. A browser DSN is necessarily visible to users in the shipped JavaScript and should be protected with Sentry's allowed-domain and quota controls; it is not an authentication secret. Use separate Sentry projects or clearly separated environments for frontend and backend, and configure data scrubbing/retention in the Sentry account before sending production traffic.

### 42.4 Verification boundary

The SDK wiring, environment examples and Docker configuration are committed. No Sentry project has been provisioned and no DSN has been supplied in this repository, so live event delivery is not yet enabled or verified. The application remains functional with both DSNs blank. Dependency installation, pytest, frontend tests/build and Docker build still require execution in CI or a local environment; source changes alone are not evidence that those checks passed.


## 43. Role-based authentication and API authorization — 2026-11-30

MegaVolt now includes an optional, environment-configured sign-in boundary for its existing React and FastAPI application. It does not introduce a new database table, identity-provider dependency or frontend framework.

### 43.1 Authentication model

- `MEGAVOLT_AUTH_ENABLED` controls the feature. It defaults to `false` to preserve the existing local demonstration workflow. Authentication is bypassed while it is false; this mode must not be treated as production access control.
- When enabled, the deployment can use its configured project accounts or Google accounts approved for the admin, operator or viewer role. Configure only the accounts needed by the deployment.
- The backend issues an HMAC-SHA256 signed bearer token with an eight-hour expiry. `MEGAVOLT_AUTH_SECRET` must contain at least 32 characters and must be a deployment secret.
- Project credentials remain environment-configured. Optional self-service registration stores a PBKDF2 password hash, never the original password; new accounts receive view-only access. A new user may choose a username or use an email-style sign-in name; ownership of email-style names is not verified.
- Optional Google Identity Services sign-in verifies the ID token on the backend against `MEGAVOLT_GOOGLE_CLIENT_ID`, requires a verified email, then assigns a role only when that email appears in a server-side allowlist. When Google sign-in is configured, password sign-in is disabled.
- Session tokens stay in frontend memory by default. If the user chooses Remember me, the browser stores the signed session token and role for up to eight hours; it never stores the Google or project password. Sign out clears the remembered session. Because tokens are stateless, a copied token remains valid until expiry.

### 43.2 Roles and permissions

| Role | Read project data | Create/update/delete data | Run simulations |
|---|---|---|---|
| Viewer | Yes | No | No |
| Operator | Yes | Yes | Yes |
| Admin | Yes | Yes | Yes |

The FastAPI middleware enforces the minimum role for every `/api/` route: GET/HEAD are viewer-level; mutating HTTP methods require operator-level access. Login and authentication-configuration discovery are public endpoints. Health checks remain available for container health probes. CORS preflight OPTIONS requests are allowed through to the CORS middleware.

### 43.3 API endpoints

- `GET /api/auth/config` — reports whether authentication is enabled, whether Google sign-in is ready, the public Google client ID, and the token lifetime.
- `POST /api/auth/login` — accepts `username` and `password`; returns a bearer token and assigned role.
- `POST /api/auth/register` — when `MEGAVOLT_REGISTRATION_ENABLED=true`, creates a view-only account and signs it in. The sign-in name may be a username or email-style name; no email is sent or verified.
- `POST /api/auth/demo` — when `DEMO_MODE_ENABLED=true`, rate-limits public sign-in and issues an eight-hour signed session for the seeded `demo-ev-owner` identity. No shared password is created or stored.
- `POST /api/auth/google` — accepts a Google Identity Services credential; the backend verifies its signature, audience, and approved email before issuing a bearer token.
- `GET /api/auth/me` — returns the authenticated identity and role.
- All other `/api/` endpoints are protected when authentication is enabled.

The frontend displays a sign-in screen, role indicator and sign-out control. Viewer mode includes a read-only notice; the backend remains the actual authorization boundary and returns HTTP 403 for forbidden writes.

### 43.4 Deployment configuration and security requirements

For Docker Compose, copy the root `.env.example` to `.env`, replace the example values, and keep `.env` untracked. Compose reads the project-root `.env` automatically. Set at least the following before enabling authentication:
- `MEGAVOLT_AUTH_ENABLED=true`
- `MEGAVOLT_AUTH_SECRET` — generate a cryptographically random secret of at least 32 characters.
- `MEGAVOLT_REGISTRATION_ENABLED=true` — allows new accounts with view-only access when Google sign-in is not configured. Set it to `false` to require project-created accounts.
- `DEMO_MODE_ENABLED=true` — enables the one-click judge demo, isolated demo tables, and startup seed-if-empty. It defaults to `false`; enable it deliberately in the deployment environment. Render's checked-in blueprint explicitly enables it for the public prototype.
- Optional Google sign-in requires `MEGAVOLT_GOOGLE_CLIENT_ID` plus one or more comma-separated account lists: `MEGAVOLT_GOOGLE_ADMIN_EMAILS`, `MEGAVOLT_GOOGLE_OPERATOR_EMAILS`, and `MEGAVOLT_GOOGLE_VIEWER_EMAILS`. Configure the deployed site's exact HTTPS origin as an authorized JavaScript origin in Google Cloud. Keep role lists private and add only approved accounts.
- `MEGAVOLT_ADMIN_USERNAME` and `MEGAVOLT_ADMIN_PASSWORD`
- Optional `MEGAVOLT_OPERATOR_USERNAME` / `MEGAVOLT_OPERATOR_PASSWORD`
- Optional `MEGAVOLT_VIEWER_USERNAME` / `MEGAVOLT_VIEWER_PASSWORD`

Never commit real credentials or secrets. Use HTTPS in deployed environments, restrict API network exposure, apply login rate limiting at the reverse proxy/WAF, use strong unique passwords, rotate credentials/secrets during incident response, and set `CORS_ALLOWED_ORIGINS` to the exact comma-separated frontend origins before exposing the service publicly. Its default allows only the two local development origins. The current implementation has no built-in login rate limiter or token revocation list. For deployments requiring multiple managed users, SSO, MFA, centralized revocation or audit-grade identity lifecycle, integrate a dedicated identity provider rather than extending this bootstrap mechanism indefinitely.

### 43.5 Verification boundary

Source-level regression tests cover token issuance/verification, tamper rejection, role hierarchy, invalid login, unauthenticated API rejection, viewer write denial and administrator write access. Authentication is not active until deployment credentials and a signing secret are configured and `MEGAVOLT_AUTH_ENABLED=true` is set.


### 43.6 Source inspection record

The implementation was reviewed against 20 source-level checks covering HMAC token signing, expiry, constant-time credential comparison, token-size limits, API middleware, CORS preflight, login/config endpoints, role tests, frontend token transport, viewer messaging, Docker environment wiring, CORS configuration and documentation. All 20 checks passed during repository inspection. This is not execution of the Python test suite, frontend build or Docker integration tests.


## 45. Judge-ready isolated demonstration environment

The optional judge demo is a distinct tenant stored in `demo_*` tables. Demo tokens are HMAC-signed by the existing auth layer and carry a server-issued demo marker, organization ID and active site ID. The API middleware permits those tokens only on `/api/demo/*` and the identity endpoint. Requests from a demo session to regular project, operations, audit, notification, telemetry or production APIs are rejected.

### 45.1 Demo organization and seeded records

The deterministic organization is **MegaVolt Smart Infrastructure Demo**, with two Bhubaneswar-labelled synthetic sites: **Residential Apartment** and **IT Park Campus**. Each site has its own configured scheduling ceiling, 24-slot synthetic load profile, six vehicles, three illustrative charger records, four total preloaded scenarios across the two sites, and site-scoped simulation history.

The seed includes 8 synthetic EV-owner profiles, 5 cars, 5 two-wheelers, 2 three-wheelers, 6 illustrative chargers, 2 load profiles, 4 scenarios, 5 optimizer-generated historical runs, 8 in-app demo notices and 3 site announcements. Evening loads include slots from 18:00 to 22:00. Runs are generated by the existing OR-Tools optimizer and are labelled `synthetic_demo`; they are not meter readings, verified equipment ratings or station availability.

Five seeded identities are available in the role selector: Platform Administrator, Organization Administrator, Facility Manager, Charging Operator and EV Owner. The public one-click button starts as EV Owner. Role switching is available only to a token marked as a demo token and only among rows in the seeded demo identity table. Even the demo Platform Administrator is confined to demo routes and cannot change platform-wide or production settings.

### 45.2 Demo API and data boundaries

- `GET /api/demo/context` — current demo organization, active site, site list, role selector values, synthetic-data label and guided path.
- `POST /api/demo/site` — issues a replacement signed demo token after validating that the requested site belongs to the demo organization.
- `POST /api/demo/role` — issues a replacement signed token for one of the five seeded demo identities.
- `GET /api/demo/fleet`, `/scenarios`, `/history`, `/analytics`, `/communications` — return only records filtered by the token's demo organization and active site.
- `POST /api/demo/simulations` — runs the optimizer against the selected demo scenario and profile, then saves the run only in the demo history table. EV Owner is read-only; seeded operator and administrator roles can run it.
- `PUT /api/demo/site-config` — lets the seeded organization-admin and facility-manager roles change only the selected demo site's scheduling ceiling.
- `POST /api/demo/assistant` — answers the supplied judge prompts using the selected site's actual seeded/saved simulation records. It is a deterministic, local dataset guide and does not send the question or data to an external AI provider.

Demo notices and announcements are in-app sample content only. The demo API has no email or external-messaging route, and demo sessions cannot reach the ordinary production notification APIs. Demo data is physically separate from legacy project tables rather than being mixed and filtered after the fact.

### 45.3 Seed, idempotency and restoration

When both authentication and `DEMO_MODE_ENABLED=true` are set, API startup calls the seed function. It creates the initial dataset only when the demo organization does not exist. It does not reset existing runs or edits on login or startup. The routine also runs through the explicit CLI:

```powershell
cd backend
python scripts/seed_demo.py
```

An authorized platform maintainer can restore only demo records with:

```powershell
python scripts/seed_demo.py --restore
```

The restore command requires typing `RESTORE-DEMO`; it removes rows only from the isolated `demo_*` tables, then recreates the initial deterministic dataset. There is no public HTTP restore endpoint.

### 45.4 Judge walkthrough

1. Open the public login page and select **Explore Demo**.
2. Start at Dashboard. Use the horizontal feature navigation or Previous/Next controls to move through the 11 screens.
3. Open Organization & sites and switch between Residential Apartment and IT Park Campus.
4. Open Vehicle fleet and Charging requests to review synthetic vehicles, connector limits, windows and priorities.
5. Switch among the five seeded demo roles; use Organization Administrator or Facility Manager for the demo site-capacity control, or Charging Operator to run schedules.
6. Run an evening scenario and inspect the optimizer result, baseline/coordinated charts, headroom, unmet energy and saved comparison.
7. Ask the demo guide to explain the latest run, unmet requests, peak timing or baseline comparison.
8. Review demo notices and announcements. Find EV Stations is explicitly marked unavailable because no verified station directory is connected.

The public landing page and existing walkthrough storyboard remain the available presentation materials. No final screen-recording video is configured; the landing page must continue to show its storyboard fallback until a real recording URL or asset is supplied.

### 45.5 Verification status

The isolated demo test module verifies repeat-safe seeding and all requested record counts, no writes to production EV rows, role assignment and switching, cross-site lookup denial, read-only EV Owner permissions, operator simulation writes staying inside the demo tables, site-bound history, dataset-backed answers, disabled external delivery and demo-only restoration. Frontend build and test results are recorded with the implementation commit; Docker verification requires Docker Engine/Compose to be installed and available.


## 44. Optional Umami product analytics — 2026-11-30

MegaVolt supports optional, privacy-conscious browser analytics through Umami. This integration is separate from the FastAPI backend and PostgreSQL data model; it does not collect EV records, owner details, simulation payloads, energy measurements, meter identifiers or MQTT messages.

### 44.1 What is measured

- Umami is loaded only when both `VITE_UMAMI_SCRIPT_URL` and `VITE_UMAMI_WEBSITE_ID` are configured.
- The script URL must use HTTPS. Invalid or non-HTTPS URLs are ignored, and analytics failures must not prevent the dashboard from loading.
- The browser's Do Not Track signal and Global Privacy Control signal are respected by not loading the analytics script.
- Standard page-view measurement is enabled by the Umami script. MegaVolt also sends a `dashboard_tab` event with the selected tab identifier when the dashboard navigation changes.
- No custom event includes user identity, EV data, site configuration, simulation results, telemetry values, passwords, access tokens or other application records.

### 44.2 Configuration

For Docker Compose, copy the root `.env.example` to `.env` and set:
- `VITE_UMAMI_SCRIPT_URL` — hosted Umami script URL (the example uses `https://cloud.umami.is/script.js`) or the HTTPS script URL of a self-hosted Umami instance.
- `VITE_UMAMI_WEBSITE_ID` — website identifier created in the Umami dashboard.

Both values are optional. Leave either value blank to disable tracking. These are frontend build-time variables: rebuild the frontend image after changing them. The website ID and script URL are public browser configuration, not secrets.

For local Vite development, use the same variable names in the untracked `frontend/.env.local` file. Do not commit real environment files.

### 44.3 Privacy and operational controls

Umami is not a substitute for a privacy notice, consent assessment or legal review. Before production deployment, document analytics use in the applicable privacy notice, configure data retention and access controls in the Umami instance, and assess applicable Indian privacy requirements and any requirements in users' jurisdictions. Do not add identifying custom properties or sensitive application data to analytics events. Analytics is disabled by default in the committed root environment template.

### 44.4 Verification boundary

The frontend loader, dashboard-tab event, HTTPS URL validation, Do Not Track / Global Privacy Control opt-out, environment examples and Docker build-argument wiring are committed. No Umami website has been provisioned and no website ID has been configured, so live analytics delivery is not enabled or verified. Source-level checks are not a substitute for installing/building the frontend and verifying a real event in the configured Umami dashboard.


## 45. Optional Resend operational email notifications — 2026-11-30

MegaVolt now has an optional backend-only email notification service using Resend. The integration is disabled unless all three required environment variables are present: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, and `ALERT_RECIPIENT_EMAIL`. The API key is read only by FastAPI and is never passed to the React frontend.

### 45.1 Alert events

- **Stale telemetry:** a background monitor checks the latest server-received telemetry timestamp for each device every `NOTIFICATION_CHECK_INTERVAL_SECONDS` (default 60 seconds). When a device exceeds `TELEMETRY_STALE_AFTER_SECONDS` (default 120 seconds), one alert is sent for that stale period. A device that reports again and later becomes stale can generate a new alert.
- **Optimizer failure:** a runtime failure to produce a feasible schedule sends an operational email. Invalid user input (ValueError) is not emailed.
- **Notification status:** `GET /api/notifications/status` reports whether Resend is configured and enabled. It never returns the API key, sender credential or recipient configuration.

Stale age is calculated from the server's `received_at` timestamp, not a device clock. This is a communications-freshness warning, not a confirmed meter fault, electrical fault, transformer overload or protection event. Devices that have never sent a reading are not discoverable by the current monitor because there is no separate device registry.

### 45.2 Configuration

For Docker Compose, copy the root `.env.example` to `.env` and configure:
- `RESEND_API_KEY` — secret API key from the Resend account.
- `RESEND_FROM_EMAIL` — sender address/domain verified in Resend.
- `ALERT_RECIPIENT_EMAIL` — destination for operational alerts.
- `NOTIFICATION_CHECK_INTERVAL_SECONDS` — positive polling interval; default 60.

The same variables are documented in `backend/.env.example` for direct backend development. Never commit populated environment files or expose the Resend API key in frontend build arguments. Email delivery requires outbound HTTPS access to the Resend API.

### 45.3 Failure isolation and delivery semantics

- The notification service uses the Python standard library HTTP client and an eight-second request timeout; no additional backend package is required.
- Email delivery failures are logged without returning an error to the optimizer or telemetry ingestion path.
- The stale monitor suppresses repeated attempts for a device during the same stale period, including after a failed delivery; it retries only after the device recovers and becomes stale again. This avoids repeated email attempts but means a transient provider outage can cause a missed alert.
- The stale-alert suppression set is in process memory. Restarting the API can cause a still-stale device to be alerted again. Multiple API replicas each run their own monitor and can send duplicate alerts; deploy one notification-enabled API replica until shared deduplication/leader election is implemented.
- The current alert recipient is configured globally, not per user/site. There is no delivery queue, retry policy, email template system, user subscription management or durable notification audit log.

### 45.4 Verification boundary

Regression tests cover successful request construction, backend-only authorization header use, disabled configuration, provider timeout handling and credential-free status output. These tests have been added but have not been executed in this development session. A live Resend account, verified sender domain, API key and recipient have not been configured; real email delivery is therefore not yet verified.


## 45. Official MegaVolt visual identity

- The website uses a shared React brand component at `frontend/src/components/BrandLogo.jsx` and the transparent, scalable SVG asset at `frontend/public/megavolt-logo.svg`.
- The asset is a transparent-background vector mark using the supplied logo's silver, electric-blue and gold visual palette. It scales cleanly for desktop and mobile without a navy rectangle.
- The shared authenticated application shell renders the logo in the global header, so Dashboard, EV Management, Load Profile, Simulation, History, Scenario Lab, Benchmark and Telemetry all inherit consistent branding.
- The sign-in screen uses the same shared logo component. The browser tab favicon also uses the SVG asset.
- Logo sizing is responsive and uses `object-fit: contain` with a restrained drop shadow. The original project dark theme is retained.
- There is currently no self-service registration page or public registration route: accounts are configured by the deployment administrator. The logo is therefore applied to the existing sign-in page; do not add an open registration flow without a separate account-provisioning and security design.
- Future routes and standalone authentication pages must import the shared `BrandLogo` component rather than recreating text marks or embedding separate logo variants.


## 46. Operations & Monitoring Center — 2026-11-30

The React application includes an Operations Center navigation page for an at-a-glance view of device reporting freshness, optional Resend configuration and persistent operational notification attempts.

### 46.1 Persistent operational events

- SQLAlchemy model: `OperationalEvent` in `backend/app/models.py`.
- PostgreSQL migration version 7 creates `operational_events` and indexes event type, delivery status and creation time.
- `GET /api/notifications/history?limit=100` returns the newest event records (limit 1–500).
- Stale telemetry alert attempts are recorded with event type, severity, source, subject, message, creation time and delivery result (`delivered` or `delivery_failed`). Successful provider response time is retained as `delivered_at`.
- The history endpoint is protected by the existing API authentication middleware when authentication is enabled. Read access follows the existing viewer-level GET policy.

### 46.2 Frontend Operations Center

The Operations page summarizes devices reporting, stale-device count, Resend configuration, and notification attempts. It displays device freshness using server receipt time and shows persistent alert history. The navigation remains responsive on mobile and tablet layouts.

### 46.3 Scope and limitations

The event history currently covers stale-telemetry notification attempts; it is not a complete audit trail of all operator actions, login activity, EV changes or simulation runs. It records notification delivery attempts only while the optional Resend alert monitor is enabled. In-memory stale-alert suppression remains process-local and does not guarantee cross-replica deduplication. A successful provider API response is not proof of inbox delivery or message readership. Telemetry health remains a software reporting indicator, not an electrical fault diagnosis.

### 46.4 Verification boundary

Backend regression coverage now checks migration version 7 and retrieval of a persisted notification event. Source inspection can confirm endpoint/model/UI wiring, but backend tests, frontend build and Docker integration must be executed in a configured environment before deployment approval.


## 47. Administrative audit logging — 2026-11-30

MegaVolt records successful state-changing API operations in the existing `operational_events` table using source `api_audit`. This reuses the persistent event store rather than introducing a second audit database.

### 47.1 Recorded actions

- EV creation, update and deletion (`/api/evs`).
- Site configuration changes (`/api/site-config`).
- Building load-profile replacement (`/api/load-profile`).
- Simulation execution and optimizer requests (`/api/simulation/run`, `/api/schedule/optimize`).
- Simulation history deletion.

Only successful responses (HTTP status below 400) are recorded. The event stores the HTTP method and route, authenticated username when authentication is enabled, response status, and server timestamp. Request bodies, passwords, tokens and EV payload details are deliberately not copied into audit messages.

### 47.2 Identity and access

- When authentication is enabled, the actor is taken from the verified signed bearer-token identity; the browser cannot choose the actor field.
- When authentication is disabled, the actor is labelled `authentication-disabled`. Such events are not attributable to an individual and should be treated as local/development trace records, not accountable production audit records.
- `GET /api/audit/events` returns recent audit-source events and is restricted to the administrator role when authentication is enabled. It supports a bounded `limit` parameter (1–500).
- The Operations Center displays the audit trail. Non-admin authenticated users receive an access-restricted message rather than breaking the rest of the Operations page.

### 47.3 Database migration and limits

Migration version 8 adds `operational_events.actor` with a backwards-compatible `system` default for older records. The migration recovery test removes and verifies restoration of this column.

This is an application-level audit trail of selected successful API mutations. It does not yet record failed requests, read-only access, authentication attempts, changes made directly in PostgreSQL, or every frontend interaction. It is not tamper-proof against database administrators and is not a replacement for an external append-only security log or regulatory audit system.

### 47.4 Verification boundary

Regression tests cover successful mutation recording, omission of request payload contents, admin-only audit retrieval and migration restoration of the actor column. Source inspection confirms the middleware, endpoint, model, migration and Operations Center integration. Backend tests, frontend build and Docker integration still require execution in a configured environment.


## 48. MegaVolt AI Assistant and consolidated component health — 2026-11-30

### 48.1 AI Assistant experience

A floating assistant is available throughout the authenticated React application. It can explain MegaVolt's architecture, optimizer methodology, simulation metrics, EV requests, load profiles, telemetry and operational monitoring. It can also answer questions using a small read-only snapshot of current database state.

The assistant is an explanatory interface, not an autonomous agent. It cannot create/update/delete EVs, modify site settings, run simulations, change schedules, publish MQTT commands or control physical charging equipment.

### 48.2 Backend integration and configuration

The FastAPI backend exposes:
- `GET /api/assistant/status` — returns whether an AI provider is configured, without exposing credentials.
- `POST /api/assistant/chat` — accepts a bounded user message and up to 12 conversation-history messages.

The implementation uses an OpenAI-compatible Chat Completions endpoint via the existing HTTPX dependency. Configure the following backend environment variables:
- `AI_API_KEY` — provider API key; required.
- `AI_BASE_URL` — provider's compatible `/chat/completions` endpoint; defaults to the OpenAI endpoint.
- `AI_MODEL` — provider model identifier; defaults to `gpt-4o-mini`.

The API key is passed only to the backend container. It must never be prefixed with `VITE_`, committed to Git, or embedded in the frontend. When no key is configured, the UI reports that the assistant is unavailable and the chat endpoint returns HTTP 503. Provider timeout, upstream failure and malformed responses are handled with bounded error messages.

### 48.3 Data context and privacy

Each request may include a compact snapshot of site ceiling, EV count and requested energy, building-load summary, latest saved simulation metrics, and telemetry device count/last receipt. The snapshot excludes EV names and authentication data. The assistant does not persist chat history in MegaVolt's database; the browser retains the current conversation in component memory only.

Chat messages and the read-only project snapshot are transmitted to the externally configured AI provider for inference. The provider's own retention and processing terms apply. Users must not submit passwords, API keys, confidential personal data or other sensitive information. Provider-side data retention is not controlled by MegaVolt.

The API bounds message length and history size, uses a request timeout, and grants viewer-level access to the read-only chat endpoint when role-based authentication is enabled. Other state-changing API operations remain operator/admin protected.

### 48.4 Assistant safety and domain boundaries

The system prompt instructs the assistant to:
- Treat database context as read-only and distinguish synthetic from measured data.
- Explain the production optimizer as a two-stage weighted-unmet-energy then load-sensitive slot-cost process.
- Avoid claims of global minimax optimization, electrical protection certification, transformer safety, validated live hardware telemetry or physical charger control.
- Avoid claiming to perform actions or alter project state.
- Avoid inventing Indian regulatory clauses; direct legal applicability questions to current official Central/State regulations and the relevant DISCOM.

The assistant's responses remain advisory and may be incorrect. The UI displays an AI accuracy and confidentiality warning.

### 48.5 Consolidated system component health

The Operations Center now calls `GET /api/operations/health`, which reports:
- API process response.
- PostgreSQL lightweight `SELECT 1` connectivity.
- MQTT subscriber state (disabled, connected or disconnected).
- AI provider configuration state.
- Resend email configuration state.
- Sentry error-monitoring configuration state.

Optional integrations marked `not_configured` are not failures. An enabled but disconnected MQTT subscriber is shown as a warning. This is application-level status, not host/container resource monitoring or electrical safety monitoring.

### 48.6 Verification boundary

Regression tests cover missing AI configuration, chat request validation, and operations health response shape. Source inspection confirms the assistant component, API, provider configuration, Docker environment pass-through, health endpoint and Operations Center integration. Live provider inference, backend test execution, frontend build and Docker integration remain unverified until run with configured infrastructure and an AI provider key.


## 49. AI-powered saved simulation analysis — 2026-11-30

### 49.1 Workflow

The Simulation History detail view provides an **Analyze this run** action. The operator can request an interpretation of a specific saved run without rerunning the optimizer or modifying its result. The response is displayed alongside the original saved metrics and load chart.

Endpoint: `POST /api/assistant/simulation/{run_id}/analysis`.

### 49.2 Input scope and privacy

The backend retrieves the saved simulation by ID and sends the AI provider a bounded snapshot containing:
- Run ID, timestamp, solver status, provenance, EV count, slot duration and configured site ceiling.
- Persisted aggregate simulation metrics.
- Building, unmanaged-total and coordinated-total load curves.
- Per-EV delivered and unmet energy aggregates.

EV names and original request payloads are not sent by this analysis endpoint. The endpoint does not accept arbitrary simulation JSON from the browser, so the analysis is anchored to the persisted result. The AI provider still receives the submitted snapshot for inference; provider retention terms apply.

### 49.3 Analysis instructions

The assistant is asked to explain:
1. Executive interpretation.
2. What the metrics show.
3. Capacity and unmet-energy trade-offs.
4. Data-quality and modelling caveats.
5. Practical next experiments.

It must distinguish kW from kWh, report any remaining coordinated overload, avoid inventing metrics, and describe suggestions as experiments rather than guaranteed improvements. It must preserve the actual two-stage optimizer description: first minimize priority-weighted unmet energy, then minimize load-sensitive slot cost. It must not claim the production optimizer solves a global minimax objective.

Synthetic or user-supplied-unverified provenance is explicitly identified as non-measured evidence. The site ceiling is a software scheduling input, not a verified transformer rating. AI analysis is explanatory and does not alter schedules, control chargers or certify electrical safety.

### 49.4 Access and failure handling

The endpoint is read-only and available to viewer-level users when role-based authentication is enabled. It returns 404 for unknown simulation IDs and 503 when the provider key is not configured. Provider timeouts and upstream errors are mapped to bounded API errors. The analysis is generated on demand and is not persisted as a new simulation or audit result.

### 49.5 Verification boundary

Regression tests cover missing provider configuration and unknown run IDs. Source inspection confirms that the endpoint retrieves persisted records, limits provider input to aggregate metrics and load curves, and that the History page displays the analysis beside the saved result. Live provider inference, full backend test execution, frontend build and Docker integration remain unverified until run in a configured environment.


## 50. Predictive energy management — chronological load forecast — 2026-11-30

### 50.1 Initial forecasting scope

The first forecasting milestone is a transparent baseline model for the currently saved ordered building-load profile. It is intentionally separate from the OR-Tools optimizer. Forecast values are not automatically supplied to scheduling or used to alter any saved simulation.

Endpoint: `GET /api/analytics/load-forecast?horizon=4` (horizon range 1–24 slots).

At least 12 ordered load slots are required. The endpoint reads the saved `load_points` in ascending slot order and returns future trend estimates, a last-value persistence forecast, training/holdout counts, observed summary statistics and limitations.

### 50.2 Methodology

- Convert the ordered load sequence to a finite, non-negative NumPy array.
- Reserve the final 20% of slots as a chronological holdout (minimum two slots).
- Fit a simple least-squares linear trend using only the earlier training slots.
- Predict the held-out segment and compute MAE and RMSE.
- Evaluate a persistence comparator that repeats the final training observation across the same holdout.
- Refit the trend using the complete available sequence and produce the requested future horizon.
- Clip negative trend estimates to zero because building demand cannot be negative.

No random shuffle is used. The persistence baseline provides a simple reference point; a trend model should not be described as better unless its holdout errors actually support that conclusion.

### 50.3 Frontend

A Forecasting page is available from the primary navigation. It displays future slot estimates, trend and persistence holdout MAE/RMSE, observed-slot count, and model limitations. It requires no AI provider key.

### 50.4 Important data and research limitations

The current `load_points` table represents one saved ordered profile, not timestamped multi-day history. The holdout is therefore a within-profile chronological evaluation, not a day-ahead evaluation across different dates. The current model has no weekday, time-of-day, weather, occupancy, tariff, seasonal, PV or calendar features. It does not establish generalization to future operating days or real Bhubaneswar sites.

For a defensible forecasting study, collect timestamped meter readings over multiple weeks, document sampling intervals and missing-data handling, compare against persistence and seasonal-naive baselines, and use rolling-origin evaluation with separate days/weeks. Report MAE and RMSE by forecast horizon and operating period. Do not claim ML accuracy or field validity from the current profile-only experiment.

### 50.5 Safety and integration boundary

Forecasts are advisory only and are not connected to the optimizer, charger control, relays, transformer protection or operational alarms. The configured site ceiling remains a software scheduling input, not a certified electrical limit.

### 50.6 Verification boundary

Regression tests cover minimum history length, chronological holdout structure, forecast horizon, output metrics and persistence baseline. Source inspection confirms the forecasting module, endpoint, navigation page and documentation. Backend tests and frontend build have not yet been executed in a configured environment.


## 51. EV charging coordination allocation transparency — 2026-11-30

### 51.1 Per-vehicle allocation summary

The production optimizer response now includes `ev_allocation_summary`, a per-EV explanation of the schedule produced by the existing two-stage CP-SAT objective. For each EV request it reports:
- Requested arrival and exclusive departure slots, plus the number of available slots.
- Number of slots with a positive scheduled charging allocation.
- First and last scheduled charging slots (null when no charging is allocated).
- Requested, delivered and unmet energy in kWh.
- Energy fulfilment percentage and the request's priority weight.

This summary is derived from the final solver schedule. It does not change decision variables, constraints, solver objectives or the selected allocation. An EV with zero requested energy is reported as 100% fulfilled to avoid division by zero.

### 51.2 Simulation interface

The per-EV result table now displays energy fulfilment and scheduled slots relative to the EV's availability window, alongside delivered/unmet energy and the slot-level charging profile. This makes it easier to identify which requests were fully served, partially served or not scheduled when site capacity is constrained.

### 51.3 Methodology and boundaries

The production optimization remains lexicographic in two stages:
1. Minimize priority-weighted unmet energy.
2. Fix the Stage 1 optimum and minimize load-sensitive slot cost.

The additional allocation summary is explanatory output only. It is not a fairness objective, does not guarantee equal fulfilment across EVs, and does not introduce a global minimax peak-demand objective. Priority weights continue to govern the Stage 1 unmet-energy trade-off.

The result is a planned software allocation, not confirmation of physical charging. The configured site import ceiling remains a scheduling constraint, not a transformer rating or electrical protection guarantee.

### 51.4 Verification boundary

Regression tests have been added for fully served and entirely unserved EV allocation summaries, including slot-window boundaries and zero-allocation reporting. Source-level checks can verify the optimizer, test, frontend and documentation changes; the test suite and frontend build must still be executed in a configured environment before deployment.


## 52. Multi-EV charging coordination diagnostics — 2026-11-30

### 52.1 Slot-level contention indicators

The optimizer response includes `coordination_analysis`. For each slot, MegaVolt compares the sum of charger nameplate power for EVs inside their availability windows with calculated site headroom (`site_limit_kw - building_load_kw`, floored at zero). Slots where simultaneous rated power exceeds headroom are listed with slot index, building load, headroom, concurrent rated power, excess and overlapping EV IDs.

This is a potential contention indicator. It does not mean all listed EVs would charge at rated power simultaneously, and it does not prove any particular EV caused unmet energy: requests can move across other available slots.

### 52.2 Per-EV unmet-energy diagnostic

For each EV, the analysis compares the charger-rating/availability-window energy maximum, the maximum energy that could fit individually into site headroom across its window, actual unmet energy and overlapping EV requests. It classifies unmet energy as charger/window insufficiency, insufficient individual site headroom, or shared-capacity/priority trade-off. These are explanatory heuristics, not formal infeasibility certificates or proof of causal attribution.

### 52.3 User interface and report

The Simulation page presents potential bottleneck slots, calculated headroom, concurrent rated charger power, excess rated power, overlapping request IDs and per-EV unmet-energy explanations. The printable simulation report includes per-EV diagnostic summaries.

### 52.4 Optimizer methodology preserved

No optimization variable, feasibility constraint, objective coefficient, solver limit or optimization stage was changed. The production method remains:
1. Minimize priority-weighted unmet energy.
2. Fix the Stage 1 result and minimize load-sensitive slot cost.

Diagnostics do not add a fairness guarantee or directly minimize global maximum demand.

### 52.5 Safety and verification boundaries

The analysis uses the configured software site ceiling and request-level charger ratings. It is not a transformer, feeder, phase, voltage or protection study; it does not issue charger commands or verify physical energy delivery. Regression tests cover overlapping demand, charger-window insufficiency and site-headroom insufficiency. Source inspection is not a substitute for executing the backend test suite and frontend build.


## 53. Intelligent charging rescheduling proposals — 2026-11-30

### 53.1 Operator-selected re-optimization

The saved Simulation History detail view allows an operator to select one or more EV requests for rescheduling. MegaVolt reconstructs the original request parameters from the persisted allocation and diagnostic snapshot, then calls the same production CP-SAT optimizer. All unselected EV allocations are frozen slot-for-slot; only selected EVs are allowed to move within their original arrival/departure windows and charger ratings.

The API returns a candidate schedule and compares delivered energy, unmet energy, coordinated peak and peak reduction against the original run. The candidate is a proposal only: it is not persisted, does not overwrite the original record, and does not issue a charger command. The operator must review the result and create a separately reviewed simulation if a new persisted record is required.

### 53.2 Optimization and validation

The existing lexicographic objective is unchanged: (1) minimize priority-weighted unmet energy, then (2) fix the Stage 1 optimum and minimize load-sensitive slot cost. Frozen allocations are enforced as equality constraints in integer watts. The optimizer continues to enforce each EV's availability window, charger maximum power, energy balance and the software site import ceiling.

The proposal endpoint rejects unknown or duplicate EV IDs and refuses saved records without the allocation metadata needed to reconstruct the original request. Reconstruction derives charger maximum power from the persisted charger-window energy maximum, availability duration and slot duration; therefore, older or incomplete history records are not silently guessed and will return a validation error.

### 53.3 Boundaries and verification

A rescheduling proposal is a counterfactual software schedule, not a physical control action or guarantee of delivered energy. Frozen EVs are held to the recorded allocation; the candidate may therefore be less optimal than a full-fleet re-optimization. The original saved run remains unchanged. Tests cover frozen-allocation preservation and invalid frozen schedules. Source inspection does not substitute for executing the backend test suite and frontend build.


## 54. Render deployment configuration

MegaVolt includes a Render Blueprint at `render.yaml` for a managed deployment consisting of:
- A Docker-based FastAPI service in the Singapore region.
- A React/Vite static site served by Render's global static hosting.
- A managed PostgreSQL 16 database.
- The API readiness check at `/health/ready`.
- Frontend SPA fallback routing.
- Production API authentication enabled, with a generated signing secret and an operator-supplied administrator password.
- A restricted CORS origin configured for the expected frontend Render hostname.

The backend normalizes Render's standard PostgreSQL connection URL to SQLAlchemy's `postgresql+psycopg://` dialect because the project uses psycopg 3. Its container listens on Render's `PORT` environment variable (default 10000).

### Initial deployment steps
1. Sign in to Render and connect the GitHub account that can access `kumaribaishnabidas/MegaVolt`.
2. Create a new Blueprint instance and select the repository's `main` branch.
3. Review the three proposed resources before applying: API, static frontend, and PostgreSQL.
4. Supply a strong `MEGAVOLT_ADMIN_PASSWORD` when prompted. Render generates `MEGAVOLT_AUTH_SECRET`; do not replace it with a committed value.
5. After resources are created, confirm the actual `onrender.com` hostnames. If Render assigned a different hostname because the proposed name was unavailable, update API `CORS_ALLOWED_ORIGINS` to the exact frontend origin and frontend `VITE_API_URL` to the exact API origin, then redeploy both services.
6. Wait for the API `/health/ready` check and frontend deployment to succeed. Verify login, authenticated API requests, simulation, history, and PostgreSQL persistence before public demonstration.

### Cost and persistence warning
The initial Blueprint uses Render's free service plans to avoid silently creating paid resources. Render's free PostgreSQL database expires after 30 days and free web services may spin down when idle. This is suitable only for an initial demonstration. Upgrade the database to a paid persistent plan and select appropriate web-service plans before relying on MegaVolt for ongoing use or retaining important simulation records. Confirm current pricing in the Render dashboard before applying.

### Optional integrations
AI provider credentials, MQTT broker credentials, Resend email credentials, and Sentry DSNs are intentionally not required for the initial deployment. Add them only when the team has configured the corresponding external services. Never put secrets in Git or frontend `VITE_*` variables.


## 55. SaaS interaction quality — loading, validation and recovery — 2026-12-01

### 55.1 Shared loading skeletons

A reusable React loading-skeleton component now provides table-row and list-row placeholders for EV Management and Simulation History. The placeholders communicate the approximate structure of incoming content while the initial API request is pending. They are accessible as a status region and respect the user's reduced-motion preference.

### 55.2 EV request validation

The EV registration/edit form performs explicit cross-field validation before sending a write request:
- Departure slot must be greater than arrival slot; departure remains exclusive.
- Requested energy and battery capacity must be positive.
- Requested energy cannot exceed the entered battery capacity.

The browser's native required/min/max input constraints remain in place. The backend remains authoritative for API and domain validation.

### 55.3 Recoverable list errors

EV Management and Simulation History expose a retry action when list retrieval fails. The user can retry without navigating away or losing the current page context. Existing destructive-action confirmation dialogs for EV removal and saved-run deletion are retained.

### 55.4 Deliberate UX omissions

Search in EV Management currently filters the already-loaded in-memory EV collection. Debouncing it would add avoidable interaction latency and does not reduce network traffic, so it is not introduced until search becomes server-backed. Optimistic updates are also not used for destructive or persisted operations; the interface waits for API confirmation before presenting success.

### 55.5 Verification boundary

The changes are limited to frontend loading feedback, form validation and retry affordances. They do not change API contracts, database records, simulation behavior or optimizer logic. Frontend build and automated tests must pass before this milestone is considered verified.


## 56. Docker Compose configuration correction — 2026-12-01

The root Compose file contained literal escaped newline characters inside the API environment mapping, causing `docker compose config --quiet` to fail before image builds could start. The affected environment entries have been restored as separate YAML mapping lines.

The Docker integration workflow also revealed that the API image starts Uvicorn on `${PORT:-10000}` while Compose maps and health-checks container port 8000, so the API never became healthy and `docker compose up -d` failed at the dependency gate. Compose now sets `PORT: ${PORT:-8000}` for the `api` service, aligning the listener, port mapping, health check and nginx proxy at port 8000. Render continues to inject its own `PORT`. Compose topology, database service and published ports are otherwise unchanged. The Docker integration workflow passed on commit `c4c8c29` (run `46495195866`), including stack startup, readiness, EV registration, saved load profile, OR-Tools scheduling and PostgreSQL persistence across an API restart.


## 57. Keyboard-driven navigation — command palette — 2026-12-01

MegaVolt now provides a command palette for navigating between the existing application sections. Users can open it with `Ctrl+K` (Windows/Linux) or `⌘K` (macOS), search page names and hints, move through results with the arrow keys, open the selected page with Enter, and close with Escape. A visible header control provides the same entry point for pointer and touch users.

The palette reuses the existing navigation registry and page-selection state; it does not create duplicate routes or change authorization rules. The currently selected page is identified in the result list. This is navigation assistance only and does not expose new backend capabilities.

## 58. Operator UX hardening milestone — 2026-12-01

This milestone improves authentication usability, tabular presentation, simulation-history discovery, safe bulk actions, responsive navigation, and removes verified dead frontend code. It does not change the production optimizer, persistence schema, API contracts, authentication hashing, authorization boundaries, or deployment topology.

It was integrated with the parallel loading, validation, Compose and command-palette work in sections 55–57. Shared table loading now delegates to the reusable `LoadingSkeleton`, and the desktop navigation, mobile menu and command palette share one page-selection function so choosing a page closes both transient surfaces.

### 58.1 Login password visibility and authentication UX

- Added `frontend/src/components/PasswordField.jsx`, a reusable password input with an independent Show/Hide control.
- The control is a real `type="button"` with `aria-label` and `aria-pressed`. It changes only the input `type` between `password` and `text`, never changes the entered value, and never submits the form.
- Visibility is hidden by default. The toggle sits inside the right side of the field, uses inline Lucide-style eye/eye-off SVG icons, has a visible focus ring, and supports keyboard activation.
- Native password-manager compatibility is preserved through `name`, `id`, `autoComplete="current-password"`, and a controlled value.
- Login now validates required fields, trims the username before submission, clears stale errors when the operator edits a field, exposes the error through an accessible alert, disables the submit button while the request is running, and shows a clear message for API or network failures.
- **Registration:** this repository contains no registration/sign-up page and no backend registration endpoint. Authentication is an environment-configured operator login in `backend/app/security.py`. No registration capability, confirm-password field, or account-creation API was invented. `PasswordField` is reusable if a registration form is added later with matching backend support.
- No password hashing, token signing, token lifetime, role mapping, or authorization rule was changed.

### 58.2 Reusable data table

Added `frontend/src/components/DataTable.jsx` and applied it to:
- the EV Management registered-vehicle list;
- the Simulation History saved-run list;
- the Benchmark Analysis raw paired-trial table.

The component provides:
- a semantic desktop `<table>` with `scope="col"` headings;
- a card-style mobile presentation with the primary column promoted;
- loading, empty and error states, with retry for load errors; initial loading renders the shared `LoadingSkeleton` (`variant="table"`) instead of duplicate placeholder markup;
- row rendering and row actions supplied through column definitions;
- optional selection with select-all, indeterminate state, selected count and clear selection;
- accessible checkbox labels and consistent spacing/typography through shared `.data-table` styles.

The Benchmark grouped summary remains a dedicated wide research matrix because its 17 columns are intended for side-by-side comparison; converting it to the card pattern would hide that comparative structure. The two-run comparison and reschedule tables keep their purpose-specific layouts.

### 58.3 Simulation History filters and sorting

The existing `GET /api/simulation/history?limit=100` contract is unchanged. Filtering and sorting are performed client-side on the returned latest 100 records:
- search by run identifier (`1`, `Run #1`, `#1`), solver status, simulation type, provenance or solver name;
- filter by simulation type and solver status;
- sort by newest/oldest date, peak reduction (high to low), unmet energy (low to high), or completion rate (high to low);
- show active filter/sort chips and a clear-all action;
- show an informative empty state with a clear-filters action.

The selected-run comparison, saved-run detail charts, AI analysis, reschedule proposal, and single-record delete confirmation remain. Missing metrics sort last rather than being fabricated. Filters apply only to the loaded window; server-side pagination/filtering is deferred.

### 58.4 Safe bulk selection and deletion

EV Management and Simulation History now support:
- per-row selection and select-all over the currently displayed rows;
- selected-item count, clear selection, and bulk-delete buttons;
- explicit browser confirmation that states the exact number of records;
- deletion through the existing single-record `DELETE` endpoints using `Promise.allSettled`;
- no optimistic removal: records are refreshed from the API after the operation;
- partial-failure reporting that names the failed IDs, keeps them selected, and tells the operator to retry;
- selection cleared when filters change so hidden rows cannot be deleted accidentally.

No bulk endpoint, new authorization path, or bypass of existing role checks was added. Bulk deletion is not atomic; a partial failure is reported rather than hidden.

### 58.5 Mobile navigation

The existing desktop navigation data is reused for a mobile disclosure below the `lg` breakpoint:
- `aria-expanded` and `aria-controls` on the trigger, with the active page shown in the trigger;
- the active page is marked with `aria-current="page"` and the existing active styling;
- Escape closes the menu and returns focus to the trigger; selecting a page also returns focus to the trigger;
- long labels truncate, and each mobile item uses a touch-friendly target;
- the same navigation entries and MegaVolt branding are used on every page; no second navigation model was introduced.

The desktop grid now uses `repeat(auto-fit,minmax(126px,1fr))` so all ten entries remain usable at narrower desktop widths. The same `selectPage` handler is used by the desktop navigation, the mobile menu and the command palette (section 57); choosing a page closes the menu and palette, and mobile selection returns focus to the menu trigger.

### 58.6 Dead-code and duplicate-logic audit

The audit searched all frontend source and tests for component, utility and CSS references, and checked that every imported dependency is used.

Removed:
- `DataTable`'s unused `footer` prop and render slot;
- the unused `.brand-mark` CSS rule;
- dead sub-640 px `.nav-shell`, `.nav-item` and `.nav-icon` rules that targeted navigation hidden at that breakpoint.

No unreferenced frontend component, utility module, test file or dependency was found. No backend endpoint, optimizer code, model or API contract was removed because none could be demonstrated unused without deleting documented functionality. Formatting helpers used by only one or two pages were left local rather than forced into a premature abstraction.

The `docker-compose.yml` escaped-newline repair made during this milestone is identical to the change documented in section 56 and merged from `origin/main`; the file parses as valid YAML with separate `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`, and `SENTRY_DSN` keys.

### 58.7 Verification

Frontend (local, Node 24.19.0; npm invoked as `npm.cmd` because the PowerShell npm shim is blocked by execution policy):
- `npm test`: 18 tests passed, 0 failed. This includes 5 new `simulationHistory` tests covering search, type/status filters, date/performance sorting, missing metrics, and unique filter values.
- `npm run build`: passed with Vite 6.4.6 after the `origin/main` merge; final bundle `index-*.js` ≈454.8 kB (≈142 kB gzip) and CSS ≈30.6 kB (≈7.3 kB gzip).

Backend (local, Python 3.14.2):
- `pytest tests/test_security.py tests/test_optimizer.py -q`: 28 passed.
- `pytest tests/test_scheduler.py tests/test_notifications.py tests/test_benchmark_runner.py -q`: 10 passed.
- The PostgreSQL-dependent suites (`tests/test_api.py` and `tests/test_telemetry.py`) were not run locally because no PostgreSQL server or Docker runtime is available in this environment. They are covered by the GitHub Actions backend workflow, which provisions PostgreSQL 16.
- Total locally executed backend tests: 38 passed.

Docker:
- The Docker CLI/engine is not available locally, so `docker compose config`, image builds and the integration stack were not run here.
- `docker-compose.yml` was parsed locally with PyYAML; it defines `db`, `api`, and `web`, with the repaired API environment keys and the aligned API listener port.
- GitHub Actions performed the authoritative Docker verification on commit `c4c8c29`: Compose validation, image builds, stack startup, readiness, frontend proxy, EV registration, optimization and PostgreSQL persistence across an API restart all passed (run `46495195866`).

No test is reported as passed unless it was actually executed. DB-dependent backend tests and Docker runtime checks are explicitly marked as environment-blocked locally and delegated to CI.

### 58.8 Build reproducibility

`frontend/package-lock.json` is now tracked so dependency resolution is repeatable across local builds and CI. The frontend workflow still uses `npm install`; switching to `npm ci` can be considered after the lockfile has been validated on the CI runner.

### 58.9 Limitations and deferred work

- No registration/sign-up flow exists; password visibility and confirm-password support cannot be added without a backend registration contract and product decision.
- History filtering and sorting are client-side over the latest 100 records; server-side search, pagination and date-range filtering are deferred.
- Bulk deletion is a client-coordinated sequence of single-record deletes, not an atomic transaction; partial success is surfaced explicitly.
- Destructive confirmation uses the native browser `confirm` dialog; a custom accessible modal with typed confirmation could be a future enhancement.
- The Benchmark grouped summary remains a wide research matrix rather than a mobile card table.
- DB-dependent pytest suites and Docker runtime validation remain CI-enforced because local PostgreSQL and Docker are unavailable.
- No optimizer formulation, API contract, authentication secret, password hashing, or role boundary was changed in this milestone.


## 59. Public landing page, prototype video player and authentication presentation

### 59.1 Public landing page
- Added frontend/src/components/PublicLanding.jsx as the unauthenticated public entry experience.
- Includes responsive navigation, project hero, TX-ELE-03 context, engineering workflow, capability cards with explicit implementation-status labels, benefits, FAQ, technology stack, GitHub links and project footer.
- The hero demand graphic is illustrative, not measured load data or experimental results.
- Explore Demo opens the application directly only when API authentication is disabled; when authentication is enabled it routes to the existing credential login. No authentication bypass or demo endpoint was invented.
- The backend currently exposes operator login only. Self-service registration is not available and was not fabricated.

### 59.2 Prototype explanation video
- Added a responsive HTML5 video player controlled by VITE_PROTOTYPE_VIDEO_URL, with optional VITE_PROTOTYPE_VIDEO_POSTER and VITE_PROTOTYPE_VIDEO_CAPTIONS.
- Without a configured video URL, the player displays a transparent “video is being prepared” fallback and links to frontend/public/prototype-video-storyboard.md.
- Added a 4–5 minute storyboard, narration and recording checklist. This is a recording package, not a finished video.
- No fabricated prototype recording or video URL is presented as available.

### 59.3 Authentication presentation
- Redesigned the existing login page as a responsive two-panel experience using the existing MegaVolt logo and reusable accessible PasswordField.
- Preserved the existing /api/auth/login request, bearer-token handling, backend roles and validation behavior.
- Added a return-to-landing action and clear account-provisioning note.
- The repository has no registration endpoint or signup page. Self-service registration and a confirm-password form were intentionally not fabricated; account provisioning remains administrator-managed.

### 59.4 Video configuration and limitations
- VITE_PROTOTYPE_VIDEO_URL: public browser-playable MP4 URL.
- VITE_PROTOTYPE_VIDEO_POSTER: optional poster image URL.
- VITE_PROTOTYPE_VIDEO_CAPTIONS: optional WebVTT captions URL.
- Rebuild/redeploy after changing Vite environment variables. The URL must be reachable by the deployed browser.
- Prototype video production remains pending an actual screen recording reviewed against the implemented application.
## 60. Public landing page milestone completion — 2026-12-01
- Added a dedicated public Documentation/resources section linking to the master documentation, quick-start README and prototype video storyboard.
- Expanded the landing navigation and responsive mobile menu with Documentation access.
- Added Product, Resources, Project and Legal footer information architecture without inventing certifications, partnerships or deployment claims.
- Kept the dashboard preview and demand graphic clearly framed as a software prototype/illustration; no measured load data or physical charger operation is claimed.
- Added manual dispatch and explicit read-only permissions to the PostgreSQL backend and frontend GitHub Actions workflows. Frontend CI now uses `npm ci` against the committed lockfile.
- Registration remains an access-request presentation only. A real registration system requires a persistent user model, Argon2/bcrypt password hashing, email verification, password reset, role assignment, rate limiting, audit events and administrator approval before account creation is enabled.


## 61. Explainable telemetry anomaly review — 2026-12-01

### 61.1 Design inspiration and scope
- Adapted the deterministic, explainable anomaly-screening pattern used in the user's ChhatraLekha project to EV charging telemetry.
- This is a domain-specific implementation, not a code or data merge. Student identifiers, academic rules, APAAR workflows, and ChhatraLekha's MongoDB/Android components are not part of MegaVolt.
- Added `backend/app/anomaly_detection.py` as a pure rule engine and `GET /api/anomalies/telemetry` as a read-only API.
- Added the React Anomaly review page and navigation entry.

### 61.2 Current deterministic checks
- `SITE_IMPORT_LIMIT_EXCEEDED`: latest received site-meter sample exceeds the configured site import limit.
- `CHARGER_POWER_WHILE_IDLE_OR_FAULT`: latest charger sample reports more than 0.25 kW while its state is idle or fault.
- `CHARGER_POWER_SPIKE`: latest charger power is above a robust recent baseline threshold (median plus the greater of three median absolute deviations or 1 kW); at least four prior charger samples are required.

Each finding includes a rule identifier, severity, device and reading reference, observed/reference values, explanation, and suggested review action. Findings are calculated from the most recent telemetry sample window and are not persisted as confirmed incidents.

### 61.3 Safety, provenance and limitations
- The endpoint uses received telemetry and the configured site limit; it does not consume synthetic simulation values or silently feed findings into the optimizer.
- The checks are screening signals, not fault diagnoses, calibrated meter validation, protection logic, or regulatory certification.
- The feature is read-only. It does not send MQTT commands, control chargers, trip breakers, or modify schedules.
- Power-spike detection is a simple robust baseline check, not a trained ML model. It can flag unusual but legitimate load changes and requires human review.
- No automated finding dismissal/acknowledgement workflow or cryptographic hash-chain audit ledger is claimed by this milestone; existing administrative API audit events remain unchanged.

### 61.4 Verification
- Added unit tests for site-limit exceedance, idle/fault draw, normal idle readings, power-spike baseline requirements, and latest-sample evaluation.
- CI results must be checked after the GitHub Actions workflows complete; do not treat a commit as proof that tests or deployment passed.


## 62. Judge-ready demo environment and public entry experience

This section supersedes earlier landing/auth notes where they describe demo access as a generic viewer session or state that public sign-up is not wired.

### 62.1 Demo tenant and seeded data
- The demo tenant is `MegaVolt Smart Infrastructure Demo`, stored in dedicated `demo_*` tables separate from production EVs, site settings, profiles and simulation history.
- It contains `Residential Apartment` and `IT Park Campus` records in Bhubaneswar. Each site has its own capacity input, hourly synthetic building profile, six vehicles, three illustrative charger records, two saved scenarios and site-specific simulation history.
- Seeded totals: five role identities, eight owners, twelve vehicles (five cars, five two-wheelers and two three-wheelers), six illustrative charger records, two profiles, four scenarios, five optimizer-generated runs, eight notifications and three announcements.
- Evening load windows cover 18:00–22:00. Vehicle records carry arrival/departure slots, energy requests, power limits and priority weights. The UI and API label these values synthetic; they are not Bhubaneswar meter readings or verified station availability.
- The optimizer runs through the same OR-Tools scheduling function used by the application. Comparison curves, energy delivered/unmet and capacity headroom come from those saved synthetic results.

### 62.2 Access, roles and isolation
- `DEMO_MODE_ENABLED` is the dedicated switch and defaults to `false` in `.env.example`, `backend/.env.example` and Compose. The Render blueprint sets it to `true` deliberately so the public judge demo can be used.
- Demo access also requires `MEGAVOLT_AUTH_ENABLED=true` and a valid `MEGAVOLT_AUTH_SECRET`. No reusable demo passwords or production credentials are stored in source.
- The login page’s Explore Demo button calls `POST /api/auth/demo`. The backend issues a signed, short-lived token only for the seeded EV Owner identity. It is rate-limited to ten sign-ins per IP per five minutes.
- Demo tokens can reach only `/api/demo/*` and `/api/auth/me`; the standard production API is blocked. Every demo request verifies the identity against the seeded identity table, organization and selected site. Each data query is scoped by organization and site.
- The role selector can switch only among the five seeded demo identities. This grants permissions only within the demo API. EV Owner is read-only; Charging Operator can run optimizer simulations; Facility Manager, Organization Administrator and Platform Administrator can update only the selected demo site’s scheduling ceiling. Demo users cannot access platform-wide settings.
- Demo communications are in-app synthetic records. No real email, external messaging or charger commands are sent.
- A small activity timestamp is refreshed during demo API use and by a 60-second workspace heartbeat. The restoration command refuses to restore data for five minutes after the latest activity, so it will not reset an actively used judge session.

### 62.3 Provision, configure and restore
- Existing deployments need the new `demo_*` tables created by the normal application schema creation/startup process. When demo access is enabled, startup seeds only when the demo organization is absent; it never resets user activity on login.
- Idempotent seed: from `backend/`, run `python scripts/seed_demo.py`. A repeat run does not duplicate records.
- Controlled restoration: from `backend/`, run `python scripts/seed_demo.py --restore`, then type `RESTORE-DEMO`. The command deletes only the demo tenant records, refuses when the demo was active in the last five minutes, and rebuilds the deterministic dataset. It does not touch production tables.
- To keep the public demo unavailable, set `DEMO_MODE_ENABLED=false`. The default local sample config keeps it disabled.

### 62.4 Judge walkthrough
1. Open the public landing page and choose Explore Demo, then choose Explore Demo once more on login to obtain the restricted session.
2. Follow the guided screens: Dashboard; Organization and sites; Vehicle fleet; Charging requests; Smart coordination; Interactive simulation; Load analytics; History and comparison; AI assistant; Notifications; Find EV Stations.
3. Change the site selector to compare the apartment and IT park synthetic datasets. Use “Explore as” to inspect each seeded role. The station page identifies the feature as not connected.
4. In a writable role, run a saved evening scenario. Inspect baseline/coordinated curves, delivery and unmet energy, capacity headroom, saved history and the assistant’s answers. Assistant replies use the selected site’s saved demo result and label it synthetic.
5. Use the bottom Previous / Next pager to move through regular sidebar feature screens; the demo workspace has its own guided pager and dashboard shortcut.

### 62.5 Public landing page, account creation and video
- The public landing page now includes responsive navigation, actual seeded optimizer charts from the sanitized public `/api/demo/preview` endpoint, project details, ten capability cards with availability labels, benefits, FAQ, resources and legal links.
- Sign Up opens the existing account creation form only when the API’s registration setting allows it. New accounts remain restricted to the backend’s viewer role. Google-only deployments continue to use Google sign-in.
- The walkthrough video player uses `VITE_PROTOTYPE_VIDEO_URL`, `VITE_PROTOTYPE_VIDEO_POSTER` and `VITE_PROTOTYPE_VIDEO_CAPTIONS`. The included walkthrough and its deterministic seeded-data generator are documented in section 63 below.
- Contact: `megavolt2124@gmail.com`. Privacy, terms and security pages are in-page destinations; Data Policy links to the same current privacy content until a dedicated policy is written.

### 62.6 Verification status for this milestone
- Frontend: `npm.cmd test` — 18 passed; `npm.cmd run build` — passed (Vite reports a non-blocking bundle-size advisory).
- Backend: the demo/security and database-independent functional suites — 55 passed. Full backend collection requires PostgreSQL because schema startup uses PostgreSQL advisory locks; a temporary SQLite full-suite attempt was stopped during collection for that reason.
- Docker integration: not run locally because the Docker CLI/runtime is unavailable. GitHub Actions workflows run frontend, backend-with-PostgreSQL and Docker integration checks after push; report their actual run status separately.
- A passing build or unit suite does not verify a deployed Render update. The Render deployment and GitHub Actions status must be checked after the commit is pushed.


## 63. Demo entry clarity and authentication concurrency — 2026-12-01

The sign-in page now describes the isolated judge workspace before entry: it starts in the read-only EV Owner role, supports additional roles only inside the seeded demo tenant, uses synthetic apartment and IT park records, and does not control real equipment. The session is held in page memory and is not restored after a refresh. The landing FAQ now describes these isolation and role boundaries accurately.

Fixed an authentication race in which a pending demo sign-in left the credential form, Google sign-in control and navigation usable. Login, registration, Google credential callbacks, demo entry, form controls, auth-mode switching and back navigation now share a mutual-exclusion state. This changes no role permissions, demo endpoint scope, tenant data, session-token format or account provisioning rules.

Verification after integration with the upstream judge-demo commit: `frontend/npm test` passed (18 tests); `frontend/npm run build` passed with a non-blocking advisory that the main minified JavaScript chunk exceeds 500 kB; the seven database-independent backend suites, including demo environment tests, passed (55 tests). PostgreSQL-backed API and Docker integration verification were not run because neither a PostgreSQL server nor Docker is available in this sandbox.


## 64. Security, performance and demo workflow audit — 2026-12-01

### 64.1 Audit scope and changes
- Reviewed authentication/token handling, demo middleware and tenant scoping, seeded identities/sites, restoration controls, API query patterns, frontend demo workspace, deployment defaults, dependency manifests and CI workflows.
- Added a FastAPI `TestClient` integration workflow that exercises demo sign-in, `/api/auth/me`, tenant/site context, role switching restricted to seeded identities, EV Owner read-only enforcement, operator simulation/history, analytics, site switching and cross-site/cross-tenant rejection. The test also verifies demo sessions cannot reach production EV routes and that the production EV table remains untouched.
- Demo analytics now retrieves only the newest simulation row and a SQL-side count; it no longer materializes every saved result JSON object for a latest-result/count view.
- The initial `pip-audit` scan reported two records for one unique pytest advisory (`PYSEC-2026-1845`, aliases `CVE-2025-71176` / `GHSA-6w46-j5rx-g56g`) against pytest 8.4.2. Raised the test dependency lower bound from `pytest>=8.0,<9.0` to `pytest>=9.0.3,<10.0`. Re-audit resolved pytest 9.2.0 and reported no known vulnerabilities. Initial `npm audit --json` reported zero vulnerabilities.

### 64.2 Verification evidence
- Frontend: `npm test` — 18 passed; `npm run build` — passed. Vite reports a non-blocking main JavaScript chunk size of 516.58 kB minified (158.71 kB gzip), slightly above its 500 kB advisory threshold.
- Backend database-independent tests: `pytest -q tests/test_demo_environment.py tests/test_optimizer.py tests/test_security.py` — 39 passed.
- Python dependencies: `pip-audit -r requirements.txt` after remediation — no known vulnerabilities. npm audit baseline — zero vulnerabilities.
- The new TestClient workflow and PostgreSQL-backed full suite were not executable in this sandbox: no PostgreSQL is listening on localhost:5432, and Docker is unavailable. GitHub Actions PostgreSQL and Compose results must be checked after publication; no CI result is inferred from local checks.

### 64.3 Residual risks and operating guidance
- Authentication is disabled by default in the Compose and example configurations. Keep that setting restricted to isolated local development; any shared or publicly reachable deployment must enable authentication, configure a strong unique `MEGAVOLT_AUTH_SECRET`, and set explicit production CORS origins. Compose also publishes PostgreSQL and uses a development fallback password unless overridden; do not expose that configuration to an untrusted network.
- Demo sign-in attempts use an atomic PostgreSQL upsert keyed by an HMAC of the client address, so workers and replicas sharing the application database share the ten-attempt fixed-window quota without storing raw IPs. The schema migration creates the counter table; demo sign-in fails closed with HTTP 503 if that shared store is unavailable, and HTTP 429 responses include `Retry-After`. Old counter rows are pruned periodically.
- The limiter trusts `request.client.host`; behind a reverse proxy, configure the ASGI server to trust forwarded client addresses only from known proxy IPs. Never trust arbitrary forwarded headers. Fixed windows can permit requests on both sides of a boundary; assess a sliding-window or token-bucket policy if stricter burst control is required. A dedicated Redis/Valkey store may be preferable at higher request volumes to avoid putting rate-limit writes on PostgreSQL.
- The demo workspace currently performs a six-request parallel refresh and a 60-second context heartbeat. This is reasonable for its small fixed dataset; monitor request rate if the judge workspace is served at larger scale.
- Split large frontend routes/charts into lazy chunks if future bundle growth or measured load-time data warrants it; the current size warning is a performance follow-up, not a failed build.
- This was a source/configuration and dependency review, not a penetration test, deployment scan, or production load test. No claim of comprehensive security certification is made.

### 64.4 Shared demo-login rate limiter — implementation update
- Replaced the process-local timestamp map with PostgreSQL-backed per-client counters, updated atomically using `INSERT ... ON CONFLICT DO UPDATE ... RETURNING` so concurrent API workers cannot independently grant the same quota.
- Client addresses are HMAC-SHA256 pseudonymized with the configured auth secret before persistence. Counters use 5-minute epoch windows, allow ten requests, return a `Retry-After` value on the eleventh request, and retain only a bounded number of old windows through periodic cleanup.
- Added schema migration 10 and an HTTP test covering the ten accepted sign-ins, the rejected eleventh request, the response header, and that the stored key is not the raw client address.
- Verification on commit `fb5d14b96bdac36ec7b32592bad1d140ecebd742`: PostgreSQL-backed backend CI passed (run [46572460057](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46572460057)); frontend tests/build passed (run [46572460062](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46572460062)); Docker integration passed (run [46572460029](https://github.com/kumaribaishnabidas/MegaVolt/actions/runs/46572460029)). The limiter itself requires PostgreSQL; a storage failure returns 503 rather than silently disabling the limit.


## Prototype submission walkthrough (software-only)

Use this reproducible walkthrough for the project demonstration. All values are synthetic and the model is not a physical electrical safety assessment.

1. Open the landing page and explain the problem statement and prototype boundary.
2. Sign in using the configured demo path or project credentials; do not expose secrets on screen.
3. Review the overview dashboard and identify the configured site import limit and synthetic building profile.
4. Open Vehicle requests and explain arrival/departure windows, requested energy, and power limits as scheduling inputs.
5. Open the charging plan and run a scheduling scenario. Compare the unmanaged baseline and coordinated schedule; explain any unmet energy and overload visibility rather than claiming infeasibility is solved.
6. Review saved runs, compare scenarios, and benchmark results. Clarify that benchmarks are software experiment results, not field measurements.
7. Show telemetry and anomaly views only as synthetic or unverified received-data demonstrations. Do not imply hardware control or calibrated measurement.
8. Show the system status and audit view if enabled. Explain the limits of audit verification and access-control validation honestly.
9. Close with the optimizer's objective, model assumptions, limitations, and planned validation steps.

### Submission integrity checklist
- [ ] Use synthetic/sample data labels throughout the presentation.
- [ ] Avoid claims of real-time charger control, protection coordination, certified simulation, or validated local measurements.
- [ ] Confirm the prototype starts from the documented Docker Compose command in the target environment.
- [ ] Confirm sign-in/demo access and the core scheduling flow before presenting.
- [ ] Do not expose credentials, tokens, or secrets in screenshots or recording.
- [ ] If a feature or test has not been verified, label it as unverified rather than claiming it is complete.

## 65. Narrated project walkthrough video

- The landing page now serves a completed, narrated walkthrough from `frontend/public/megavolt-walkthrough.mp4` by default. The bundled poster and English captions are `megavolt-walkthrough-poster.jpg` and `megavolt-walkthrough.vtt` in the same public folder. The HTML5 player supports playback controls, captions and full screen. The three existing `VITE_PROTOTYPE_VIDEO_*` values can point to hosted replacement assets.
- The 4-minute-42-second video has ten chapters covering the evening peak, system inputs, demo organization, vehicle windows, CP-SAT scheduling, scenario runs, baseline/coordinated curves, capacity headroom, site comparison, history and assistant. It uses original animated diagrams and charts generated from seeded optimizer output. It is not a screen recording; the landing page says so.
- All values shown are labelled synthetic. The apartment and IT park examples are seeded software scenarios, not actual Bhubaneswar meter readings or verified station availability. The narration describes the configured capacity as a scheduling ceiling and does not claim physical charger control or grid protection.
- To reproduce the assets, install `tools/video/requirements.txt` and run `python tools/video/generate_walkthrough.py` from the repository root. The generator creates a fresh in-memory database, seeds it through the project demo seed, and writes the MP4, poster and captions into `frontend/public/`; it does not mutate a deployment database.
- `frontend/public/prototype-video-storyboard.md` contains the ten chapter names, asset paths and rebuild instructions. Replace the local assets only with a reviewed walkthrough and keep the synthetic-data and prototype limitations clear.
- Verification for this video update is recorded after the frontend checks and deployment check below.
