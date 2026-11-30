# Energy Resource Scenario Model

## Implemented: profile-balance endpoint
The software-only calculator is available through `POST /api/energy/scenario`. It accepts equally sized profiles for building load, EV load, photovoltaic generation and signed storage net power, plus a software site-limit assumption and time-slot duration. Profiles are supplied by the caller; this endpoint does not generate profiles, persist scenarios or alter the optimizer's scheduling objective.

## Profile convention
- Building load, EV load and PV generation inputs are finite, non-negative profile values.
- Storage net profile is signed: positive values represent a modeled discharge contribution; negative values represent modeled charging demand.
- The net-import accounting result per slot is `max(0, building + EV + storage_net - PV)`.
- The response includes aggregate peak, average, energy and site-limit exceedance metrics.

## Explicit model limitations
This is profile accounting, not a power-flow or battery simulation. It does not model state of charge, battery capacity, round-trip efficiency, inverter limits, electrical dynamics, grid voltage, protection, or actual hardware. Profiles and limits are scenario assumptions, not measurements or engineering ratings. Results are advisory and must not be used to operate equipment.

## Future work
Synthetic profile generation, scenario comparison UI, constrained storage state simulation and explicit integration into optimizer inputs remain future stages and require validation. Existing optimizer logic is unchanged.
