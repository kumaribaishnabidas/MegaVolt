# MegaVolt backend design

## Runtime components
- Flask exposes JSON endpoints.
- SQLAlchemy persists EV inventory, the site import limit, and the latest building-load profile.
- The scheduling service is a pure Python module, independent of Flask and the database. This makes its electrical constraints testable in isolation.
- The simulation module provides repeatable synthetic scenarios.

## Scheduling inputs
Each scheduling request supplies:
- site import limit in kW
- slot duration in minutes
- non-EV building load for each slot in kW
- EV arrival and departure slot indices
- requested charging energy in kWh
- charger maximum power in kW
- optional relative priority (default 1.0)

## Allocation method
The current prototype uses a deterministic, priority-weighted allocation over each time slot. EVs are considered within their availability windows. The scheduler allocates only remaining site headroom, and never allocates above the charger rating or the EV's remaining energy requirement. Requests are processed with earlier departure times first when ordering the active set.

This is a transparent heuristic, not a mathematical proof of global optimality. A future optimization phase can compare it with a linear-programming or MILP formulation.

## Baseline and metrics
The unmanaged baseline charges each EV at rated power immediately after arrival until the requested energy is delivered or the EV departs. The coordinated scenario uses the site limit.

Reported metrics include:
- uncontrolled and coordinated peak demand
- peak reduction in kW and percent
- overload slot count and duration
- building-only overload slots
- requested, delivered, and unmet EV energy
- energy completion rate

## Electrical interpretation
The configured site limit is an import-cap assumption for the prototype. It must be set from verified transformer/feeder/site operating constraints. If non-EV building demand alone exceeds this limit, EV scheduling cannot remove that overload; the result flags it separately. This prototype does not calculate voltage drop, phase imbalance, thermal dynamics, relay curves, fault current, or protection coordination, and it does not send commands to physical chargers.

## Data integrity
All bundled scenario values are synthetic. Do not present them as measured Bhubaneswar, apartment, IT-park, transformer, feeder, or DISCOM data. For field evaluation, collect timestamped building-meter readings, charger telemetry, EV arrival/departure and energy requests, and verified equipment ratings. Record sampling interval, missing-data handling, and measurement provenance.

## Forecasting roadmap
Do not train or claim a predictive model from the single synthetic day. A defensible forecast requires a multi-day historical time series with timestamps and explanatory variables. After obtaining data, compare a seasonal-naive baseline with candidate regression/time-series models using chronological train/validation/test splits and MAE/RMSE. Forecast uncertainty should be reflected in the scheduler's operating margin.
