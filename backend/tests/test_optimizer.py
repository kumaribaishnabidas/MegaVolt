from types import SimpleNamespace
import pytest
from app.optimizer import optimize_schedule

def ev(identifier="EV-1", arrival=0, departure=3, energy=6, power=3, priority=1):
    return SimpleNamespace(id=identifier,arrival_slot=arrival,departure_slot=departure,
        required_energy_kwh=energy,max_power_kw=power,priority=priority)

def test_site_limit_is_respected_and_feasible_energy_is_delivered():
    result=optimize_schedule(5,60,[3,3,3],[ev()])
    assert max(result["coordinated_total_load_kw"]) <= 5.000001
    assert result["metrics"]["total_energy_delivered_kwh"] == pytest.approx(6)
    assert result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(0)

def test_infeasible_energy_is_reported_instead_of_overloading_site():
    result=optimize_schedule(2,60,[0],[ev(departure=1,energy=10,power=2)])
    assert result["metrics"]["total_energy_unmet_kwh"] > 0
    assert max(result["coordinated_total_load_kw"]) <= 2.000001

def test_duplicate_ev_ids_are_rejected():
    with pytest.raises(ValueError,match="unique"):
        optimize_schedule(5,60,[0,0,0],[ev(),ev()])

def test_invalid_availability_window_is_rejected():
    with pytest.raises(ValueError,match="window"):
        optimize_schedule(5,60,[0,0],[ev(arrival=1,departure=1)])

def test_slot_duration_must_be_supported():
    with pytest.raises(ValueError,match="slot_minutes"):
        optimize_schedule(5,10,[0],[ev(departure=1)])

def test_building_overload_is_not_hidden_by_ev_scheduler():
    result=optimize_schedule(5,60,[8],[ev(departure=1,energy=1,power=2)])
    assert result["coordinated_total_load_kw"] == [8]
    assert result["metrics"]["coordinated_overload_slots"] == 1
    assert result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(1)

def test_empty_ev_fleet_is_supported():
    result=optimize_schedule(10,60,[2,3],[])
    assert result["ev_charge_kw"] == {}
    assert result["metrics"]["total_energy_delivered_kwh"] == 0

@pytest.mark.parametrize("energy,power,priority", [
    (float("nan"), 3, 1),
    (6, float("inf"), 1),
    (6, 3, float("nan")),
])
def test_non_finite_ev_parameters_are_rejected(energy, power, priority):
    with pytest.raises(ValueError, match="finite"):
        optimize_schedule(5, 60, [0, 0, 0], [ev(energy=energy, power=power, priority=priority)])


def test_non_finite_building_load_is_rejected():
    with pytest.raises(ValueError, match="finite"):
        optimize_schedule(5, 60, [float("nan")], [ev(departure=1)])


def test_schedule_respects_each_ev_availability_and_charger_rating():
    first = ev(identifier="EV-A", arrival=1, departure=3, energy=4, power=2)
    second = ev(identifier="EV-B", arrival=0, departure=2, energy=2, power=1)
    result = optimize_schedule(5, 60, [1, 1, 1], [first, second])

    for request in (first, second):
        schedule = result["ev_charge_kw"][request.id]
        assert all(
            power == 0
            for slot, power in enumerate(schedule)
            if slot < request.arrival_slot or slot >= request.departure_slot
        )
        assert all(power <= request.max_power_kw + 1e-9 for power in schedule)
