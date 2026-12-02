from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.energy_router import analyze_saved_history, create_research_experiment, get_research_experiment, bhubaneswar_evening_peak_benchmark, _run_reproducibility_snapshot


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
        simulation_type="optimized",
        metrics_json={"peak_reduction_kw": 10.0},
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
    assert response["economics"]["estimated_cost"] == pytest.approx(40.0)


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


class ExperimentSession:
    def __init__(self, runs):
        self.runs = {run.id: run for run in runs}
        self.saved = []
    def get(self, model, run_id):
        return self.runs.get(run_id)
    def add(self, item):
        item.id = 101
        item.created_at = datetime(2026, 12, 1, tzinfo=timezone.utc)
        self.saved.append(item)
    def commit(self):
        pass
    def refresh(self, item):
        pass


def test_create_research_experiment_persists_multi_run_statistics():
    first = saved_run()
    second = saved_run()
    second.id = 43
    second.result_json = {
        **second.result_json,
        "uncontrolled_total_load_kw": [18.0, 20.0],
        "coordinated_total_load_kw": [13.0, 13.0],
    }
    db = ExperimentSession([first, second])
    response = create_research_experiment(
        {
            "name": "Coordinated schedule repeatability",
            "description": "Two saved synthetic trials",
            "algorithm_version": "phase1-cp-sat-v1",
            "run_ids": [42, 43],
        },
        db,
    )
    assert response["id"] == 101
    assert response["run_count"] == 2
    assert response["data_provenance"] == "synthetic_demo"
    distributions = response["metrics"]["distributions"]
    assert distributions["peak_reduction_kw"]["count"] == 2
    assert distributions["peak_reduction_kw"]["mean"] == pytest.approx(8.5)
    assert distributions["mean_fulfillment_percent"]["mean"] == pytest.approx(80.0)
    assert response["metrics"]["runtime_seconds"] is None
    assert len(db.saved) == 1


def test_create_research_experiment_rejects_duplicate_or_short_run_list():
    db = ExperimentSession([saved_run()])
    with pytest.raises(HTTPException) as error:
        create_research_experiment({"name": "Invalid", "run_ids": [42, 42]}, db)
    assert error.value.status_code == 422


def test_create_research_experiment_rejects_missing_source_run():
    db = ExperimentSession([saved_run()])
    with pytest.raises(HTTPException) as error:
        create_research_experiment({"name": "Missing source", "run_ids": [42, 44]}, db)
    assert error.value.status_code == 404


def test_get_research_experiment_returns_not_found():
    with pytest.raises(HTTPException) as error:
        get_research_experiment(999, ExperimentSession([]))
    assert error.value.status_code == 404



def test_evening_peak_api_passes_bounded_custom_assumptions():
    result = bhubaneswar_evening_peak_benchmark(
        "apartment",
        ev_count=15,
        transformer_rating_kva=200,
        site_limit_kw=125,
    )
    assert result["ev_count"] == 15
    assert result["transformer_rating_kva"] == 200
    assert result["site_grid_import_ceiling_kw"] == 125


def test_evening_peak_api_maps_invalid_scenario_to_422():
    with pytest.raises(HTTPException) as exc:
        bhubaneswar_evening_peak_benchmark("unknown")
    assert exc.value.status_code == 422

def test_saved_run_fingerprint_is_stable_and_changes_with_persisted_content():
    run = saved_run()
    first = _run_reproducibility_snapshot(run)
    second = _run_reproducibility_snapshot(run)
    assert first["algorithm"] == "SHA-256"
    assert first["fingerprint"] == second["fingerprint"]
    assert first["scope"] == "persisted_simulation_record"
    assert first["replay_ready"] is False
    run.result_json["building_load_kw"][0] = 11.0
    changed = _run_reproducibility_snapshot(run)
    assert changed["fingerprint"] != first["fingerprint"]


def test_research_experiment_includes_record_fingerprints_and_replay_caveat():
    first = saved_run()
    second = saved_run()
    second.id = 43
    db = ExperimentSession([first, second])
    response = create_research_experiment(
        {"name": "Fingerprint study", "run_ids": [42, 43]},
        db,
    )
    reproducibility = response["metrics"]["reproducibility"]
    assert reproducibility["algorithm"] == "SHA-256"
    assert len(reproducibility["source_run_fingerprints"]) == 2
    assert all(len(value) == 64 for value in reproducibility["source_run_fingerprints"])
    assert reproducibility["replay_ready"] is False
    assert all(item["reproducibility"]["scope"] == "persisted_simulation_record" for item in response["metrics"]["per_run"])
