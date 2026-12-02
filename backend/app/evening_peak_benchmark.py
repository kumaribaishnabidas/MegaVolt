"""Deterministic synthetic evening-peak benchmark for MegaVolt demonstrations."""
from types import SimpleNamespace

from app.optimizer import optimize_schedule
from app.electrical_model import assess_electrical_scenario


SCENARIOS = {
    "apartment": {
        "label": "Residential apartment",
        "building_kw": [72, 74, 77, 80, 84, 88, 91, 94, 96, 95, 92, 89, 86, 82, 78, 74],
        "transformer_kva": 160,
        "ev_count": 12,
        "site_limit_kw": 118,
        "energy_kwh": 9.0,
        "charger_kw": 7.0,
    },
    "it_park": {
        "label": "IT park campus",
        "building_kw": [145, 150, 158, 168, 180, 194, 205, 214, 220, 218, 210, 202, 194, 184, 174, 164],
        "transformer_kva": 315,
        "ev_count": 30,
        "site_limit_kw": 235,
        "energy_kwh": 12.0,
        "charger_kw": 7.0,
    },
}


def run_evening_peak_benchmark(
    scenario: str = "apartment",
    ev_count: int | None = None,
    transformer_rating_kva: float | None = None,
    site_limit_kw: float | None = None,
) -> dict:
    """Compare ASAP unmanaged charging with CP-SAT using bounded demo assumptions."""
    if scenario not in SCENARIOS:
        raise ValueError("scenario must be 'apartment' or 'it_park'.")
    config = dict(SCENARIOS[scenario])
    if ev_count is not None:
        if isinstance(ev_count, bool) or not isinstance(ev_count, int) or not 3 <= ev_count <= 60:
            raise ValueError("ev_count must be an integer between 3 and 60.")
        config["ev_count"] = ev_count
    if transformer_rating_kva is not None:
        if isinstance(transformer_rating_kva, bool) or not isinstance(transformer_rating_kva, (int, float)) or not 25 <= transformer_rating_kva <= 2000:
            raise ValueError("transformer_rating_kva must be between 25 and 2000.")
        config["transformer_kva"] = float(transformer_rating_kva)
    if site_limit_kw is not None:
        if isinstance(site_limit_kw, bool) or not isinstance(site_limit_kw, (int, float)) or not 20 <= site_limit_kw <= 1000:
            raise ValueError("site_limit_kw must be between 20 and 1000.")
        if site_limit_kw < max(config["building_kw"]):
            raise ValueError(
                f"site_limit_kw must be at least the selected scenario's peak building load "
                f"({max(config['building_kw'])} kW) so the benchmark baseline is feasible."
            )
        config["site_limit_kw"] = float(site_limit_kw)
    building = list(config["building_kw"])
    horizon = len(building)
    slot_minutes = 15
    evs = []
    baseline_by_ev = {}
    for index in range(config["ev_count"]):
        arrival = min(3 + (index % 5), horizon - 4)
        departure = min(horizon, arrival + 8 + (index % 4))
        ev_id = f"DEMO-EV-{index + 1:02d}"
        energy = config["energy_kwh"] + (index % 3) * 1.5
        evs.append(SimpleNamespace(
            id=ev_id,
            arrival_slot=arrival,
            departure_slot=departure,
            required_energy_kwh=energy,
            max_power_kw=config["charger_kw"],
            priority=1.0 + (index % 3) * 0.25,
        ))
        remaining = energy
        schedule = [0.0] * horizon
        for slot in range(arrival, departure):
            charge = min(config["charger_kw"], remaining * 60 / slot_minutes)
            schedule[slot] = charge
            remaining -= charge * slot_minutes / 60
            if remaining <= 1e-9:
                break
        baseline_by_ev[ev_id] = schedule

    optimized = optimize_schedule(
        site_limit_kw=config["site_limit_kw"],
        slot_minutes=slot_minutes,
        building_load_kw=building,
        evs=evs,
        solver_seed=20261202,
    )
    coordinated_by_ev = optimized["ev_charge_kw"]

    def phase_profiles(schedules):
        phases = [[load / 3.0 for load in building] for _ in range(3)]
        for index, ev in enumerate(evs):
            phase = index % 3
            slots = schedules[ev.id]
            for slot, power in enumerate(slots):
                phases[phase][slot] += power
        return phases

    common = {
        "slot_minutes": slot_minutes,
        "nominal_voltage_ll_v": 415,
        "power_factor": 0.95,
        "feeder_length_km": 0.18 if scenario == "apartment" else 0.25,
        "resistance_ohm_per_km": 0.38,
        "reactance_ohm_per_km": 0.08,
        "transformer_rating_kva": config["transformer_kva"],
        "ambient_temperature_c": 35,
        "top_oil_rise_at_rated_c": 55,
        "winding_hotspot_gradient_at_rated_c": 25,
        "oil_time_constant_minutes": 180,
        "winding_time_constant_minutes": 7,
    }
    before = assess_electrical_scenario(*phase_profiles(baseline_by_ev), **common)
    after = assess_electrical_scenario(*phase_profiles(coordinated_by_ev), **common)

    def summary(assessment, total_kw):
        loading = [row["transformer_loading_percent"] for row in assessment["slots"]]
        overload_slots = sum(value > 100 for value in loading)
        return {
            "peak_total_load_kw": max(total_kw),
            "peak_transformer_loading_percent": max(loading),
            "over_nameplate_slots": overload_slots,
            "over_nameplate_duration_minutes": overload_slots * slot_minutes,
            "max_phase_imbalance_percent": assessment["max_phase_imbalance_percent"],
            "max_estimated_voltage_drop_percent": assessment["max_estimated_voltage_drop_percent"],
            "max_estimated_hotspot_temperature_c": assessment["max_estimated_hotspot_temperature_c"],
            "slots": assessment["slots"],
        }

    unmanaged_total = [building[i] + sum(values[i] for values in baseline_by_ev.values()) for i in range(horizon)]
    coordinated_total = [building[i] + optimized["total_ev_charge_kw"][i] for i in range(horizon)]
    unmanaged = summary(before, unmanaged_total)
    coordinated = summary(after, coordinated_total)
    peak_reduction = unmanaged["peak_total_load_kw"] - coordinated["peak_total_load_kw"]
    return {
        "scenario": scenario,
        "scenario_label": config["label"],
        "data_provenance": "synthetic_demo",
        "time_window": {"start": "18:00", "end": "22:00", "slot_minutes": slot_minutes, "slot_count": horizon},
        "ev_count": config["ev_count"],
        "transformer_rating_kva": config["transformer_kva"],
        "site_grid_import_ceiling_kw": config["site_limit_kw"],
        "solver": optimized["solver"],
        "solver_status": optimized["status"],
        "solver_seed": 20261202,
        "lexicographic_optimality_proven": optimized["lexicographic_optimality_proven"],
        "unmanaged": unmanaged,
        "coordinated": coordinated,
        "peak_reduction_kw": peak_reduction,
        "peak_reduction_percent": (peak_reduction / unmanaged["peak_total_load_kw"] * 100) if unmanaged["peak_total_load_kw"] else 0.0,
        "energy_delivered_kwh": optimized["metrics"]["total_energy_delivered_kwh"],
        "energy_unmet_kwh": optimized["metrics"]["total_energy_unmet_kwh"],
        "fairness": optimized["fairness"],
        "note": "Synthetic illustrative scenario only. Transformer, phase, feeder and thermal values are screening estimates, not measured site data or protection settings.",
    }
