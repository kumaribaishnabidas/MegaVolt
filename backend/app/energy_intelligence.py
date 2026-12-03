"""Deterministic decision-support calculations for software-only energy scenarios.

All outputs are estimates over supplied scenario arrays. This module does not
control chargers, batteries, relays, or other physical equipment.
"""
from __future__ import annotations

from math import isfinite, sqrt
from typing import Sequence


def _finite_non_negative(values: Sequence[float], label: str) -> list[float]:
    result = list(values)
    if not result:
        raise ValueError(f"{label} must contain at least one slot.")
    if any(isinstance(value, bool) or not isinstance(value, (int, float)) or not isfinite(value) or value < 0 for value in result):
        raise ValueError(f"{label} must contain finite, non-negative values.")
    return [float(value) for value in result]


def _same_length(**series: list[float]) -> None:
    lengths = {len(values) for values in series.values()}
    if len(lengths) != 1:
        raise ValueError("All time-series inputs must contain the same number of slots.")


def evaluate_charging_fairness(
    requested_energy_kwh: dict[str, float],
    delivered_energy_kwh: dict[str, float],
) -> dict:
    """Measure equal treatment using each eligible EV's energy-fulfilment ratio."""
    if not isinstance(requested_energy_kwh, dict) or not isinstance(delivered_energy_kwh, dict):
        raise ValueError("Requested and delivered energy must be objects keyed by EV ID.")
    if set(requested_energy_kwh) != set(delivered_energy_kwh):
        raise ValueError("Requested and delivered energy must contain the same EV IDs.")
    fulfillment = {}
    for ev_id, requested in requested_energy_kwh.items():
        delivered = delivered_energy_kwh[ev_id]
        if not isinstance(ev_id, str) or not ev_id.strip() or any(
            isinstance(value, bool) or not isinstance(value, (int, float)) or not isfinite(value) or value < 0
            for value in (requested, delivered)
        ):
            raise ValueError("EV IDs and energy values must be valid and non-negative.")
        if delivered > requested + 1e-8:
            raise ValueError(f"Delivered energy cannot exceed requested energy for {ev_id}.")
        if requested > 0:
            fulfillment[ev_id] = min(1.0, delivered / requested)

    ratios = list(fulfillment.values())
    if not ratios:
        return {
            "eligible_ev_count": 0,
            "fulfillment_by_ev": {},
            "jain_fairness_index": 1.0,
            "fulfillment_gap": 0.0,
            "mean_fulfillment_percent": 100.0,
            "interpretation": "No positive-energy EV requests were supplied.",
        }
    total = sum(ratios)
    squares = sum(value * value for value in ratios)
    jain = (total * total) / (len(ratios) * squares) if squares else 1.0
    return {
        "eligible_ev_count": len(ratios),
        "fulfillment_by_ev": fulfillment,
        "jain_fairness_index": jain,
        "fulfillment_gap": max(ratios) - min(ratios),
        "mean_fulfillment_percent": 100.0 * total / len(ratios),
        "interpretation": "Fairness describes energy-fulfilment equality; it does not override site limits or EV availability.",
    }


def estimate_energy_cost_and_emissions(
    charging_power_kw: Sequence[float],
    slot_minutes: int,
    tariff_per_kwh: Sequence[float],
    carbon_intensity_kg_per_kwh: Sequence[float],
) -> dict:
    """Estimate charging cost and emissions from configurable per-slot assumptions."""
    if not isinstance(slot_minutes, int) or slot_minutes not in (15, 20, 30, 60):
        raise ValueError("slot_minutes must be 15, 20, 30, or 60.")
    power = _finite_non_negative(charging_power_kw, "Charging power")
    tariff = _finite_non_negative(tariff_per_kwh, "Tariff")
    carbon = _finite_non_negative(carbon_intensity_kg_per_kwh, "Carbon intensity")
    _same_length(power=power, tariff=tariff, carbon=carbon)
    energy = [kw * slot_minutes / 60 for kw in power]
    cost = sum(kwh * rate for kwh, rate in zip(energy, tariff))
    emissions = sum(kwh * intensity for kwh, intensity in zip(energy, carbon))
    return {
        "slot_energy_kwh": energy,
        "total_energy_kwh": sum(energy),
        "estimated_cost": cost,
        "currency": "configured_tariff_currency",
        "estimated_emissions_kg_co2e": emissions,
        "assumption": "Tariff and carbon-intensity arrays are user-supplied scenario assumptions, not live utility or grid-factor data.",
    }


