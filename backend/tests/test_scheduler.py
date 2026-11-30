import pytest
from app.scheduler import EVRequest, optimize_schedule

def test_capacity_and_feasible_energy():
    evs = [EVRequest("A", 0, 2, 8, 4), EVRequest("B", 0, 2, 8, 4)]
    result = optimize_schedule(10, 60, [2, 2], evs)
    assert result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(0)
    assert all(x <= 10 + 1e-9 for x in result["coordinated_total_load_kw"])

def test_infeasible_energy_is_reported():
    result = optimize_schedule(10, 60, [8], [EVRequest("A", 0, 1, 20, 7)])
    assert result["metrics"]["total_energy_delivered_kwh"] == pytest.approx(2)
    assert result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(18)
    assert result["coordinated_total_load_kw"][0] <= 10

def test_invalid_window_rejected():
    with pytest.raises(ValueError):
        optimize_schedule(10, 60, [2, 2], [EVRequest("A", 1, 1, 2, 4)])
