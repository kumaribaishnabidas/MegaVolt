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

def test_uncontrolled_baseline_stops_when_energy_is_delivered():
    result = optimize_schedule(20, 60, [2, 2, 2], [EVRequest("A", 0, 3, 5, 7)])
    assert result["uncontrolled_ev_charge_kw"]["A"] == pytest.approx([5, 0, 0])
    assert result["metrics"]["uncontrolled_overload_slots"] == 0

def test_zero_energy_request_is_valid():
    result = optimize_schedule(10, 60, [3], [EVRequest("A", 0, 1, 0, 7)])
    assert result["metrics"]["completion_rate_percent"] == 100
    assert result["ev_energy_unmet_kwh"]["A"] == 0

def test_duplicate_ev_ids_rejected():
    evs = [EVRequest("same", 0, 1, 1, 2), EVRequest("same", 0, 1, 1, 2)]
    with pytest.raises(ValueError, match="unique"):
        optimize_schedule(10, 60, [1], evs)

def test_building_overload_is_reported_separately():
    result = optimize_schedule(10, 60, [12, 8], [EVRequest("A", 0, 2, 5, 7)])
    assert result["metrics"]["building_overload_slots"] == 1
    assert result["coordinated_total_load_kw"][0] == pytest.approx(12)
    assert result["ev_energy_unmet_kwh"]["A"] == pytest.approx(3)

def test_non_finite_building_load_rejected():
    with pytest.raises(ValueError):
        optimize_schedule(10, 60, [float("inf")], [])
