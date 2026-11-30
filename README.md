# MegaVolt
**TX-ELE-03 · EV Charging Load Coordination System for Residential Apartments and IT Park Campuses**

MegaVolt is a backend-first prototype for coordinating EV charging under a configurable site import limit. It compares unmanaged charging with scheduled charging and reports peak-load and energy-delivery metrics.

## Backend
- Flask REST API and SQLAlchemy persistence
- EV registry, site-capacity configuration, and building-load profile endpoints
- Deterministic priority-weighted charging allocation
- 24-hour synthetic evening-peak scenario and automated scheduler/API tests

## Electrical constraints
For every time slot, the scheduler enforces:
`building_load_kw + sum(ev_charge_kw) <= site_limit_kw`
and each EV's charging power is bounded by its charger rating and its remaining requested energy. Arrival and departure windows are respected. Infeasible energy requests are returned as unmet energy.

This is a scheduling prototype, not a certified protection system. It does not operate relays or replace feeder/transformer protection. Configure limits from verified electrical ratings before using real data.

## Quick start
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```
The API runs at http://127.0.0.1:5000. SQLite is the default for local development. Set `DATABASE_URL` to a MySQL SQLAlchemy connection URL for deployment.

## Endpoints
- `GET /health`
- `GET /api/evs`, `POST /api/evs`, `DELETE /api/evs/<id>`
- `GET /api/site-config`, `PUT /api/site-config`
- `GET /api/load-profile`, `POST /api/load-profile`
- `POST /api/schedule/optimize`
- `POST /api/simulation/run`

## Run the synthetic 24-hour scenario

From the `backend` directory:

```bash
python -m simulation.evening_scenario
```

The output includes the uncontrolled and coordinated load curves, peak reduction, overload slots and duration, energy delivered, and unmet energy.

## Tests
```bash
cd backend
pytest -q
```

Demo values are synthetic and illustrative, not measured Bhubaneswar feeder, apartment, campus, transformer, or relay-event data. The stated 6 PM–10 PM peak is a project assumption until validated with local measurements.
