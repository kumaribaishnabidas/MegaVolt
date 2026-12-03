"""Simplified three-phase feeder and transformer screening for scenario studies.

This is an advisory engineering estimate, not a power-flow, protection-coordination,
or certified transformer thermal model. Inputs must come from a verified site design
or be clearly labelled assumptions.
"""
from __future__ import annotations

from math import exp, isfinite, sqrt
from typing import Sequence


def _series(values: Sequence[float], label: str) -> list[float]:
    if not isinstance(values, (list, tuple)) or not values:
        raise ValueError(f"{label} must contain at least one slot.")
    result = list(values)
    if any(not isinstance(v, (int, float)) or isinstance(v, bool) or not isfinite(v) or v < 0 for v in result):
        raise ValueError(f"{label} must contain finite, non-negative values.")
    return [float(v) for v in result]


def assess_electrical_scenario(
    phase_a_kw: Sequence[float],
    phase_b_kw: Sequence[float],
    phase_c_kw: Sequence[float],
    slot_minutes: int,
    nominal_voltage_ll_v: float,
    power_factor: float,
    feeder_length_km: float,
    resistance_ohm_per_km: float,
    reactance_ohm_per_km: float,
    transformer_rating_kva: float,
    ambient_temperature_c: float,
    top_oil_rise_at_rated_c: float,
    winding_hotspot_gradient_at_rated_c: float,
    oil_time_constant_minutes: float = 180.0,
    winding_time_constant_minutes: float = 7.0,
) -> dict:
    """Estimate phase imbalance, feeder voltage drop and a first-order thermal screen."""
    if not isinstance(slot_minutes, int) or isinstance(slot_minutes, bool) or slot_minutes not in (15, 20, 30, 60):
        raise ValueError("slot_minutes must be 15, 20, 30, or 60.")
    a = _series(phase_a_kw, "Phase A load")
    b = _series(phase_b_kw, "Phase B load")
    c = _series(phase_c_kw, "Phase C load")
    if not (len(a) == len(b) == len(c)):
        raise ValueError("All three phase profiles must contain the same number of slots.")

    params = {
        "nominal_voltage_ll_v": nominal_voltage_ll_v,
        "power_factor": power_factor,
        "feeder_length_km": feeder_length_km,
        "resistance_ohm_per_km": resistance_ohm_per_km,
        "reactance_ohm_per_km": reactance_ohm_per_km,
        "transformer_rating_kva": transformer_rating_kva,
        "ambient_temperature_c": ambient_temperature_c,
        "top_oil_rise_at_rated_c": top_oil_rise_at_rated_c,
        "winding_hotspot_gradient_at_rated_c": winding_hotspot_gradient_at_rated_c,
        "oil_time_constant_minutes": oil_time_constant_minutes,
        "winding_time_constant_minutes": winding_time_constant_minutes,
    }
    if any(not isinstance(v, (int, float)) or isinstance(v, bool) or not isfinite(v) for v in params.values()):
        raise ValueError("Electrical model parameters must be finite numbers.")
    if nominal_voltage_ll_v <= 0 or transformer_rating_kva <= 0 or not 0 < power_factor <= 1:
        raise ValueError("Voltage and transformer rating must be positive; power factor must be in (0, 1].")
    if min(feeder_length_km, resistance_ohm_per_km, reactance_ohm_per_km,
           top_oil_rise_at_rated_c, winding_hotspot_gradient_at_rated_c) < 0:
        raise ValueError("Feeder, impedance and temperature-rise assumptions cannot be negative.")
    if oil_time_constant_minutes <= 0 or winding_time_constant_minutes <= 0:
        raise ValueError("Thermal time constants must be positive.")

    phase_voltage = nominal_voltage_ll_v / sqrt(3.0)
    sin_phi = sqrt(max(0.0, 1.0 - power_factor ** 2))
    oil_rise = 0.0
    winding_gradient = 0.0
    rows = []
    for slot, (pa, pb, pc) in enumerate(zip(a, b, c)):
        phase_loads = (pa, pb, pc)
        average_phase_kw = sum(phase_loads) / 3.0
        imbalance = (
            max(abs(value - average_phase_kw) for value in phase_loads) / average_phase_kw * 100.0
            if average_phase_kw > 0 else 0.0
        )
        total_kw = sum(phase_loads)
        apparent_kva = total_kw / power_factor
        loading_percent = apparent_kva / transformer_rating_kva * 100.0
        phase_currents = [kw * 1000.0 / (phase_voltage * power_factor) for kw in phase_loads]
        max_current = max(phase_currents)
        drop_v = 2.0 * max_current * feeder_length_km * (
            resistance_ohm_per_km * power_factor + reactance_ohm_per_km * sin_phi
        )
        drop_percent = drop_v / phase_voltage * 100.0

        load_ratio = apparent_kva / transformer_rating_kva
        target_oil_rise = top_oil_rise_at_rated_c * (max(0.0, load_ratio) ** 1.6)
        target_winding_gradient = winding_hotspot_gradient_at_rated_c * (max(0.0, load_ratio) ** 2.0)
        oil_alpha = 1.0 - exp(-slot_minutes / oil_time_constant_minutes)
        winding_alpha = 1.0 - exp(-slot_minutes / winding_time_constant_minutes)
        oil_rise += (target_oil_rise - oil_rise) * oil_alpha
        winding_gradient += (target_winding_gradient - winding_gradient) * winding_alpha
        hotspot = ambient_temperature_c + oil_rise + winding_gradient
        rows.append({
            "slot": slot,
            "phase_load_kw": {"A": pa, "B": pb, "C": pc},
            "average_phase_load_kw": average_phase_kw,
            "phase_imbalance_percent": imbalance,
            "transformer_apparent_load_kva": apparent_kva,
            "transformer_loading_percent": loading_percent,
            "maximum_phase_current_a": max_current,
            "estimated_feeder_voltage_drop_v": drop_v,
            "estimated_feeder_voltage_drop_percent": drop_percent,
            "estimated_top_oil_temperature_c": ambient_temperature_c + oil_rise,
            "estimated_winding_hotspot_temperature_c": hotspot,
            "flags": {
                "transformer_over_nameplate": loading_percent > 100.0,
                "phase_imbalance_above_10_percent": imbalance > 10.0,
                "voltage_drop_above_5_percent": drop_percent > 5.0,
                "estimated_hotspot_above_110_c": hotspot > 110.0,
            },
        })
    return {
        "slot_count": len(rows),
        "slots": rows,
        "max_transformer_loading_percent": max(row["transformer_loading_percent"] for row in rows),
        "max_phase_imbalance_percent": max(row["phase_imbalance_percent"] for row in rows),
        "max_estimated_voltage_drop_percent": max(row["estimated_feeder_voltage_drop_percent"] for row in rows),
        "max_estimated_hotspot_temperature_c": max(row["estimated_winding_hotspot_temperature_c"] for row in rows),
        "model_scope": "Simplified balanced-voltage feeder-drop approximation with per-phase load imbalance and first-order transformer thermal screening. Not a validated load-flow, IEC/IEEE loss-of-life, relay-coordination or equipment-protection calculation.",
        "assumptions": {
            "phase_voltage_model": "Nominal balanced three-phase supply; phase loads are real kW and share the configured power factor.",
            "feeder_model": "Single-phase two-conductor drop approximation applied to the most-loaded phase; constant R/X per km.",
            "transformer_model": "First-order oil and winding response with user-supplied rated rises and time constants; no measured oil/winding temperatures or manufacturer loss data.",
            "warning_thresholds": "10% phase imbalance, 5% feeder voltage drop, 100% nameplate loading and 110 C estimated hotspot are screening thresholds only, not universal statutory or protection settings.",
        },
    }
