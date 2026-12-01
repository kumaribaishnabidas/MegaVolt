# MegaVolt Phase 1 — Energy Intelligence Development

## Scope

This feature branch extends MegaVolt's software-only decision-support capabilities while retaining the approved React, FastAPI, PostgreSQL, NumPy/Pandas and OR-Tools stack.

Implemented in this increment:

- Forecast uncertainty band: the existing chronological linear-trend forecast now returns a heuristic 80% residual band alongside its existing persistence comparison and holdout metrics.
- EV fairness: per-request energy fulfilment ratios, Jain fairness index, mean fulfilment and fulfilment gap.
- Solar and battery scenario: solar-first load offset, bounded battery charging/discharging, state-of-charge accounting and estimated grid import.
- Cost and carbon estimates: per-slot charging energy multiplied by user-configured tariff and carbon-intensity assumptions.
- Site digital-twin snapshot: a read-only, per-slot representation of supplied building, EV and solar scenario values with configured-limit flags.
- Research comparison: paired baseline/candidate peak and mean load metrics plus runtime input.
- Frontend workspace: Energy intelligence navigation page for entering aligned scenario series and viewing the calculations.
- API endpoints under `/api/energy`: `/fairness`, `/economics`, `/site-balance`, `/digital-twin`, and `/research/compare`.

## API input examples

All endpoints accept JSON objects with keys matching the corresponding calculation function in `backend/app/energy_intelligence.py`.

### Fairness

```json
{
  "requested_energy_kwh": {"EV-01": 20, "EV-02": 10},
  "delivered_energy_kwh": {"EV-01": 16, "EV-02": 8}
}
```

### Economics

```json
{
  "charging_power_kw": [4, 6, 3],
  "slot_minutes": 60,
  "tariff_per_kwh": [6.5, 9.0, 7.0],
  "carbon_intensity_kg_per_kwh": [0.72, 0.66, 0.70]
}
```

### Solar and battery balance

```json
{
  "building_load_kw": [30, 35, 28],
  "ev_charge_kw": [8, 10, 6],
  "solar_generation_kw": [4, 16, 10],
  "slot_minutes": 60,
  "battery_capacity_kwh": 20,
  "initial_battery_soc_kwh": 8,
  "battery_charge_limit_kw": 5,
  "battery_discharge_limit_kw": 5,
  "round_trip_efficiency": 0.9
}
```

## Calculation assumptions

- Energy per slot is power in kW multiplied by slot duration in hours.
- Tariffs and carbon intensity are scenario inputs. They are not fetched from a utility, DISCOM or live grid-intensity provider.
- The battery model uses a configurable round-trip efficiency and equal square-root one-way charge/discharge efficiencies.
- Solar generation offsets the combined building and EV load first. Surplus may charge the simulated battery; a deficit may be partially supplied by the battery.
- The fairness index is calculated from EV energy-fulfilment ratios, not from charging time or monetary value. Zero-request EVs are excluded.
- The digital-twin view is a snapshot of supplied arrays, not a live synchronized model of physical assets.
- Research comparisons are descriptive. Claims of algorithm superiority require matched inputs, equal delivered energy, constraint checks, repeated trials and documented statistical analysis.
- The forecast band is a heuristic residual band, not a calibrated confidence or prediction interval. The existing forecaster still uses a single ordered profile; multi-day timestamped data is needed for stronger validation.

## Safety and data integrity

- These endpoints are advisory calculations and do not issue charger, inverter, battery, relay or breaker commands.
- No physical electrical limits are inferred from these scenario values.
- Label synthetic demo data, user-supplied unverified data and future measured telemetry distinctly.
- Do not describe estimated cost or emissions as a bill, verified carbon accounting, or official utility value.
- Keep any future hardware integration receive-only unless a separately reviewed and approved safety architecture is established.

## Validation

Run the backend suite from the backend directory:

```bash
pytest -q
```

The new pure-function tests cover fairness, cost and carbon arithmetic, battery state-of-charge bounds, digital-twin limit flags, research metrics and forecast interval shape. Full backend, frontend, browser and Docker integration workflows must pass before this branch is considered ready for review.

## Follow-up work

1. Connect fairness metrics directly to saved optimizer results, with explicit per-EV requested and delivered energy.
2. Add timestamped multi-day forecast datasets and rolling-origin backtesting.
3. Persist scenario assumptions and analysis outputs as versioned research runs.
4. Add a scenario chart for solar, battery, grid import and site ceiling.
5. Add reproducible multi-seed benchmark exports and uncertainty summaries.
6. Extend the site representation with verified asset metadata only when authoritative source data is available.
