from types import SimpleNamespace
from app.optimizer import optimize_schedule

def test_capacity_is_respected_and_energy_is_delivered():
    evs=[SimpleNamespace(id="EV-1",arrival_slot=0,departure_slot=3,required_energy_kwh=6,max_power_kw=3,priority=1)]
    result=optimize_schedule(5,60,[3,3,3],evs)
    assert max(result["coordinated_total_load_kw"]) <= 5.000001
    assert result["metrics"]["total_energy_delivered_kwh"] == 6
    assert result["metrics"]["total_energy_unmet_kwh"] == 0

def test_infeasible_energy_is_reported():
    evs=[SimpleNamespace(id="EV-1",arrival_slot=0,departure_slot=1,required_energy_kwh=10,max_power_kw=2,priority=1)]
    result=optimize_schedule(2,60,[0],evs)
    assert result["metrics"]["total_energy_unmet_kwh"] > 0

def test_duplicate_ids_are_rejected():
    ev=SimpleNamespace(id="EV-1",arrival_slot=0,departure_slot=1,required_energy_kwh=1,max_power_kw=2,priority=1)
    try: optimize_schedule(5,60,[0],[ev,ev])
    except ValueError as exc: assert "unique" in str(exc)
    else: raise AssertionError("Duplicate EV IDs must be rejected")

def test_invalid_window_is_rejected():
    ev=SimpleNamespace(id="EV-1",arrival_slot=2,departure_slot=1,required_energy_kwh=1,max_power_kw=2,priority=1)
    try: optimize_schedule(5,60,[0,0],[ev])
    except ValueError: pass
    else: raise AssertionError("Invalid EV window must be rejected")
