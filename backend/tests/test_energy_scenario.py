import pytest
from fastapi.testclient import TestClient
from app.energy_scenario import calculate_energy_resource_scenario
from main import app


def test_energy_scenario_profile_balance_and_metrics():
    result = calculate_energy_resource_scenario(
        site_limit_kw=40, slot_minutes=60,
        building_load_kw=[20, 30], ev_load_kw=[5, 10],
        pv_generation_kw=[3, 10], storage_net_kw=[0, 2],
    )
    assert result["net_import_kw"] == [22, 32]
    assert result["metrics"]["net_import_peak_kw"] == 32
    assert result["metrics"]["site_limit_exceedance_slots"] == 0


def test_energy_scenario_signed_storage_profile():
    result = calculate_energy_resource_scenario(
        site_limit_kw=20, slot_minutes=30,
        building_load_kw=[10], ev_load_kw=[3],
        pv_generation_kw=[2], storage_net_kw=[-4],
    )
    assert result["net_import_kw"] == [15]


def test_energy_scenario_rejects_mismatched_profile_lengths():
    with pytest.raises(ValueError, match="same non-empty length"):
        calculate_energy_resource_scenario(
            site_limit_kw=20, slot_minutes=30,
            building_load_kw=[10, 12], ev_load_kw=[3],
            pv_generation_kw=[2, 2], storage_net_kw=[0, 0],
        )


def test_energy_scenario_api_accepts_valid_profiles():
    payload = {
        "site_limit_kw": 40, "slot_minutes": 60,
        "building_load_kw": [20, 30], "ev_load_kw": [5, 10],
        "pv_generation_kw": [3, 10], "storage_net_kw": [0, 2],
        "data_provenance": "synthetic_demo",
    }
    with TestClient(app) as client:
        response = client.post("/api/energy/scenario", json=payload)
    assert response.status_code == 200
    data = response.json()
    assert data["net_import_kw"] == [22, 32]
    assert data["data_provenance"] == "synthetic_demo"
    assert data["model"] == "profile_balance_v1"


def test_energy_scenario_api_rejects_mismatched_profiles():
    payload = {
        "site_limit_kw": 40, "slot_minutes": 60,
        "building_load_kw": [20, 30], "ev_load_kw": [5],
        "pv_generation_kw": [3, 10], "storage_net_kw": [0, 2],
    }
    with TestClient(app) as client:
        response = client.post("/api/energy/scenario", json=payload)
    assert response.status_code == 422
