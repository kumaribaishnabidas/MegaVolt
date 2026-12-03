import pytest

from app.electrical_model import assess_electrical_scenario


def base(**overrides):
    values = {
        "phase_a_kw": [20, 30],
        "phase_b_kw": [20, 30],
        "phase_c_kw": [20, 30],
        "slot_minutes": 15,
        "nominal_voltage_ll_v": 415,
        "power_factor": 0.95,
        "feeder_length_km": 0.2,
        "resistance_ohm_per_km": 0.4,
        "reactance_ohm_per_km": 0.08,
        "transformer_rating_kva": 250,
        "ambient_temperature_c": 35,
        "top_oil_rise_at_rated_c": 55,
        "winding_hotspot_gradient_at_rated_c": 25,
        "oil_time_constant_minutes": 180,
        "winding_time_constant_minutes": 7,
    }
    values.update(overrides)
    return assess_electrical_scenario(**values)


def test_balanced_phase_load_has_zero_imbalance():
    result = base()
    assert result["max_phase_imbalance_percent"] == pytest.approx(0)
    assert result["slots"][0]["phase_imbalance_percent"] == pytest.approx(0)


def test_phase_imbalance_is_detected():
    result = base(phase_a_kw=[40], phase_b_kw=[20], phase_c_kw=[20])
    assert result["max_phase_imbalance_percent"] == pytest.approx(50)
    assert result["slots"][0]["flags"]["phase_imbalance_above_10_percent"] is True


def test_transformer_loading_and_voltage_drop_are_reported():
    result = base(phase_a_kw=[80], phase_b_kw=[80], phase_c_kw=[80])
    row = result["slots"][0]
    assert row["transformer_apparent_load_kva"] == pytest.approx(240 / 0.95)
    assert row["transformer_loading_percent"] > 100
    assert row["estimated_feeder_voltage_drop_percent"] > 0
    assert row["flags"]["transformer_over_nameplate"] is True


def test_thermal_estimate_rises_with_sustained_load():
    low = base(phase_a_kw=[30] * 12, phase_b_kw=[30] * 12, phase_c_kw=[30] * 12)
    high = base(phase_a_kw=[90] * 12, phase_b_kw=[90] * 12, phase_c_kw=[90] * 12)
    assert high["max_estimated_hotspot_temperature_c"] > low["max_estimated_hotspot_temperature_c"]


def test_validation_rejects_misaligned_or_invalid_phase_profiles():
    with pytest.raises(ValueError, match="same number"):
        base(phase_c_kw=[1])
    with pytest.raises(ValueError, match="finite, non-negative"):
        base(phase_a_kw=[float("nan")])


def test_validation_rejects_invalid_power_factor_and_time_constants():
    with pytest.raises(ValueError, match="power factor"):
        base(power_factor=0)
    with pytest.raises(ValueError, match="time constants"):
        base(oil_time_constant_minutes=0)
