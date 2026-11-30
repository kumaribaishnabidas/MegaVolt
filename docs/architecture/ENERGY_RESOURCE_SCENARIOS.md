# Energy Resource Scenario Model

## Purpose
Explore software scenarios involving site demand, PV production, stationary-storage abstractions and EV requests, using synthetic profiles. This is a planning simulation, not a real-time dispatch/control system.

## Model inputs (planned)
- Base building load series.
- PV generation series (synthetic or provenance-marked input).
- Storage scenario parameters and initial state abstraction.
- EV availability, requested energy and charger-power inputs.
- Site import-capacity assumption and time-slot definition.

## Outputs (planned)
- Net modeled site demand series.
- Modeled PV contribution and storage scenario contribution.
- EV schedule and unmet-energy metrics from the existing optimization path where compatible.
- Scenario comparison and assumptions report.

No real battery, PV inverter or charger actuation is supported. No safety/protection decisions are made by these scenarios.
