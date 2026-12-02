from datetime import datetime, timezone
from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from app.energy_router import (
    save_evening_peak_benchmark_run,
    get_evening_peak_benchmark_run,
)


def benchmark_result():
    summary = {
        "peak_total_load_kw": 120.0,
        "peak_transformer_loading_percent": 88.0,
        "over_nameplate_slots": 0,
        "over_nameplate_duration_minutes": 0,
        "max_phase_imbalance_percent": 2.0,
        "max_estimated_voltage_drop_percent": 1.5,
        "max_estimated_hotspot_temperature_c": 82.0,
    }
    return {
        "scenario": "apartment",
        "ev_count": 12,
        "transformer_rating_kva": 160,
        "site_grid_import_ceiling_kw": 118,
        "time_window": {"slot_minutes": 15, "slot_count": 16},
        "solver_status": "OPTIMAL",
        "unmanaged": summary,
        "coordinated": {**summary, "peak_total_load_kw": 105.0},
        "peak_reduction_kw": 15.0,
        "peak_reduction_percent": 12.5,
        "energy_delivered_kwh": 100.0,
        "energy_unmet_kwh": 2.0,
        "fairness": {"jain_fairness_index": 0.96},
        "unmanaged_slots": [{"slot": 0, "load": 120}],
        "coordinated_slots": [{"slot": 0, "load": 105}],
    }


class FakeSession:
    def __init__(self, item=None):
        self.item = item
        self.saved = []

    def add(self, item):
        item.id = 7
        item.created_at = datetime(2026, 12, 2, tzinfo=timezone.utc)
        self.item = item
        self.saved.append(item)

    def commit(self):
        pass

    def refresh(self, item):
        pass

    def get(self, model, run_id):
        return self.item if self.item and self.item.id == run_id else None


def test_save_benchmark_persists_compact_summary_without_slot_traces():
    db = FakeSession()
    response = save_evening_peak_benchmark_run(
        {"name": "Apartment baseline", "result": benchmark_result()}, db
    )
    assert response["id"] == 7
    assert response["scenario"] == "apartment"
    assert response["metrics"]["peak_reduction_kw"] == pytest.approx(15.0)
    assert response["configuration"]["ev_count"] == 12
    assert "slots" not in response["metrics"]["unmanaged"]
    assert response["data_provenance"] == "synthetic_demo"
    assert len(db.saved) == 1


@pytest.mark.parametrize("payload", [
    {"name": "", "result": benchmark_result()},
    {"name": "bad", "result": {"scenario": "unknown"}},
    {"name": "bad", "result": {**benchmark_result(), "ev_count": True}},
    {"name": "bad", "result": {**benchmark_result(), "site_grid_import_ceiling_kw": float("nan")}},
    {"name": "bad", "result": benchmark_result(), "unexpected": True},
])
def test_save_benchmark_rejects_invalid_payload(payload):
    with pytest.raises(HTTPException) as error:
        save_evening_peak_benchmark_run(payload, FakeSession())
    assert error.value.status_code == 422


def test_get_benchmark_history_returns_404_for_missing_id():
    with pytest.raises(HTTPException) as error:
        get_evening_peak_benchmark_run(404, FakeSession())
    assert error.value.status_code == 404


def test_get_benchmark_history_returns_saved_record():
    db = FakeSession()
    saved = save_evening_peak_benchmark_run(
        {"name": "IT park baseline", "result": {**benchmark_result(), "scenario": "it_park"}},
        db,
    )
    response = get_evening_peak_benchmark_run(saved["id"], db)
    assert response["name"] == "IT park baseline"
    assert response["scenario"] == "it_park"
