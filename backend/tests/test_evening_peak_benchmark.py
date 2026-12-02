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
