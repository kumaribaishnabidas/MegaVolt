# Energy Scenario Sensitivity

## Purpose

The `POST /api/energy/scenario-sensitivity` endpoint adds a bounded research calculation for independently varying solar generation, tariff and carbon-intensity assumptions. It runs in the energy-analysis layer and does not alter the CP-SAT optimizer, a saved simulation, or any charging schedule.

## Request

All time-series arrays must use the same slot count. The calculation requires:

- `building_load_kw`
- `ev_charge_kw`
- `solar_generation_kw`
- `slot_minutes` (15, 20, 30 or 60)
- `tariff_per_kwh`
- `carbon_intensity_kg_per_kwh`

Optional factor arrays:

- `solar_factors` (default `[0, 0.5, 1, 1.5]`)
- `tariff_factors` (default `[0.8, 1, 1.2]`)
- `carbon_factors` (default `[0.8, 1, 1.2]`)

Optional battery assumptions use the same names and constraints as the site-balance endpoint.

Example:

```json
{
  "building_load_kw": [5, 5, 5],
  "ev_charge_kw": [2, 2, 2],
  "solar_generation_kw": [0, 3, 5],
  "slot_minutes": 60,
  "tariff_per_kwh": [5, 8, 10],
  "carbon_intensity_kg_per_kwh": [0.5, 0.4, 0.3],
  "solar_factors": [0, 0.5, 1, 1.5],
  "tariff_factors": [0.8, 1, 1.2],
  "carbon_factors": [0.8, 1, 1.2]
}
```

## Guardrails and interpretation

- Each factor array accepts 1–4 unique finite non-negative values.
- The Cartesian product is capped at 64 combinations before calculations begin.
- Every combination starts from the same supplied initial battery state; the rows are independent scenarios, not a sequential dispatch plan.
- Solar, tariff and carbon factors are applied independently.
- Grid cost and emissions are calculated from estimated grid import after the solar/battery energy balance, rather than from EV charging power alone.
- All inputs are assumptions supplied by the caller. The endpoint does not retrieve live utility tariffs or grid factors.
- Results are descriptive software estimates, not measured site data, utility bills, carbon-accounting statements or instructions to control physical equipment.
- The optimizer schedule is not changed.

## Validation

The pure calculation is covered by `backend/tests/test_energy_sensitivity.py`. Run the complete backend suite with `pytest -q` from `backend/`.

## Research exports

After a successful matrix evaluation, the Energy Intelligence panel offers:

- **CSV** — includes a metadata row, every supplied input time slot, each evaluated scenario, and the assumption note. Cells are quoted and spreadsheet-formula prefixes are neutralized.
- **JSON** — versioned as `megavolt.energy-sensitivity.v1`, preserving the full request assumptions, result combinations, export timestamp and interpretation flags.

Exports are local downloads from the browser. They do not create database records or imply that scenario assumptions have been independently verified. Keep the input data and provenance with any report shared outside the project.


## Persistent saved sensitivity experiments

The API now provides an additive PostgreSQL-backed snapshot workflow:

- `POST /api/energy/sensitivity-experiments`: accepts a name, description, provenance note and input object; recalculates the matrix server-side and saves only after successful validation.
- `GET /api/energy/sensitivity-experiments?limit=50`: lists snapshots (limit 1–100).
- `GET /api/energy/sensitivity-experiments/{id}`: retrieves an individual snapshot.
- `POST /api/energy/sensitivity-experiments/compare`: returns selected saved snapshots side-by-side for descriptive comparison (2–50 IDs); does not claim causal or statistical significance.

Schema migration 12 adds a dedicated table, separate from simulation runs and research schedule experiments. Snapshots preserve schema version, full input object, result, provenance note, name/description and timestamp. The Energy Sensitivity panel includes save, list refresh and snapshot/comparison JSON export controls. This persistence feature is code on the development branch and requires the normal migration/deployment process before it is available in hosted environments.

Saved-snapshot comparison returns compatibility checks for schema, slot duration, slot-series length, identical base profiles, and matching battery assumptions (capacity, initial state of charge, charge/discharge limits and round-trip efficiency). Multiplier grids may differ while comparison remains compatible. The frontend provides per-record JSON snapshots and selected experiment comparison CSV/JSON exports (scenario-level rows).
