# MegaVolt backend design

## Approved runtime architecture
- **FastAPI** exposes typed JSON endpoints and interactive OpenAPI documentation.
- **PostgreSQL** stores EV inventory, the site import limit, and the building-load profile through SQLAlchemy 2.x and psycopg.
- **Google OR-Tools CP-SAT** solves the capacity-constrained EV charging schedule.
- **Pandas and NumPy** are included for future telemetry preparation and analysis; no forecast model is claimed yet.
- **MQTT + ESP32** are optional future telemetry/actuation interfaces. No physical charger command or hardware integration is claimed until implemented and bench-tested.

## Scheduling inputs
Each request supplies site import limit (kW), slot duration (minutes), non-EV building load per slot (kW), and EV arrival/departure slots, requested energy (kWh), charger rating (kW), and optional relative priority.

## Optimization formulation
Charging power is represented in integer watts. CP-SAT constrains each EV to its availability window and charger rating, and enforces:
`building_load_kw[t] + sum(ev_charge_kw[i,t]) <= site_limit_kw`.
An unmet-energy slack variable permits infeasible requests to be represented honestly. The objective strongly penalizes unmet energy, then prefers lower-load/earlier charging slots. Solver status is returned with the schedule.

The objective is a prototype scheduling policy, not a validated tariff optimizer or globally optimal operational policy. Benchmark and tune it against representative measured data before field use.

## Baseline and metrics
The unmanaged baseline charges each EV at rated power immediately after arrival until its requested energy is delivered or it departs. The coordinated scenario uses the configured site limit. Metrics include unmanaged/coordinated peaks, peak reduction, overload slots and duration, requested/delivered/unmet energy, and completion rate.

## Electrical interpretation and limitations
The configured site limit is an import-cap assumption and must be set from verified site/transformer/feeder constraints. If building demand alone exceeds it, EV scheduling cannot remove that overload. This prototype does not calculate voltage drop, phase imbalance, transformer thermal dynamics, relay curves, fault current, or protection coordination. It does not send commands to physical chargers.

## Data integrity and forecasting
Bundled scenario values are synthetic, not measured Bhubaneswar, apartment, IT-park, transformer, feeder, or DISCOM data. Do not train or claim forecasting accuracy from one synthetic day. A forecast requires multi-day timestamped data, chronological validation, baseline comparison, and MAE/RMSE reporting.