def simulate_site_energy_balance(
    building_load_kw: Sequence[float],
    ev_charge_kw: Sequence[float],
    solar_generation_kw: Sequence[float],
    slot_minutes: int,
    battery_capacity_kwh: float = 0.0,
    initial_battery_soc_kwh: float = 0.0,
    battery_charge_limit_kw: float = 0.0,
    battery_discharge_limit_kw: float = 0.0,
    round_trip_efficiency: float = 0.90,
) -> dict:
    """Simulate solar-first dispatch and a simple battery energy balance."""
    if not isinstance(slot_minutes, int) or slot_minutes not in (15, 20, 30, 60):
        raise ValueError("slot_minutes must be 15, 20, 30, or 60.")
    building = _finite_non_negative(building_load_kw, "Building load")
    ev = _finite_non_negative(ev_charge_kw, "EV charging power")
    solar = _finite_non_negative(solar_generation_kw, "Solar generation")
    _same_length(building=building, ev=ev, solar=solar)
    numeric = (battery_capacity_kwh, initial_battery_soc_kwh, battery_charge_limit_kw,
               battery_discharge_limit_kw, round_trip_efficiency)
    if any(isinstance(v, bool) or not isinstance(v, (int, float)) or not isfinite(v) for v in numeric):
        raise ValueError("Battery parameters must be finite numbers.")
    if min(battery_capacity_kwh, initial_battery_soc_kwh,
           battery_charge_limit_kw, battery_discharge_limit_kw) < 0:
        raise ValueError("Battery capacity, state of charge and power limits cannot be negative.")
    if initial_battery_soc_kwh > battery_capacity_kwh:
        raise ValueError("Initial battery state of charge cannot exceed capacity.")
    if not 0 < round_trip_efficiency <= 1:
        raise ValueError("round_trip_efficiency must be greater than zero and at most one.")

    one_way_efficiency = sqrt(round_trip_efficiency)
    soc = float(initial_battery_soc_kwh)
    rows = []
    for index, (building_kw, ev_kw, solar_kw) in enumerate(zip(building, ev, solar)):
        hours = slot_minutes / 60
        demand_kw = building_kw + ev_kw
        solar_to_load_kw = min(demand_kw, solar_kw)
        surplus_kw = max(0.0, solar_kw - demand_kw)
        deficit_kw = max(0.0, demand_kw - solar_to_load_kw)
        charge_kw = min(
            surplus_kw,
            battery_charge_limit_kw,
            max(0.0, battery_capacity_kwh - soc) / (hours * one_way_efficiency) if hours else 0.0,
        )
        soc += charge_kw * hours * one_way_efficiency
        discharge_kw = min(
            deficit_kw,
            battery_discharge_limit_kw,
            soc * one_way_efficiency / hours if hours else 0.0,
        )
        soc -= (discharge_kw * hours / one_way_efficiency) if hours else 0.0
        grid_import_kw = max(0.0, deficit_kw - discharge_kw)
        rows.append({
            "slot": index,
            "building_load_kw": building_kw,
            "ev_charge_kw": ev_kw,
            "solar_generation_kw": solar_kw,
            "solar_to_load_kw": solar_to_load_kw,
            "battery_charge_kw": charge_kw,
            "battery_discharge_kw": discharge_kw,
            "grid_import_kw": grid_import_kw,
            "battery_soc_kwh": max(0.0, min(battery_capacity_kwh, soc)),
        })
    grid = [row["grid_import_kw"] for row in rows]
    return {
        "slots": rows,
        "grid_import_kw": grid,
        "total_grid_energy_kwh": sum(grid) * slot_minutes / 60,
        "peak_grid_import_kw": max(grid, default=0.0),
        "final_battery_soc_kwh": max(0.0, min(battery_capacity_kwh, soc)),
        "round_trip_efficiency_assumption": round_trip_efficiency,
        "data_note": "Solar and battery values are software scenario inputs; no physical equipment is monitored or controlled.",
    }


