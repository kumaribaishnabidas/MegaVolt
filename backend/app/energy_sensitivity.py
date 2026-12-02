"""Bounded solar, tariff and carbon sensitivity for software scenarios."""
from __future__ import annotations

from itertools import product
from math import isfinite

from app.energy_intelligence import (
    estimate_energy_cost_and_emissions,
    simulate_site_energy_balance,
)


def _factors(values, label: str, maximum: int = 4) -> list[float]:
    if not isinstance(values, (list, tuple)) or not 1 <= len(values) <= maximum:
        raise ValueError(f"{label} must contain 1 to {maximum} values.")
    factors = list(values)
    if any(
        isinstance(value, bool)
        or not isinstance(value, (int, float))
        or not isfinite(value)
        or value < 0
        for value in factors
    ):
        raise ValueError(f"{label} values must be finite and non-negative.")
    if len(set(factors)) != len(factors):
        raise ValueError(f"{label} values must be unique.")
    return [float(value) for value in factors]


def evaluate_energy_sensitivity(
    building_load_kw,
    ev_charge_kw,
    solar_generation_kw,
    slot_minutes: int,
    tariff_per_kwh,
    carbon_intensity_kg_per_kwh,
    solar_factors=(0.0, 0.5, 1.0, 1.5),
    tariff_factors=(0.8, 1.0, 1.2),
    carbon_factors=(0.8, 1.0, 1.2),
    battery_capacity_kwh: float = 0.0,
    initial_battery_soc_kwh: float = 0.0,
    battery_charge_limit_kw: float = 0.0,
    battery_discharge_limit_kw: float = 0.0,
    round_trip_efficiency: float = 0.90,
) -> dict:
    """Evaluate at most 64 combinations without changing optimizer schedules."""
    solar_levels = _factors(solar_factors, "solar_factors")
    tariff_levels = _factors(tariff_factors, "tariff_factors")
    carbon_levels = _factors(carbon_factors, "carbon_factors")
    combination_count = len(solar_levels) * len(tariff_levels) * len(carbon_levels)
    if combination_count > 64:
        raise ValueError("Sensitivity matrix cannot exceed 64 combinations.")

    solar = list(solar_generation_kw)
    tariff = list(tariff_per_kwh)
    carbon = list(carbon_intensity_kg_per_kwh)
    if not solar or len(solar) != len(tariff) or len(solar) != len(carbon):
        raise ValueError("Solar, tariff and carbon series must have matching non-zero slot counts.")

    rows = []
    for solar_factor, tariff_factor, carbon_factor in product(
        solar_levels, tariff_levels, carbon_levels
    ):
        scenario_solar = [value * solar_factor for value in solar]
        scenario_tariff = [value * tariff_factor for value in tariff]
        scenario_carbon = [value * carbon_factor for value in carbon]
        balance = simulate_site_energy_balance(
            building_load_kw=building_load_kw,
            ev_charge_kw=ev_charge_kw,
            solar_generation_kw=scenario_solar,
            slot_minutes=slot_minutes,
            battery_capacity_kwh=battery_capacity_kwh,
            initial_battery_soc_kwh=initial_battery_soc_kwh,
            battery_charge_limit_kw=battery_charge_limit_kw,
            battery_discharge_limit_kw=battery_discharge_limit_kw,
            round_trip_efficiency=round_trip_efficiency,
        )
        economics = estimate_energy_cost_and_emissions(
            charging_power_kw=balance["grid_import_kw"],
            slot_minutes=slot_minutes,
            tariff_per_kwh=scenario_tariff,
            carbon_intensity_kg_per_kwh=scenario_carbon,
        )
        rows.append({
            "solar_factor": solar_factor,
            "tariff_factor": tariff_factor,
            "carbon_factor": carbon_factor,
            "total_solar_energy_kwh": sum(scenario_solar) * slot_minutes / 60,
            "total_grid_energy_kwh": balance["total_grid_energy_kwh"],
            "peak_grid_import_kw": balance["peak_grid_import_kw"],
            "estimated_grid_cost": economics["estimated_cost"],
            "estimated_grid_emissions_kg_co2e": economics["estimated_emissions_kg_co2e"],
            "final_battery_soc_kwh": balance["final_battery_soc_kwh"],
        })

    return {
        "combination_count": len(rows),
        "combinations": rows,
        "baseline_definition": "Each row is evaluated from the same initial battery state and supplied load profile; solar, tariff and carbon multipliers are applied independently.",
        "assumption_note": "All inputs are user-supplied scenario assumptions. Cost and emissions are calculated for estimated grid import, not EV charging energy alone. Results are descriptive software estimates, not utility bills, measured emissions or physical control instructions.",
        "optimizer_schedule_modified": False,
    }
