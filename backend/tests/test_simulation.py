from simulation.evening_scenario import build_scenario
from app.scheduler import optimize_schedule

def test_evening_scenario_reduces_peak_without_site_overload():
    result = optimize_schedule(**build_scenario())
    metrics = result["metrics"]
    assert metrics["uncontrolled_peak_kw"] > metrics["coordinated_peak_kw"]
    assert metrics["uncontrolled_overload_slots"] > 0
    assert metrics["coordinated_overload_slots"] == 0
    assert metrics["total_energy_unmet_kwh"] < 1e-6