def build_site_digital_twin_snapshot(
    site_limit_kw: float,
    building_load_kw: Sequence[float],
    ev_charge_kw: Sequence[float],
    solar_generation_kw: Sequence[float],
) -> dict:
    """Build a compact, read-only per-slot site representation for a digital twin."""
    if isinstance(site_limit_kw, bool) or not isinstance(site_limit_kw, (int, float)) or not isfinite(site_limit_kw) or site_limit_kw <= 0:
        raise ValueError("site_limit_kw must be a finite positive number.")
    building = _finite_non_negative(building_load_kw, "Building load")
    ev = _finite_non_negative(ev_charge_kw, "EV charging power")
    solar = _finite_non_negative(solar_generation_kw, "Solar generation")
    _same_length(building=building, ev=ev, solar=solar)
    slots = []
    for index, (building_kw, ev_kw, solar_kw) in enumerate(zip(building, ev, solar)):
        gross = building_kw + ev_kw
        net = max(0.0, gross - solar_kw)
        slots.append({
            "slot": index,
            "building_load_kw": building_kw,
            "ev_charge_kw": ev_kw,
            "solar_generation_kw": solar_kw,
            "gross_demand_kw": gross,
            "net_before_battery_kw": net,
            "configured_limit_kw": float(site_limit_kw),
            "estimated_limit_exceeded": net > site_limit_kw + 1e-8,
        })
    return {
        "slot_count": len(slots),
        "site_limit_kw": float(site_limit_kw),
        "estimated_peak_net_kw": max(row["net_before_battery_kw"] for row in slots),
        "estimated_over_limit_slots": sum(row["estimated_limit_exceeded"] for row in slots),
        "slots": slots,
        "scope": "Read-only digital representation of supplied scenario arrays; not a live or validated electrical digital twin.",
    }


def compare_research_schedules(
    baseline_load_kw: Sequence[float],
    candidate_load_kw: Sequence[float],
    runtime_seconds: float,
) -> dict:
    """Return reproducible descriptive metrics for a paired schedule comparison."""
    baseline = _finite_non_negative(baseline_load_kw, "Baseline load")
    candidate = _finite_non_negative(candidate_load_kw, "Candidate load")
    _same_length(baseline=baseline, candidate=candidate)
    if isinstance(runtime_seconds, bool) or not isinstance(runtime_seconds, (int, float)) or not isfinite(runtime_seconds) or runtime_seconds < 0:
        raise ValueError("runtime_seconds must be finite and non-negative.")
    baseline_peak = max(baseline)
    candidate_peak = max(candidate)
    reduction = baseline_peak - candidate_peak
    return {
        "baseline_peak_kw": baseline_peak,
        "candidate_peak_kw": candidate_peak,
        "peak_reduction_kw": reduction,
        "peak_reduction_percent": 100.0 * reduction / baseline_peak if baseline_peak else 0.0,
        "baseline_mean_kw": sum(baseline) / len(baseline),
        "candidate_mean_kw": sum(candidate) / len(candidate),
        "runtime_seconds": float(runtime_seconds),
        "slot_count": len(baseline),
        "comparison_note": "Descriptive paired-input comparison only; validate equal energy delivery and constraints before claiming algorithm superiority.",
    }


