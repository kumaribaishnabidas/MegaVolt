# MegaVolt
**TX-ELE-03 · EV Charging Load Coordination System for Residential Apartments and IT Park Campuses**

MegaVolt coordinates EV charging under a configurable site import limit. It compares unmanaged charging with an optimization-based schedule and reports peak-load, overload, and energy-delivery metrics.

## Approved technology stack
- **Frontend:** React.js + Tailwind CSS
- **Backend:** Python + FastAPI
- **Database:** PostgreSQL
- **Optimization:** Google OR-Tools (CP-SAT)
- **IoT:** MQTT + ESP32 (optional integration)
- **Data Science:** Pandas + NumPy
- **Visualization:** Chart.js
- **Deployment:** Docker + Docker Compose

No alternate framework, database, optimizer, frontend, or visualization stack is part of the project baseline.

## Run the complete application
Install Docker Desktop / Docker Engine, then run from the repository root:
```bash
docker compose up --build
```
- React dashboard: http://localhost:5173
- FastAPI: http://localhost:8000
- Interactive API documentation: http://localhost:8000/docs
- PostgreSQL: localhost:5432

## Run services locally
Backend:
```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload
```
Frontend:
```bash
cd frontend
npm install
npm run dev
```
Set `DATABASE_URL` to a PostgreSQL connection string. The application does not fall back to SQLite.

## API
- `GET /health`
- `GET /api/evs`, `POST /api/evs`, `DELETE /api/evs/{id}`
- `GET /api/site-config`, `PUT /api/site-config`
- `GET /api/load-profile`, `POST /api/load-profile`
- `POST /api/schedule/optimize`
- `POST /api/simulation/run`

## Electrical model and limitations
For each time slot:
`building_load_kw + sum(ev_charge_kw) <= site_limit_kw`
and EV charging is constrained by charger rating and arrival/departure windows. OR-Tools reports energy that cannot be delivered before departure.

This is a scheduling prototype, not a certified protection system. It does not operate relays or replace feeder/transformer protection. MQTT/ESP32 hardware connectivity is optional and is not represented as live hardware integration until implemented and tested.

The bundled 24-hour load profile and EV requests are synthetic demonstration data, not measured Bhubaneswar feeder, apartment, campus, transformer, or relay-event data. The stated evening peak is a project assumption until validated with local measurements.
