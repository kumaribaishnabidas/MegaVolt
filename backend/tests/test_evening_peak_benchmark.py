import pytest

from app.evening_peak_benchmark import run_evening_peak_benchmark


@pytest.mark.parametrize("scenario,expected_evs", [("apartment", 12), ("it_park", 30)])
def test_evening_peak_benchmark_returns_comparable_four_hour_profiles(scenario, expected_evs):
    result = run_evening_peak_benchmark(scenario)
    assert result["data_provenance"] == "synthetic_demo"
    assert result["time_window"]["slot_count"] == 16
    assert result["ev_count"] == expected_evs
    assert len(result["unmanaged"]["slots"]) == 16
    assert len(result["coordinated"]["slots"]) == 16
    assert result["coordinated"]["peak_total_load_kw"] <= result["unmanaged"]["peak_total_load_kw"]
    assert result["energy_delivered_kwh"] >= 0
    assert result["energy_unmet_kwh"] >= 0


def test_evening_peak_benchmark_rejects_unknown_scenario():
    with pytest.raises(ValueError, match="scenario must"):
        run_evening_peak_benchmark("unknown")


@pytest.mark.parametrize(
    "overrides",
    [
        {"ev_count": 2},
        {"ev_count": 61},
        {"ev_count": True},
        {"transformer_rating_kva": 24},
        {"transformer_rating_kva": 2001},
        {"site_limit_kw": 19},
        {"site_limit_kw": 95},
        {"site_limit_kw": 1001},
    ],
)
def test_evening_peak_benchmark_rejects_out_of_range_overrides(overrides):
    with pytest.raises(ValueError):
        run_evening_peak_benchmark(**overrides)


def test_evening_peak_benchmark_applies_custom_assumptions_without_mutating_presets():
    from app.evening_peak_benchmark import SCENARIOS

    result = run_evening_peak_benchmark(
        "apartment",
        ev_count=15,
        transformer_rating_kva=200,
        site_limit_kw=125,
    )
    assert result["ev_count"] == 15
    assert result["transformer_rating_kva"] == 200
    assert result["site_grid_import_ceiling_kw"] == 125
    assert len(result["unmanaged"]["slots"]) == 16
    assert SCENARIOS["apartment"]["ev_count"] == 12
    assert SCENARIOS["apartment"]["transformer_kva"] == 160
    assert SCENARIOS["apartment"]["site_limit_kw"] == 118
