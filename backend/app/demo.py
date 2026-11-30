"""Synthetic 24-hour demo data. Not measured site telemetry."""
DEMO_SCENARIO = {
    "site_limit_kw":100,"slot_minutes":60,
    "building_load_kw":[38,35,33,32,32,35,42,50,58,62,65,67,68,66,64,63,66,72,80,84,78,65,52,44],
    "evs":[
      {"id":"APT-01","arrival_slot":17,"departure_slot":23,"required_energy_kwh":22,"max_power_kw":7.2,"priority":2},
      {"id":"APT-02","arrival_slot":18,"departure_slot":24,"required_energy_kwh":28,"max_power_kw":11,"priority":1},
      {"id":"APT-03","arrival_slot":16,"departure_slot":22,"required_energy_kwh":16,"max_power_kw":7.2,"priority":1.5},
      {"id":"ITPARK-01","arrival_slot":15,"departure_slot":21,"required_energy_kwh":32,"max_power_kw":11,"priority":1},
      {"id":"ITPARK-02","arrival_slot":17,"departure_slot":24,"required_energy_kwh":18,"max_power_kw":7.2,"priority":1},
      {"id":"APT-04","arrival_slot":19,"departure_slot":24,"required_energy_kwh":12,"max_power_kw":3.3,"priority":1.2}
    ]
}
