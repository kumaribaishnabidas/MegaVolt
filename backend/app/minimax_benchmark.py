"""Benchmark-only minimax variant for comparison with the production objective.

This module deliberately does not replace the production scheduler or API.
It uses the same integer-watt, watt-minute constraints and weighted unmet-energy
first stage, then minimizes the maximum combined site demand in stage two.
"""
from time import perf_counter

from ortools.sat.python import cp_model


def optimize_schedule_minimax_benchmark(site_limit_kw, slot_minutes, building_load_kw, evs):
    """Return a minimax schedule for controlled objective comparisons.

    Inputs follow the validated EV objects accepted by optimize_schedule().
    The site-capacity and EV availability constraints are identical in meaning.
    """
    if not evs:
        peak = max(building_load_kw)
        return {
            "status": "OPTIMAL",
            "stage_one_status": "OPTIMAL",
            "stage_two_status": "OPTIMAL",
            "stage_one_runtime_seconds": 0.0,
            "stage_two_runtime_seconds": 0.0,
            "total_solver_runtime_seconds": 0.0,
            "ev_charge_kw": {},
            "coordinated_total_load_kw": list(building_load_kw),
            "coordinated_peak_kw": peak,
            "total_energy_delivered_kwh": 0.0,
            "total_energy_unmet_kwh": 0.0,
        }

    horizon = len(building_load_kw)
    model = cp_model.CpModel()
    power_w = {}
    unmet = {}
    weights = {}
    for ev in evs:
        requested = round(ev.required_energy_kwh * 60_000)
        unmet[ev.id] = model.new_int_var(0, requested, f"unmet_{ev.id}")
        weights[ev.id] = max(1, round(ev.priority * 1000))
        for slot in range(horizon):
            upper = round(ev.max_power_kw * 1000) if ev.arrival_slot <= slot < ev.departure_slot else 0
            power_w[ev.id, slot] = model.new_int_var(0, upper, f"power_{ev.id}_{slot}")
        model.add(
            sum(power_w[ev.id, slot] * slot_minutes for slot in range(horizon))
            + unmet[ev.id] == requested
        )

    total_power_upper = sum(round(ev.max_power_kw * 1000) for ev in evs)
    peak_upper_w = round(max(building_load_kw) * 1000) + total_power_upper
    peak_w = model.new_int_var(0, max(1, peak_upper_w), "maximum_site_demand_w")

    for slot, building_kw in enumerate(building_load_kw):
        headroom_w = max(0, round((site_limit_kw - building_kw) * 1000))
        slot_power = sum(power_w[ev.id, slot] for ev in evs)
        model.add(slot_power <= headroom_w)
        model.add(peak_w >= round(building_kw * 1000) + slot_power)

    weighted_unmet = sum(unmet[ev.id] * weights[ev.id] for ev in evs)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 8.0
    solver.parameters.num_search_workers = 8

    model.minimize(weighted_unmet)
    stage_one_started = perf_counter()
    first_status = solver.solve(model)
    stage_one_runtime = perf_counter() - stage_one_started
    if first_status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("Minimax benchmark could not find a feasible first-stage schedule.")
    best_unmet = solver.value(weighted_unmet)

    model.add(weighted_unmet == best_unmet)
    model.minimize(peak_w)
    stage_two_started = perf_counter()
    second_status = solver.solve(model)
    stage_two_runtime = perf_counter() - stage_two_started
    if second_status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("Minimax benchmark could not finalize a schedule.")

    schedule = {
        ev.id: [solver.value(power_w[ev.id, slot]) / 1000 for slot in range(horizon)]
        for ev in evs
    }
    total_load = [
        building_load_kw[slot] + sum(schedule[ev.id][slot] for ev in evs)
        for slot in range(horizon)
    ]
    delivered = sum(sum(schedule[ev.id]) * slot_minutes / 60 for ev in evs)
    requested = sum(ev.required_energy_kwh for ev in evs)
    return {
        "stage_one_status": solver.status_name(first_status),
        "stage_two_status": solver.status_name(second_status),
        "stage_one_runtime_seconds": stage_one_runtime,
        "stage_two_runtime_seconds": stage_two_runtime,
        "total_solver_runtime_seconds": stage_one_runtime + stage_two_runtime,
        "status": (
            "OPTIMAL"
            if first_status == cp_model.OPTIMAL and second_status == cp_model.OPTIMAL
            else "FEASIBLE"
        ),
        "ev_charge_kw": schedule,
        "coordinated_total_load_kw": total_load,
        "coordinated_peak_kw": max(total_load),
        "total_energy_delivered_kwh": delivered,
        "total_energy_unmet_kwh": max(0.0, requested - delivered),
    }
