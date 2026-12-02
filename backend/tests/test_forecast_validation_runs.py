from datetime import datetime, timezone

import pytest
from fastapi import HTTPException

from app.energy_router import save_forecast_validation_run, list_forecast_validation_runs, get_forecast_validation_run
from app.models import ForecastValidationRun


class FakeQuery:
    def __init__(self, items): self.items = list(items)
    def filter(self, condition): return self
    def order_by(self, *args): return self
    def limit(self, count): self.items = self.items[:count]; return self
    def all(self): return self.items


class FakeDB:
    def __init__(self): self.items = []; self.next_id = 1
    def add(self, item):
        item.id = self.next_id; self.next_id += 1
        item.created_at = datetime.now(timezone.utc)
        self.items.append(item)
    def commit(self): pass
    def refresh(self, item): pass
    def query(self, model): return FakeQuery(self.items)
    def get(self, model, ident): return next((item for item in self.items if item.id == ident), None)


def payload(**overrides):
    values = {
        "name": "Baseline forecast validation",
        "description": "Synthetic test data",
        "model_version": "linear-trend-v1",
        "data_provenance": "synthetic fixture",
        "timestamps": [f"2026-01-{day:02d}T00:00:00Z" for day in range(1, 17)],
        "load_kw": [float(day) for day in range(1, 17)],
        "configuration": {"min_train_size": 12, "horizon": 4, "step_size": 4},
        "commit_sha": "a" * 40,
    }
    values.update(overrides)
    return values


def test_save_validation_run_fingerprints_without_persisting_raw_series():
    db = FakeDB()
    result = save_forecast_validation_run(payload(), db)
    assert result["id"] == 1
    assert len(result["dataset_sha256"]) == 64
    assert result["observation_count"] == 16
    assert result["schema_version"] == "megavolt.rolling-origin-forecast.v1"
    assert result["metrics"]["fold_count"] == 1
    assert result["folds"][0]["fold"] == 1
    assert result["raw_observations_persisted"] is False
    assert not hasattr(db.items[0], "timestamps")
    assert not hasattr(db.items[0], "load_kw")


def test_changed_dataset_has_a_different_fingerprint():
    first, second = FakeDB(), FakeDB()
    a = save_forecast_validation_run(payload(), first)
    changed = [float(day) for day in range(1, 17)]
    changed[-1] = 999.0
    b = save_forecast_validation_run(payload(load_kw=changed), second)
    assert a["dataset_sha256"] != b["dataset_sha256"]


def test_validation_metrics_are_recomputed_by_backend():
    db = FakeDB()
    result = save_forecast_validation_run(payload(), db)
    assert result["metrics"]["fold_count"] == len(result["folds"])
    assert result["metrics"]["observations_evaluated"] == sum(fold["test_slots"] for fold in result["folds"])
    assert result["metrics"]["linear_trend"]["mae_kw"] >= 0


def test_invalid_rolling_origin_configuration_is_rejected():
    db = FakeDB()
    with pytest.raises(HTTPException) as error:
        save_forecast_validation_run(payload(configuration={"min_train_size": 12, "horizon": 0, "step_size": 4}), db)
    assert error.value.status_code == 422
    assert not db.items


def test_identical_dataset_has_stable_fingerprint():
    first, second = FakeDB(), FakeDB()
    a = save_forecast_validation_run(payload(), first)
    b = save_forecast_validation_run(payload(name="Repeat"), second)
    assert a["dataset_sha256"] == b["dataset_sha256"]


@pytest.mark.parametrize("changes", [
    {"name": ""},
    {"load_kw": [1.0] * 14},
    {"load_kw": [1.0] * 15 + [float("nan")]},
    {"commit_sha": "not-a-sha"},
    {"unexpected": True},
])
def test_invalid_validation_records_are_rejected(changes):
    db = FakeDB()
    with pytest.raises(HTTPException) as error:
        save_forecast_validation_run(payload(**changes), db)
    assert error.value.status_code == 422
    assert not db.items


def test_list_and_get_validation_records():
    db = FakeDB()
    save_forecast_validation_run(payload(), db)
    assert list_forecast_validation_runs(50, None, db)["count"] == 1
    assert get_forecast_validation_run(1, db)["id"] == 1
    with pytest.raises(HTTPException) as error:
        get_forecast_validation_run(999, db)
    assert error.value.status_code == 404