def analyze_saved_simulation(
    result_json: dict,
    site_limit_kw: float,
    slot_minutes: int,
    solar_generation_kw: Sequence[float] | None = None,
    tariff_per_kwh: Sequence[float] | None = None,
    carbon_intensity_kg_per_kwh: Sequence[float] | None = None,
    battery_capacity_kwh: float = 0.0,
    initial_battery_soc_kwh: float = 0.0,
    battery_charge_limit_kw: float = 0.0,
    battery_discharge_limit_kw: float = 0.0,
    round_trip_efficiency: float = 0.90,
) -> dict:
    """Derive read-only energy insights from an existing saved optimizer result."""
    if not isinstance(result_json, dict):
        raise ValueError("Saved simulation result must be an object.")
    building = _finite_non_negative(result_json.get("building_load_kw") or [], "Saved building load")
    ev_power = result_json.get("total_ev_charge_kw")
    if ev_power is None:
        per_ev = result_json.get("ev_charge_kw") or {}
        if not isinstance(per_ev, dict):
            raise ValueError("Saved EV charging schedule is missing or invalid.")
        ev_series = [_finite_non_negative(values, f"Saved EV schedule {ev_id}")
                     for ev_id, values in per_ev.items()]
        if ev_series:
            _same_length(**{f"ev_{index}": values for index, values in enumerate(ev_series)})
            if len(ev_series[0]) != len(building):
                raise ValueError("Saved per-EV and building profiles must have the same number of slots.")
        ev_power = [
            sum(values[index] for values in ev_series)
            for index in range(len(building))
        ]
    ev_power = _finite_non_negative(ev_power, "Saved total EV charging power")
    if len(building) != len(ev_power):
        raise ValueError("Saved building and EV charging profiles must have the same number of slots.")

    delivered = result_json.get("ev_energy_delivered_kwh") or {}
    unmet = result_json.get("ev_energy_unmet_kwh") or {}
    if not isinstance(delivered, dict) or not isinstance(unmet, dict) or set(delivered) != set(unmet):
        raise ValueError("Saved delivered and unmet energy maps must contain the same EV IDs.")
    requested = {}
    for ev_id in delivered:
        values = (delivered[ev_id], unmet[ev_id])
        if any(isinstance(value, bool) or not isinstance(value, (int, float)) or not isfinite(value) or value < 0 for value in values):
            raise ValueError(f"Saved energy values for {ev_id} must be finite and non-negative.")
        requested[ev_id] = sum(values)

    solar = list(solar_generation_kw) if solar_generation_kw is not None else [0.0] * len(building)
    balance = simulate_site_energy_balance(
        building, ev_power, solar, slot_minutes,
        battery_capacity_kwh, initial_battery_soc_kwh,
        battery_charge_limit_kw, battery_discharge_limit_kw,
        round_trip_efficiency,
    )
    twin = build_site_digital_twin_snapshot(site_limit_kw, building, ev_power, solar)
    economics = None
    if (tariff_per_kwh is None) != (carbon_intensity_kg_per_kwh is None):
        raise ValueError("Tariff and carbon-intensity assumptions must be supplied together.")
    if tariff_per_kwh is not None and carbon_intensity_kg_per_kwh is not None:
        economics = estimate_energy_cost_and_emissions(
            ev_power, slot_minutes, tariff_per_kwh, carbon_intensity_kg_per_kwh
        )
    research = None
    baseline_values = result_json.get("uncontrolled_total_load_kw")
    candidate_values = result_json.get("coordinated_total_load_kw")
    if baseline_values is not None and candidate_values is not None:
        baseline = _finite_non_negative(baseline_values, "Saved unmanaged load")
        candidate = _finite_non_negative(candidate_values, "Saved coordinated load")
        _same_length(baseline=baseline, candidate=candidate)
        baseline_peak = max(baseline)
        candidate_peak = max(candidate)
        peak_reduction = baseline_peak - candidate_peak
        research = {
            "baseline_peak_kw": baseline_peak,
            "candidate_peak_kw": candidate_peak,
            "peak_reduction_kw": peak_reduction,
            "peak_reduction_percent": 100.0 * peak_reduction / baseline_peak if baseline_peak else 0.0,
            "baseline_mean_kw": sum(baseline) / len(baseline),
            "candidate_mean_kw": sum(candidate) / len(candidate),
            "slot_count": len(baseline),
            "runtime_seconds": None,
            "comparison_note": "Derived from the saved unmanaged and coordinated load profiles. Solver runtime was not persisted in this run and is intentionally not inferred.",
        }
    return {
        "fairness": evaluate_charging_fairness(requested, delivered),
        "energy_balance": balance,
        "digital_twin": twin,
        "economics": economics,
        "economics_available": economics is not None,
        "research_comparison": research,
        "assumption_note": (
            "Insights are calculated from the saved optimizer snapshot. Solar, battery, tariff and carbon inputs "
            "are optional scenario assumptions; omitted solar is treated as zero and omitted economics are not estimated."
        ),
    }