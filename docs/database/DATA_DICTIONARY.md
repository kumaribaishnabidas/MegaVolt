# Data Dictionary (Initial)

## EV
- `name`: EV label.
- `battery_capacity_kwh`: battery capacity value.
- `max_power_kw`: charger power limit.
- `arrival_slot`, `departure_slot`: charging availability interval.
- `required_energy_kwh`: requested energy.
- `priority`: priority weight input.

## Site configuration and load
- `site_limit_kw`: configured site import limit.
- `slot_minutes`: scheduling time-step length.
- `slot`: indexed load-profile time slot.
- `building_load_kw`: non-EV load input for that slot.

## Simulation
Simulation records store creation time, provenance/type, solver status, site limit, slot length, EV count, metrics and result JSON. The JSON structure may evolve; consult schemas and API contracts.

## Telemetry
Telemetry records include device identity/type, measured/received times, measurement fields, optional boot/sequence identifiers and payload JSON. Only include genuine measurement data when source and provenance are established.

This initial dictionary is intentionally partial; review model fields, schema validation and migrations before expanding it.
