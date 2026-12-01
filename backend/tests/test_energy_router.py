from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.energy_router import analyze_saved_history


class FakeSession:
    def __init__(self, run):
        self.run = run

    def get(self, model, run_id):
        return self.run if self.run and self.run.id == run_id else None


def saved_run():
    return SimpleNamespace(
        id=42,
        created_at=datetime(2026, 12, 1, tzinfo=timezone.utc),
        solver_status="OPTIMAL",
        data_provenance="synthetic_demo",
        site_limit_kw=30.0,
        slot_minutes=60,
        ev_count=2,
        result_json={
            "building_load_kw": [10.0, 12.0],
            "total_ev_charge_kw": [4.0, 2.0],
            "ev_energy_delivered_kwh": {"EV-A": 8.0, "EV-B": 4.0},
            "ev_energy_unmet_kwh": {"EV-A": 2.0, "EV-B": 1.0},
            "uncontrolled_total_load_kw": [20.0, 24.0],
            "coordinated_total_load_kw": [14.0, 14.0],
        },
    )


def test_saved_history_endpoint_returns_analysis_without_mutating_run():
    run = saved_run()
    response = analyze_saved_history(42, {}, FakeSession(run))
    assert response["run"]["id"] == 42
    assert response["fairness"]["mean_fulfillment_percent"] == pytest.approx(80.0)
    assert response["research_comparison"]["peak_reduction_kw"] == pytest.approx(10.0)
    assert response["saved_record_modified"] is False
    assert response["economics_available"] is False


def test_saved_history_endpoint_uses_supplied_cost_assumptions():
    response = analyze_saved_history(
        42,
        {
            "tariff_per_kwh": [5.0, 10.0],
            "carbon_intensity_kg_per_kwh": [0.5, 0.25],
        },
        FakeSession(saved_run()),
    )
    assert response["economics_available"] is True
    assert response["economics"]["estimated_cost"] == pytest.approx(20.0)


def test_saved_history_endpoint_rejects_missing_run():
    with pytest.raises(HTTPException) as error:
        analyze_saved_history(404, {}, FakeSession(None))
    assert error.value.status_code == 404


def test_saved_history_endpoint_rejects_unknown_payload_fields():
    with pytest.raises(HTTPException) as error:
        analyze_saved_history(42, {"optimizer_override": True}, FakeSession(saved_run()))
    assert error.value.status_code == 422


def test_saved_history_endpoint_rejects_non_object_payload():
    with pytest.raises(HTTPException) as error:
        analyze_saved_history(42, None, FakeSession(saved_run()))
    assert error.value.status_code == 422
