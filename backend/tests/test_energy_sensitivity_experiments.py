import pytest
from fastapi import HTTPException
from datetime import datetime, timezone

from app.energy_router import save_sensitivity_experiment, list_sensitivity_experiments, get_sensitivity_experiment, compare_sensitivity_experiments
from app.models import EnergySensitivityExperiment


def payload(**overrides):
    data = {
        "building_load_kw": [5, 5], "ev_charge_kw": [2, 2],
        "solar_generation_kw": [0, 4], "slot_minutes": 60,
        "tariff_per_kwh": [5, 10], "carbon_intensity_kg_per_kwh": [0.5, 0.25],
        "solar_factors": [0, 1], "tariff_factors": [1], "carbon_factors": [1],
    }
    data.update(overrides)
    return data


class FakeDB:
    def __init__(self): self.items = []; self.counter = 1
    def add(self, item): item.id = self.counter; self.counter += 1; item.created_at = datetime.now(timezone.utc); self.items.append(item)
    def commit(self): pass
    def refresh(self, item): pass
    def get(self, model, ident): return next((x for x in self.items if x.id == ident), None)
    def query(self, model): return FakeQuery(self.items)


class FakeQuery:
    def __init__(self, items): self.items = items; self.limit_count = None
    def order_by(self, *args): return self
    def limit(self, n): self.limit_count = n; return self
    def all(self): return self.items[:self.limit_count] if self.limit_count is not None else self.items


def test_save_snapshot_recalculates_and_preserves_inputs():
    db = FakeDB()
    result = save_sensitivity_experiment({"name":"Test", "provenance":"synthetic", "input":payload()}, db)
    assert result["id"] == 1
    assert result["result"]["combination_count"] == 2
    assert result["input"]["slot_minutes"] == 60
    assert db.items[0].schema_version == "megavolt.energy-sensitivity.v1"


def test_save_rejects_bad_input_and_invalid_metadata():
    db = FakeDB()
    with pytest.raises(HTTPException) as error:
        save_sensitivity_experiment({"name":"", "input":payload()}, db)
    assert error.value.status_code == 422
    with pytest.raises(HTTPException) as error:
        save_sensitivity_experiment({"name":"Bad matrix", "input":payload(solar_factors=[1,1])}, db)
    assert error.value.status_code == 422
    assert not db.items


def test_list_and_get_saved_snapshots():
    db = FakeDB()
    save_sensitivity_experiment({"name":"A", "input":payload()}, db)
    listed = list_sensitivity_experiments(50, db)
    assert listed["count"] == 1
    assert listed["items"][0]["name"] == "A"
    assert get_sensitivity_experiment(1, db)["id"] == 1
    with pytest.raises(HTTPException) as error:
        get_sensitivity_experiment(999, db)
    assert error.value.status_code == 404


def test_compare_returns_snapshots_and_rejects_invalid_selection():
    db = FakeDB()
    save_sensitivity_experiment({"name":"A", "input":payload()}, db)
    save_sensitivity_experiment({"name":"B", "input":payload(solar_factors=[1])}, db)
    result = compare_sensitivity_experiments({"experiment_ids":[1,2]}, db)
    assert result["schema_compatible"] is True
    assert len(result["items"]) == 2
    with pytest.raises(HTTPException) as error:
        compare_sensitivity_experiments({"experiment_ids":[1,1]}, db)
    assert error.value.status_code == 422
    with pytest.raises(HTTPException) as error:
        compare_sensitivity_experiments({"experiment_ids":[1,3]}, db)
    assert error.value.status_code == 404


def test_compare_flags_different_base_profiles():
    db = FakeDB()
    save_sensitivity_experiment({"name":"Baseline", "input":payload()}, db)
    save_sensitivity_experiment({"name":"Changed load", "input":payload(building_load_kw=[6, 6])}, db)
    result = compare_sensitivity_experiments({"experiment_ids":[1,2]}, db)
    assert result["schema_compatible"] is False
    assert result["compatibility_checks"]["base_profiles"] is False


def test_compare_flags_different_battery_assumptions():
    db = FakeDB()
    save_sensitivity_experiment({"name": "No battery", "input": payload()}, db)
    save_sensitivity_experiment({"name": "Battery scenario", "input": payload(battery_capacity_kwh=20, initial_battery_soc_kwh=10, battery_charge_limit_kw=5, battery_discharge_limit_kw=5)}, db)
    result = compare_sensitivity_experiments({"experiment_ids": [1, 2]}, db)
    assert result["schema_compatible"] is False
    assert result["compatibility_checks"]["battery_assumptions"] is False
