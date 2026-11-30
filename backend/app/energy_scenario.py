"""Simple, provenance-labelled energy resource scenario accounting.

This is a software-only profile calculator, not an electrical simulation or
control system. Storage is represented as a user-provided signed profile; no
state-of-charge, inverter, voltage, protection or physical constraints are solved.
"""
from math import isfinite


def calculate_energy_resource_scenario(
    *,
    site_limit_kw: float,
    slot_minutes: int,
    building_load_kw: list[float],
    ev_load_kw: list[float],
    pv_generation_kw: list[float],
    storage_net_kw: list[float],
):
    profiles = {
        "building_load_kw": building_load_kw,
        "ev_load_kw": ev_load_kw,
        "pv_generation_kw": pv_generation_kw,
        "storage_net_kw": storage_net_kw,
    }
    horizon = len(building_load_kw)
    if horizon < 1 or any(len(values) != horizon for values in profiles.values()):
        raise ValueError("All profiles must have the same non-empty length.")
    if slot_minutes not in (15, 20, 30, 60):
        raise ValueError("slot_minutes must be 15, 20, 30, or 60.")
    if not isinstance(site_limit_kw, (int, float)) or not isfinite(site_limit_kw) or site_limit_kw <= 0:
        raise ValueError("site_limit_kw must be finite and positive.")
    for name, values in profiles.items():
        if any(not isinstance(value, (int, float)) or not isfinite(value) or value < 0 for value in (values if name != "storage_net_kw" else [abs(v) for v in values])):
            raise ValueError(f"{name} values must be finite.")
    net = [
        max(0.0, building_load_kw[i] + ev_load_kw[i] + storage_net_kw[i] - pv_generation_kw[i])
        for i in range(horizon)
    ]
    overload = [i for i, value in enumerate(net) if value > site_limit_kw]
    hours = slot_minutes / 60
    return {
        "model": "profile_balance_v1",
        "slot_minutes": slot_minutes,
        "site_limit_kw": site_limit_kw,
        "profile_count": horizon,
        "net_import_kw": net,
        "metrics": {
            "building_peak_kw": max(building_load_kw),
            "ev_peak_kw": max(ev_load_kw),
            "pv_peak_kw": max(pv_generation_kw),
            "net_import_peak_kw": max(net),
            "net_import_average_kw": sum(net) / horizon,
            "net_import_energy_kwh": sum(net) * hours,
            "site_limit_exceedance_slots": len(overload),
            "site_limit_exceedance_hours": len(overload) * hours,
            "exceedance_slot_indices": overload,
        },
        "assumptions": [
            "Profiles are scenario inputs, not measured or validated electrical data.",
            "Storage net profile is signed: positive values represent modeled discharge contribution and negative values represent modeled charging demand.",
            "PV and storage are simple profile offsets; state of charge, efficiency, inverter limits, electrical dynamics and protection behavior are not modeled.",
            "Results are advisory accounting outputs and must not be used to control equipment or make electrical safety decisions.",
        ],
    }
