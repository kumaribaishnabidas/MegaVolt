"""EV charging optimization using Google OR-Tools CP-SAT.

Power is modelled in integer watts and energy in watt-minutes to avoid
floating-point feasibility errors inside the solver.
"""
from math import isfinite
from ortools.sat.python import cp_model


def solver_status_name(status):
    """Return a stable, API-safe name for a CP-SAT solve status."""
    return {
        cp_model.OPTIMAL: "OPTIMAL",
        cp_model.FEASIBLE: "FEASIBLE",
        cp_model.INFEASIBLE: "INFEASIBLE",
        cp_model.MODEL_INVALID: "MODEL_INVALID",
        cp_model.UNKNOWN: "UNKNOWN",
    }.get(status, "UNKNOWN")


def optimize_schedule(site_limit_kw, slot_minutes, building_load_kw, evs, fixed_schedule_kw=None, solar_generation_kw=None, tariff_per_kwh=None, solver_seed=0):
    if not isinstance(solver_seed, int) or isinstance(solver_seed, bool) or solver_seed < 0:
        raise ValueError("solver_seed must be a non-negative integer.")
    if slot_minutes not in (15, 20, 30, 60):
        raise ValueError("slot_minutes must be one of 15, 20, 30, or 60.")
    if not building_load_kw:
        raise ValueError("At least one building-load slot is required.")
    if any(not isinstance(v, (int, float)) or not isfinite(v) or v < 0 for v in building_load_kw):
        raise ValueError("Building loads must be finite, non-negative numbers.")
    if not isinstance(site_limit_kw, (int, float)) or not isfinite(site_limit_kw) or site_limit_kw <= 0:
        raise ValueError("site_limit_kw must be a finite positive number.")

    horizon = len(building_load_kw)
    solar = [0.0] * horizon if solar_generation_kw is None else list(solar_generation_kw)
    if len(solar) != horizon or any(not isinstance(v, (int, float)) or not isfinite(v) or v < 0 for v in solar):
        raise ValueError("Solar generation must contain one finite, non-negative value per building-load slot.")
    tariffs = None if tariff_per_kwh is None else list(tariff_per_kwh)
    if tariffs is not None and (len(tariffs) != horizon or any(not isinstance(v, (int, float)) or not isfinite(v) or v < 0 for v in tariffs)):
        raise ValueError("Tariffs must contain one finite, non-negative value per building-load slot.")
    grid_base_load_kw = [load - solar_kw for load, solar_kw in zip(building_load_kw, solar)]
    ids = [ev.id for ev in evs]
    if len(ids) != len(set(ids)):
        raise ValueError("EV ids must be unique.")
    for ev in evs:
        if not isinstance(ev.id, str) or not ev.id.strip():
            raise ValueError("Each EV must have a non-empty string ID.")
        if not (
            isinstance(ev.arrival_slot, int)
            and isinstance(ev.departure_slot, int)
            and 0 <= ev.arrival_slot < ev.departure_slot <= horizon
        ):
            raise ValueError(f"Invalid availability window for {ev.id}.")
        numeric_values = (ev.required_energy_kwh, ev.max_power_kw, ev.priority)
        if any(not isinstance(value, (int, float)) or not isfinite(value) for value in numeric_values):
            raise ValueError(f"Energy, charger power, and priority must be finite for {ev.id}.")
        if ev.required_energy_kwh < 0 or ev.max_power_kw <= 0 or ev.priority <= 0:
            raise ValueError(f"Invalid energy, charger power, or priority for {ev.id}.")

    if not evs:
        grid_import = [max(0.0, value) for value in grid_base_load_kw]
        peak = max(building_load_kw)
        overload_slots = sum(value > site_limit_kw + 1e-6 for value in grid_import)
        return {
            "solver": "Google OR-Tools CP-SAT",
            "solver_seed": solver_seed,
            "solver_configuration": {
                "engine": "OR-Tools CP-SAT",
                "max_time_seconds": 8.0,
                "num_search_workers": 1,
                "random_seed": solver_seed,
                "objective_stages": ["priority_weighted_energy", "fulfillment_fairness", "grid_import_peak", "tariff_cost", "load_sensitive_tiebreak"],
                "configuration_schema": "megavolt.cpsat-config.v1",
            },
                        "status": "OPTIMAL",
            "lexicographic_optimality_proven": True,
            "objective_stage_statuses": {
                "priority_weighted_energy": "OPTIMAL",
                "fulfillment_fairness": "OPTIMAL",
                "grid_import_peak": "OPTIMAL",
                "tariff_cost": "OPTIMAL" if tariffs is not None else "SKIPPED",
                "load_sensitive_tiebreak": "OPTIMAL",
            },
            "slot_minutes": slot_minutes,
            "site_limit_kw": site_limit_kw,
            "building_load_kw": building_load_kw,
            "ev_charge_kw": {},
            "total_ev_charge_kw": [0.0] * horizon,
            "coordinated_total_load_kw": list(building_load_kw),
            "uncontrolled_total_load_kw": list(building_load_kw),
            "coordinated_grid_import_kw": grid_import,
            "uncontrolled_grid_import_kw": grid_import,
            "ev_energy_delivered_kwh": {},
            "ev_energy_unmet_kwh": {},
            "ev_allocation_summary": {},
            "fairness": {
                "eligible_ev_count": 0,
                "fulfillment_by_ev": {},
                "jain_fairness_index": 1.0,
                "fulfillment_gap": 0.0,
                "mean_fulfillment_percent": 100.0,
                "interpretation": "No positive-energy EV requests were supplied.",
            },
            "coordination_analysis": {"bottleneck_slots": [], "ev_diagnostics": {}},
            "metrics": {
                "uncontrolled_peak_kw": peak,
                "coordinated_peak_kw": peak,
                "peak_reduction_kw": 0.0,
                "peak_reduction_percent": 0.0,
                "uncontrolled_overload_slots": overload_slots,
                "coordinated_overload_slots": overload_slots,
                "uncontrolled_overload_duration_hours": overload_slots * slot_minutes / 60,
                "coordinated_overload_duration_hours": overload_slots * slot_minutes / 60,
                "total_energy_requested_kwh": 0.0,
                "total_energy_delivered_kwh": 0.0,
                "total_energy_unmet_kwh": 0.0,
                "completion_rate_percent": 100.0,
                "uncontrolled_grid_import_peak_kw": max(grid_import, default=0.0),
                "coordinated_grid_import_peak_kw": max(grid_import, default=0.0),
                "estimated_ev_charging_cost": 0.0 if tariffs is not None else None,
            },
            "solar_generation_kw": solar,
            "tariff_per_kwh": tariffs,
            "data_note": "No EV requests were supplied; building-load-only scenario. Solar and tariff values are user-supplied assumptions.",
        }

    model = cp_model.CpModel()
    power_w = {}
    unmet_watt_minutes = {}
    requested_watt_minutes = {}

    for ev in evs:
        requested = round(ev.required_energy_kwh * 60_000)
        requested_watt_minutes[ev.id] = requested
        unmet_watt_minutes[ev.id] = model.new_int_var(0, requested, f"unmet_{ev.id}")
        for slot in range(horizon):
            upper = round(ev.max_power_kw * 1000) if ev.arrival_slot <= slot < ev.departure_slot else 0
            power_w[ev.id, slot] = model.new_int_var(0, upper, f"power_{ev.id}_{slot}")
        model.add(
            sum(power_w[ev.id, slot] * slot_minutes for slot in range(horizon))
            + unmet_watt_minutes[ev.id] == requested
        )

    fixed_schedule_kw = fixed_schedule_kw or {}
    unknown_fixed_ids = set(fixed_schedule_kw) - set(ids)
    if unknown_fixed_ids:
        raise ValueError("Fixed schedule contains unknown EV ids.")
    for ev_id, fixed_slots in fixed_schedule_kw.items():
        if not isinstance(fixed_slots, (list, tuple)) or len(fixed_slots) != horizon:
            raise ValueError(f"Fixed schedule for {ev_id} must contain exactly {horizon} slots.")
        for slot, value in enumerate(fixed_slots):
            if not isinstance(value, (int, float)) or not isfinite(value) or value < 0:
                raise ValueError(f"Fixed schedule for {ev_id} contains an invalid power value.")
            watts = round(value * 1000)
            if abs(value * 1000 - watts) > 1e-6:
                raise ValueError(f"Fixed schedule for {ev_id} must use whole-watt values.")
            model.add(power_w[ev_id, slot] == watts)

    for slot, building_kw in enumerate(building_load_kw):
        headroom_w = max(0, round((site_limit_kw - grid_base_load_kw[slot]) * 1000))
        model.add(sum(power_w[ev.id, slot] for ev in evs) <= headroom_w)

    # Stage 1: minimize weighted unmet energy so higher-priority requests
    # receive stronger protection when the site's capacity is insufficient.
    priority_weights = {ev.id: max(1, round(ev.priority * 1000)) for ev in evs}
    weighted_unmet = sum(
        unmet_watt_minutes[ev.id] * priority_weights[ev.id] for ev in evs
    )
    model.minimize(weighted_unmet)
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 8.0
    # A single worker plus an explicit seed makes tie-breaking repeatable for
    # identical inputs and OR-Tools versions; this is not a cross-version guarantee.
    solver.parameters.num_search_workers = 1
    solver.parameters.random_seed = solver_seed
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("OR-Tools could not find a feasible charging schedule.")
    stage_one_status = status
    best_weighted_unmet = solver.value(weighted_unmet)

    # Stage 2: preserve the priority-weighted energy allocation and minimize
    # the largest gap between positive-request EV fulfilment ratios. Ratios
    # are represented in basis points (0..10000); zero-energy requests are
    # excluded. Integer division rounds down consistently for every EV.
    model.add(weighted_unmet == best_weighted_unmet)
    eligible_fulfillment = []
    for ev in evs:
        requested = requested_watt_minutes[ev.id]
        if requested <= 0:
            continue
        fulfillment_bp = model.new_int_var(0, 10_000, f"fulfillment_bp_{ev.id}")
        model.add_division_equality(
            fulfillment_bp,
            (requested - unmet_watt_minutes[ev.id]) * 10_000,
            requested,
        )
        eligible_fulfillment.append(fulfillment_bp)
    fairness_status = cp_model.OPTIMAL
    if eligible_fulfillment:
        highest_fulfillment = model.new_int_var(0, 10_000, "highest_fulfillment_bp")
        lowest_fulfillment = model.new_int_var(0, 10_000, "lowest_fulfillment_bp")
        fulfillment_gap = model.new_int_var(0, 10_000, "fulfillment_gap_bp")
        model.add_max_equality(highest_fulfillment, eligible_fulfillment)
        model.add_min_equality(lowest_fulfillment, eligible_fulfillment)
        model.add(fulfillment_gap == highest_fulfillment - lowest_fulfillment)
        model.minimize(fulfillment_gap)
        status = solver.solve(model)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            raise RuntimeError("OR-Tools could not minimize EV fulfilment disparity.")
        fairness_status = status
        best_fulfillment_gap = solver.value(fulfillment_gap)
        model.add(fulfillment_gap == best_fulfillment_gap)

    # Stage 3: preserve energy allocation and best fairness gap, then minimize
    # maximum grid import after the supplied solar-generation assumption.
    peak_upper_w = max(
        0,
        max(
            round(grid_base_load_kw[slot] * 1000)
            + sum(round(ev.max_power_kw * 1000) for ev in evs)
            for slot in range(horizon)
        ),
    )
    grid_import_peak_w = model.new_int_var(0, peak_upper_w, "grid_import_peak_w")
    grid_import_w = {}
    for slot in range(horizon):
        net_import_w = round(grid_base_load_kw[slot] * 1000) + sum(
            power_w[ev.id, slot] for ev in evs
        )
        grid_import_w[slot] = model.new_int_var(0, peak_upper_w, f"grid_import_{slot}")
        model.add_max_equality(grid_import_w[slot], [net_import_w, 0])
        model.add(net_import_w <= grid_import_peak_w)
    model.minimize(grid_import_peak_w)
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("OR-Tools could not minimize peak grid import.")
    stage_two_status = status
    best_grid_import_peak_w = solver.value(grid_import_peak_w)
    model.add(grid_import_peak_w == best_grid_import_peak_w)

    # Stage 4: when tariffs are supplied, minimize tariff-weighted grid import
    # while preserving energy allocation, fairness and peak-import results.
    tariff_status = cp_model.OPTIMAL
    if tariffs is not None:
        tariff_cost = sum(
            grid_import_w[slot] * round(tariffs[slot] * 1000)
            for slot in range(horizon)
        )
        model.minimize(tariff_cost)
        status = solver.solve(model)
        if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            raise RuntimeError("OR-Tools could not minimize tariff-weighted charging cost.")
        tariff_status = status
        best_tariff_cost = solver.value(tariff_cost)
        model.add(tariff_cost == best_tariff_cost)

    # Stage 5: deterministic tie-break; prefer lower net base-load and earlier slots.
    slot_cost = sum(
        power_w[ev.id, slot] * (100 + max(0, round(grid_base_load_kw[slot] * 10)) + slot)
        for ev in evs for slot in range(horizon)
    )
    model.minimize(slot_cost)
    status = solver.solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        raise RuntimeError("OR-Tools could not finalize the charging schedule.")

    schedule_kw = {
        ev.id: [solver.value(power_w[ev.id, slot]) / 1000 for slot in range(horizon)]
        for ev in evs
    }
    delivered_kwh = {
        ev.id: sum(schedule_kw[ev.id]) * slot_minutes / 60 for ev in evs
    }
    unmet_kwh = {
        ev.id: max(0.0, ev.required_energy_kwh - delivered_kwh[ev.id])
        for ev in evs
    }
    requested_total = sum(ev.required_energy_kwh for ev in evs)
    delivered_total = sum(delivered_kwh.values())
    ev_allocation_summary = {}
    for ev in evs:
        active_slots = [
            slot for slot, power in enumerate(schedule_kw[ev.id])
            if power > 1e-9
        ]
        requested_energy = ev.required_energy_kwh
        delivered_energy = delivered_kwh[ev.id]
        ev_allocation_summary[ev.id] = {
            "arrival_slot": ev.arrival_slot,
            "departure_slot": ev.departure_slot,
            "available_slots": ev.departure_slot - ev.arrival_slot,
            "scheduled_slots": len(active_slots),
            "first_charge_slot": active_slots[0] if active_slots else None,
            "last_charge_slot": active_slots[-1] if active_slots else None,
            "requested_energy_kwh": requested_energy,
            "delivered_energy_kwh": delivered_energy,
            "unmet_energy_kwh": unmet_kwh[ev.id],
            "energy_fulfillment_percent": (
                delivered_energy / requested_energy * 100
                if requested_energy > 0 else 100.0
            ),
            "priority": ev.priority,
        }

    coordinated_ev_kw = [
        sum(schedule_kw[ev.id][slot] for ev in evs) for slot in range(horizon)
    ]
    fulfillment_ratios = {
        ev.id: min(1.0, delivered_kwh[ev.id] / ev.required_energy_kwh)
        for ev in evs if ev.required_energy_kwh > 0
    }
    ratio_values = list(fulfillment_ratios.values())
    ratio_total = sum(ratio_values)
    ratio_squares = sum(value * value for value in ratio_values)
    fairness = {
        "eligible_ev_count": len(ratio_values),
        "fulfillment_by_ev": fulfillment_ratios,
        "jain_fairness_index": (
            ratio_total * ratio_total / (len(ratio_values) * ratio_squares)
            if ratio_values and ratio_squares else 1.0
        ),
        "fulfillment_gap": max(ratio_values) - min(ratio_values) if ratio_values else 0.0,
        "mean_fulfillment_percent": (
            100.0 * ratio_total / len(ratio_values) if ratio_values else 100.0
        ),
        "interpretation": (
            "Fairness is optimized after preserving the priority-weighted energy outcome; "
            "zero-request EVs are excluded and site limits and availability remain binding."
        ),
    }

    # Explanatory diagnostics only; no optimizer variables or objectives change.
    bottleneck_slots = []
    for slot, building_kw in enumerate(building_load_kw):
        active = [ev for ev in evs if ev.arrival_slot <= slot < ev.departure_slot]
        headroom = max(0.0, site_limit_kw - grid_base_load_kw[slot])
        rated = sum(ev.max_power_kw for ev in active)
        if rated > headroom + 1e-9:
            bottleneck_slots.append({
                "slot": slot, "building_load_kw": building_kw,
                "available_headroom_kw": headroom,
                "concurrent_rated_power_kw": rated,
                "rated_power_excess_kw": rated - headroom,
                "ev_ids": [ev.id for ev in active],
                "scheduled_ev_power_kw": coordinated_ev_kw[slot],
            })

    ev_diagnostics = {}
    for ev in evs:
        charger_window_max = ev.max_power_kw * (ev.departure_slot - ev.arrival_slot) * slot_minutes / 60
        individual_headroom_max = sum(
            min(ev.max_power_kw, max(0.0, site_limit_kw - grid_base_load_kw[slot])) * slot_minutes / 60
            for slot in range(ev.arrival_slot, ev.departure_slot)
        )
        unmet = unmet_kwh[ev.id]
        if unmet <= 1e-6:
            code = "fully_scheduled"
            explanation = "The requested energy was scheduled within the EV availability window and site headroom."
        elif charger_window_max + 1e-9 < ev.required_energy_kwh:
            code = "charger_power_or_window_insufficient"
            explanation = "The charger rating and available time window cannot deliver the full request, even before sharing site capacity."
        elif individual_headroom_max + 1e-9 < ev.required_energy_kwh:
            code = "site_headroom_insufficient"
            explanation = "Available site headroom across this EV's window is insufficient for its full request, even when considered individually."
        else:
            code = "shared_capacity_or_priority_tradeoff"
            explanation = "The request could fit individually, but the priority-weighted allocation leaves energy unmet while coordinating overlapping requests."
        overlaps = [
            other.id for other in evs if other.id != ev.id
            and max(ev.arrival_slot, other.arrival_slot) < min(ev.departure_slot, other.departure_slot)
        ]
        ev_diagnostics[ev.id] = {
            "reason_code": code, "explanation": explanation,
            "charger_window_max_energy_kwh": charger_window_max,
            "individual_site_headroom_max_energy_kwh": individual_headroom_max,
            "overlapping_ev_ids": overlaps, "unmet_energy_kwh": unmet,
        }
    coordination_analysis = {
        "bottleneck_slots": bottleneck_slots,
        "ev_diagnostics": ev_diagnostics,
        "bottleneck_slot_count": len(bottleneck_slots),
        "interpretation_note": "Bottlenecks compare simultaneous charger nameplate power with calculated site headroom. They indicate potential contention, not proof of causation. Per-EV reason codes are diagnostic heuristics, not formal infeasibility certificates.",
    }

    coordinated_load_kw = [
        building_load_kw[slot] + coordinated_ev_kw[slot] for slot in range(horizon)
    ]
    coordinated_grid_import_kw = [
        max(0.0, coordinated_load_kw[slot] - solar[slot]) for slot in range(horizon)
    ]

    # Unmanaged baseline: each EV starts at rated power on arrival.
    unmanaged_ev = {ev.id: [0.0] * horizon for ev in evs}
    for ev in evs:
        remaining = ev.required_energy_kwh
        for slot in range(ev.arrival_slot, ev.departure_slot):
            charge = min(ev.max_power_kw, remaining * 60 / slot_minutes)
            unmanaged_ev[ev.id][slot] = max(0.0, charge)
            remaining -= charge * slot_minutes / 60
            if remaining <= 1e-9:
                break
    unmanaged_load_kw = [
        building_load_kw[slot] + sum(unmanaged_ev[ev.id][slot] for ev in evs)
        for slot in range(horizon)
    ]
    unmanaged_grid_import_kw = [
        max(0.0, unmanaged_load_kw[slot] - solar[slot]) for slot in range(horizon)
    ]

    unmanaged_peak = max(unmanaged_load_kw)
    coordinated_peak = max(coordinated_load_kw)
    unmanaged_overloads = sum(v > site_limit_kw + 1e-6 for v in unmanaged_grid_import_kw)
    coordinated_overloads = sum(v > site_limit_kw + 1e-6 for v in coordinated_grid_import_kw)
    estimated_ev_charging_cost = (
        sum(
            max(0.0, coordinated_grid_import_kw[slot] - max(0.0, grid_base_load_kw[slot]))
            * slot_minutes / 60 * tariffs[slot]
            for slot in range(horizon)
        ) if tariffs is not None else None
    )

    return {
        "solver": "Google OR-Tools CP-SAT",
        "solver_seed": solver_seed,
            "solver_configuration": {
                "engine": "OR-Tools CP-SAT",
                "max_time_seconds": 8.0,
                "num_search_workers": 1,
                "random_seed": solver_seed,
                "objective_stages": ["priority_weighted_energy", "fulfillment_fairness", "grid_import_peak", "tariff_cost", "load_sensitive_tiebreak"],
                "configuration_schema": "megavolt.cpsat-config.v1",
            },
                    # The full lexicographic objective is proven optimal only when both
        # optimization stages prove optimality independently.
        "status": (
            "OPTIMAL"
            if stage_one_status == cp_model.OPTIMAL and fairness_status == cp_model.OPTIMAL
            and stage_two_status == cp_model.OPTIMAL and tariff_status == cp_model.OPTIMAL
            and status == cp_model.OPTIMAL
            else "FEASIBLE"
        ),
        "lexicographic_optimality_proven": (
            stage_one_status == cp_model.OPTIMAL
            and fairness_status == cp_model.OPTIMAL
            and stage_two_status == cp_model.OPTIMAL
            and tariff_status == cp_model.OPTIMAL
            and status == cp_model.OPTIMAL
        ),
        "objective_stage_statuses": {
            "priority_weighted_energy": solver_status_name(stage_one_status),
            "fulfillment_fairness": solver_status_name(fairness_status),
            "grid_import_peak": solver_status_name(stage_two_status),
            "tariff_cost": solver_status_name(tariff_status) if tariffs is not None else "SKIPPED",
            "load_sensitive_tiebreak": solver_status_name(status),
        },
        "slot_minutes": slot_minutes,
        "site_limit_kw": site_limit_kw,
        "building_load_kw": building_load_kw,
        "ev_charge_kw": schedule_kw,
        "total_ev_charge_kw": coordinated_ev_kw,
        "coordinated_total_load_kw": coordinated_load_kw,
        "uncontrolled_total_load_kw": unmanaged_load_kw,
        "coordinated_grid_import_kw": coordinated_grid_import_kw,
        "uncontrolled_grid_import_kw": unmanaged_grid_import_kw,
        "solar_generation_kw": solar,
        "tariff_per_kwh": tariffs,
        "ev_energy_delivered_kwh": delivered_kwh,
        "ev_energy_unmet_kwh": unmet_kwh,
        "ev_allocation_summary": ev_allocation_summary,
        "fairness": fairness,
        "coordination_analysis": coordination_analysis,
        "metrics": {
            "uncontrolled_peak_kw": unmanaged_peak,
            "coordinated_peak_kw": coordinated_peak,
            "peak_reduction_kw": unmanaged_peak - coordinated_peak,
            "peak_reduction_percent": (unmanaged_peak - coordinated_peak) / unmanaged_peak * 100 if unmanaged_peak else 0,
            "uncontrolled_overload_slots": unmanaged_overloads,
            "coordinated_overload_slots": coordinated_overloads,
            "uncontrolled_overload_duration_hours": unmanaged_overloads * slot_minutes / 60,
            "coordinated_overload_duration_hours": coordinated_overloads * slot_minutes / 60,
            "total_energy_requested_kwh": requested_total,
            "total_energy_delivered_kwh": delivered_total,
            "total_energy_unmet_kwh": max(0.0, requested_total - delivered_total),
            "completion_rate_percent": delivered_total / requested_total * 100 if requested_total else 100,
            "uncontrolled_grid_import_peak_kw": max(unmanaged_grid_import_kw, default=0.0),
            "coordinated_grid_import_peak_kw": max(coordinated_grid_import_kw, default=0.0),
            "estimated_ev_charging_cost": estimated_ev_charging_cost,
        },
        "data_note": "Illustrative simulation output; not measured site telemetry. Solar generation and tariffs are user-supplied scenario assumptions, not live utility data.",
    }
