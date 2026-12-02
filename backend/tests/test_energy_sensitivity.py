import pytest

from app.energy_sensitivity import evaluate_energy_sensitivity


def inputs(**overrides):
    values = {
        "building_load_kw": [5, 5],
        "ev_charge_kw": [2, 2],
        "solar_generation_kw": [0, 4],
        "slot_minutes": 60,
        "tariff_per_kwh": [5, 10],
        "carbon_intensity_kg_per_kwh": [0.5, 0.25],
        "solar_factors": [0, 1],
        "tariff_factors": [1],
        "carbon_factors": [1],
    }
    values.update(overrides)
    return values


def test_sensitivity_matrix_returns_bounded_cartesian_product():
    result = evaluate_energy_sensitivity(**inputs())
    assert result["combination_count"] == 2
    assert len(result["combinations"]) == 2
    assert result["optimizer_schedule_modified"] is False
    assert result["combinations"][0]["total_grid_energy_kwh"] >= 0


def test_solar_assumption_changes_grid_import():
    result = evaluate_energy_sensitivity(**inputs())
    no_solar, full_solar = result["combinations"]
    assert full_solar["total_grid_energy_kwh"] < no_solar["total_grid_energy_kwh"]


def test_tariff_factor_changes_estimated_grid_cost():
    result = evaluate_energy_sensitivity(**inputs(
        solar_factors=[0],
        tariff_factors=[0.5, 1.0],
    ))
    low, standard = result["combinations"]
    assert low["estimated_grid_cost"] == pytest.approx(
        standard["estimated_grid_cost"] * 0.5
    )


def test_sensitivity_supports_exactly_64_combinations():
    result = evaluate_energy_sensitivity(**inputs(
        solar_factors=[0, 1, 2, 3],
        tariff_factors=[0, 1, 2, 3],
        carbon_factors=[0, 1, 2, 3],
    ))
    assert result["combination_count"] == 64


def test_sensitivity_rejects_factor_lists_larger_than_four():
    with pytest.raises(ValueError, match="1 to 4 values"):
        evaluate_energy_sensitivity(**inputs(solar_factors=[0, 1, 2, 3, 4]))


def test_sensitivity_rejects_duplicate_or_negative_factors():
    with pytest.raises(ValueError, match="unique"):
        evaluate_energy_sensitivity(**inputs(solar_factors=[1, 1]))
    with pytest.raises(ValueError, match="non-negative"):
        evaluate_energy_sensitivity(**inputs(tariff_factors=[-1]))
