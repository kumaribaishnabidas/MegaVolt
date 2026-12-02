from concurrent.futures import ThreadPoolExecutor

import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import text
import main as main_module
from app.database import Base, engine, SessionLocal
from app.models import SimulationRun
from app.demo_seed import ensure_demo_seeded
from app.migrations import run_schema_migrations
from main import app

@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    run_schema_migrations(engine)
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def test_authentication_enforces_viewer_and_operator_permissions(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_ADMIN_USERNAME", "admin-test")
    monkeypatch.setenv("MEGAVOLT_ADMIN_PASSWORD", "admin-password-test")
    monkeypatch.setenv("MEGAVOLT_VIEWER_USERNAME", "viewer-test")
    monkeypatch.setenv("MEGAVOLT_VIEWER_PASSWORD", "viewer-password-test")

    assert client.get("/api/evs").status_code == 401
    assert client.get("/api/auth/config").json()["enabled"] is True
    preflight = client.options("/api/evs", headers={
        "Origin": "http://localhost:5173",
        "Access-Control-Request-Method": "GET",
    })
    assert preflight.status_code == 200
    invalid = client.post("/api/auth/login", json={
        "username": "admin-test", "password": "wrong-password",
    })
    assert invalid.status_code == 401

    viewer_login = client.post("/api/auth/login", json={
        "username": "viewer-test", "password": "viewer-password-test",
    })
    assert viewer_login.status_code == 200
    viewer_token = viewer_login.json()["access_token"]
    viewer_headers = {"Authorization": f"Bearer {viewer_token}"}
    assert client.get("/api/evs", headers=viewer_headers).status_code == 200
    denied = client.post("/api/evs", headers=viewer_headers, json={
        "name": "VIEWER-CANNOT-CREATE", "battery_capacity_kwh": 40,
        "max_power_kw": 7.2,
    })
    assert denied.status_code == 403

    admin_login = client.post("/api/auth/login", json={
        "username": "admin-test", "password": "admin-password-test",
    })
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
    created = client.post("/api/evs", headers=admin_headers, json={
        "name": "ADMIN-CAN-CREATE", "battery_capacity_kwh": 40,
        "max_power_kw": 7.2,
    })
    assert created.status_code == 201


def test_registration_creates_viewer_account_that_can_sign_in(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_REGISTRATION_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_CLIENT_ID", "")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_ADMIN_EMAILS", "")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_OPERATOR_EMAILS", "")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_VIEWER_EMAILS", "")

    registration = client.post("/api/auth/register", json={
        "username": "New.Viewer@example.com",
        "password": "SafePassword123",
    })
    assert registration.status_code == 200
    assert registration.json()["user"] == {
        "username": "new.viewer@example.com", "role": "viewer",
    }
    assert "password" not in registration.json()

    login = client.post("/api/auth/login", json={
        "username": "NEW.VIEWER@example.com",
        "password": "SafePassword123",
    })
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.get("/api/auth/me", headers=headers).json()["user"]["role"] == "viewer"
    assert client.post("/api/site-config", headers=headers, json={"site_limit_kw": 80}).status_code == 403
    assert client.post("/api/auth/register", json={
        "username": "new.viewer@example.com",
        "password": "SafePassword123",
    }).status_code == 409


def test_registration_rejects_weak_passwords(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_REGISTRATION_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_CLIENT_ID", "")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_ADMIN_EMAILS", "")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_OPERATOR_EMAILS", "")
    monkeypatch.setenv("MEGAVOLT_GOOGLE_VIEWER_EMAILS", "")

    response = client.post("/api/auth/register", json={
        "username": "new.viewer@example.com", "password": "weak",
    })
    assert response.status_code == 422


def test_demo_sign_in_issues_seeded_read_only_session_without_password(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("DEMO_MODE_ENABLED", "true")

    with SessionLocal() as db:
        ensure_demo_seeded(db)

    response = client.post("/api/auth/demo", json={})
    assert response.status_code == 200
    payload = response.json()
    assert payload["user"]["username"] == "demo-ev-owner"
    assert payload["user"]["role"] == "ev_owner"
    assert payload["user"]["demo_mode"] is True
    assert "password" not in payload
    headers = {"Authorization": f"Bearer {payload['access_token']}"}
    assert client.get("/api/auth/me", headers=headers).json()["user"]["role"] == "ev_owner"
    assert client.get("/api/evs", headers=headers).status_code == 403


def test_demo_account_workflow_is_isolated_across_http_boundaries(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("DEMO_MODE_ENABLED", "true")
    with SessionLocal() as db:
        ensure_demo_seeded(db)

    assert client.get("/api/demo/context").status_code == 401
    login = client.post("/api/auth/demo", json={})
    assert login.status_code == 200
    owner = login.json()
    assert owner["user"]["username"] == "demo-ev-owner"
    assert owner["user"]["demo_mode"] is True
    assert "password" not in owner
    headers = {"Authorization": f"Bearer {owner['access_token']}"}

    me = client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["organization_id"] == "megavolt-smart-infrastructure-demo"
    context = client.get("/api/demo/context", headers=headers)
    assert context.status_code == 200
    assert len(context.json()["sites"]) == 2
    assert len(context.json()["available_demo_identities"]) == 5
    assert context.json()["data_label"].startswith("Synthetic")
    assert client.get("/api/evs", headers=headers).status_code == 403
    assert client.post("/api/demo/simulations", headers=headers, json={
        "scenario_id": "residential-evening",
    }).status_code == 403

    denied_role = client.post("/api/demo/role", headers=headers, json={
        "username": "real-admin@example.com",
    })
    assert denied_role.status_code == 404
    role_switch = client.post("/api/demo/role", headers=headers, json={
        "username": "demo-charging-operator",
    })
    assert role_switch.status_code == 200
    operator_headers = {"Authorization": f"Bearer {role_switch.json()['access_token']}"}
    assert role_switch.json()["user"]["role"] == "charging_operator"

    scenarios = client.get("/api/demo/scenarios", headers=operator_headers)
    assert scenarios.status_code == 200
    scenario = next(item for item in scenarios.json() if item["id"] == "residential-evening")
    run = client.post("/api/demo/simulations", headers=operator_headers, json={
        "scenario_id": scenario["id"],
    })
    assert run.status_code == 200
    run_data = run.json()
    assert run_data["data_label"].startswith("Synthetic")
    assert run_data["result"]["data_provenance"] == "synthetic_demo"
    history = client.get("/api/demo/history", headers=operator_headers)
    assert history.status_code == 200
    assert any(item["id"] == run_data["id"] for item in history.json())
    detail = client.get(f"/api/demo/history/{run_data['id']}", headers=operator_headers)
    assert detail.status_code == 200
    assert detail.json()["id"] == run_data["id"]
    analytics = client.get("/api/demo/analytics", headers=operator_headers)
    assert analytics.status_code == 200
    assert analytics.json()["history_count"] == len(history.json())
    assert analytics.json()["latest"]["id"] == run_data["id"]

    other_site = next(site["id"] for site in context.json()["sites"]
                      if site["id"] != context.json()["active_site"]["id"])
    site_switch = client.post("/api/demo/site", headers=operator_headers, json={
        "site_id": other_site,
    })
    assert site_switch.status_code == 200
    campus_headers = {"Authorization": f"Bearer {site_switch.json()['access_token']}"}
    campus_context = client.get("/api/demo/context", headers=campus_headers).json()
    assert campus_context["active_site"]["id"] == other_site
    assert client.get(f"/api/demo/history/{run_data['id']}", headers=campus_headers).status_code == 404
    assert client.post("/api/demo/site", headers=campus_headers, json={
        "site_id": "production-site",
    }).status_code == 404

    with SessionLocal() as db:
        from app.models import EV
        assert db.query(EV).count() == 0


def test_demo_login_rate_limit_is_shared_and_returns_retry_after(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("DEMO_MODE_ENABLED", "true")
    with SessionLocal() as db:
        ensure_demo_seeded(db)

    responses = [client.post("/api/auth/demo", json={}) for _ in range(10)]
    assert all(response.status_code == 200 for response in responses)
    limited = client.post("/api/auth/demo", json={})
    assert limited.status_code == 429
    assert 1 <= int(limited.headers["Retry-After"]) <= 300

    from app.models import DemoLoginRateLimit
    from app.security import derive_rate_limit_client_key
    with SessionLocal() as db:
        rows = db.query(DemoLoginRateLimit).all()
        assert len(rows) == 1
        assert rows[0].client_key == derive_rate_limit_client_key("testclient")
        assert rows[0].attempts == 11
        assert "testclient" not in rows[0].client_key


def test_demo_login_rate_limit_is_atomic_across_database_sessions(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")

    def attempt_login(_):
        with SessionLocal() as db:
            return main_module._allow_demo_login(db, "198.51.100.42")[0]

    with ThreadPoolExecutor(max_workers=4) as pool:
        allowed = list(pool.map(attempt_login, range(20)))

    assert sum(allowed) == 10
    from app.models import DemoLoginRateLimit
    with SessionLocal() as db:
        counter = db.query(DemoLoginRateLimit).one()
        assert counter.attempts == 11


def test_demo_sign_in_is_disabled_by_default(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("DEMO_MODE_ENABLED", "false")
    assert client.post("/api/auth/demo", json={}).status_code == 403

def test_health_and_database_readiness(client):
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/health/ready").json()["database"] == "connected"

def test_ev_create_list_and_delete(client):
    created=client.post("/api/evs",json={"name":"APT-01","battery_capacity_kwh":60,"max_power_kw":7.2})
    assert created.status_code == 201
    ev_id=created.json()["id"]
    assert client.get("/api/evs").json()[0]["name"] == "APT-01"
    assert client.delete(f"/api/evs/{ev_id}").status_code == 200

def test_invalid_ev_is_rejected(client):
    response=client.post("/api/evs",json={"name":"","battery_capacity_kwh":-1,"max_power_kw":0})
    assert response.status_code == 422

def test_site_configuration_round_trip(client):
    response=client.put("/api/site-config",json={"site_limit_kw":125})
    assert response.json()["site_limit_kw"] == 125
    saved = client.get("/api/site-config").json()
    assert saved["site_limit_kw"] == 125
    assert saved["slot_minutes"] == 60

def test_load_profile_and_analytics(client):
    response=client.post("/api/load-profile",json={"building_load_kw":[10,20,30]})
    assert response.status_code == 200
    summary=client.get("/api/analytics/load-profile").json()
    assert summary["peak_kw"] == 30
    assert summary["average_kw"] == pytest.approx(20)

def test_demo_scenario_can_be_optimized(client):
    scenario=client.get("/api/demo/scenario").json()
    response=client.post("/api/simulation/run",json=scenario)
    assert response.status_code == 200
    result = response.json()
    assert result["solver"] == "Google OR-Tools CP-SAT"
    assert result["status"] in {"OPTIMAL", "FEASIBLE"}
    assert result["metrics"]["coordinated_peak_kw"] <= scenario["site_limit_kw"] + 1e-6
    assert result["metrics"]["total_energy_requested_kwh"] == pytest.approx(128)
    assert result["metrics"]["total_energy_delivered_kwh"] + result["metrics"]["total_energy_unmet_kwh"] == pytest.approx(128)

def test_simulation_rejects_unsupported_slot_duration(client):
    response = client.post("/api/simulation/run", json={
        "site_limit_kw": 100,
        "slot_minutes": 10,
        "building_load_kw": [10],
        "evs": [],
    })
    assert response.status_code == 422


def test_load_profile_rejects_non_finite_values(client):
    response = client.post(
        "/api/load-profile",
        content='{"building_load_kw":[10,NaN]}',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert "input" not in response.json()["detail"][0]

def test_site_configuration_rejects_non_positive_values(client):
    for value in (0, -1):
        response = client.put("/api/site-config", json={"site_limit_kw": value})
        assert response.status_code == 422


@pytest.mark.parametrize("value", ["NaN", "Infinity", "-Infinity"])
def test_site_configuration_rejects_non_finite_values(client, value):
    response = client.put(
        "/api/site-config",
        content='{"site_limit_kw":' + value + '}',
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 422
    assert "input" not in response.json()["detail"][0]


def test_ev_charging_request_fields_are_persisted(client):
    created = client.post("/api/evs", json={
        "name": "APT-CUSTOM-01",
        "battery_capacity_kwh": 60,
        "max_power_kw": 7.2,
        "arrival_slot": 17,
        "departure_slot": 24,
        "required_energy_kwh": 18,
        "priority": 1.5,
    })
    assert created.status_code == 201
    record = created.json()
    assert record["arrival_slot"] == 17
    assert record["departure_slot"] == 24
    assert record["required_energy_kwh"] == 18
    assert record["priority"] == 1.5


def test_registered_scenario_uses_saved_evs_profile_and_site_config(client):
    client.post("/api/evs", json={
        "name": "APT-CUSTOM-02",
        "battery_capacity_kwh": 50,
        "max_power_kw": 7.2,
        "arrival_slot": 0,
        "departure_slot": 3,
        "required_energy_kwh": 2,
        "priority": 2,
    })
    client.post("/api/load-profile", json={"building_load_kw": [20, 25, 30]})
    client.put("/api/site-config", json={"site_limit_kw": 40, "slot_minutes": 15})

    response = client.get("/api/simulation/registered-scenario")
    assert response.status_code == 200
    scenario = response.json()
    assert scenario["site_limit_kw"] == 40
    assert scenario["building_load_kw"] == [20, 25, 30]
    assert scenario["evs"][0]["id"] == "APT-CUSTOM-02"
    assert scenario["evs"][0]["required_energy_kwh"] == 2
    assert scenario["slot_minutes"] == 15
    optimized = client.post("/api/simulation/run", json=scenario)
    assert optimized.status_code == 200
    assert optimized.json()["metrics"]["coordinated_peak_kw"] <= 40 + 1e-6


def test_registered_scenario_requires_ev_and_load_profile(client):
    response = client.get("/api/simulation/registered-scenario")
    assert response.status_code == 409


def test_registered_scenario_soft_mode_reports_readiness_without_error(client):
    response = client.get("/api/simulation/registered-scenario?soft=true")
    assert response.status_code == 200
    assert response.json()["ready"] is False
    assert "Register at least one EV" in response.json()["message"]


def test_sample_site_makes_registered_scenario_ready(client):
    loaded = client.post("/api/site/sample")
    assert loaded.status_code == 200
    assert loaded.json()["evs"] == 6
    scenario = client.get("/api/simulation/registered-scenario?soft=true").json()
    assert scenario["ready"] is True
    assert len(scenario["building_load_kw"]) == 24
    assert {ev["id"] for ev in scenario["evs"]} >= {"APT-01", "ITPARK-01"}
    assert client.post("/api/site/sample").status_code == 200
    assert len(client.get("/api/evs").json()) == 6


def test_ev_name_must_be_unique(client):
    payload = {"name": "APT-DUP", "battery_capacity_kwh": 50, "max_power_kw": 7.2}
    assert client.post("/api/evs", json=payload).status_code == 201
    assert client.post("/api/evs", json=payload).status_code == 409


def test_ev_request_must_fit_battery_and_valid_window(client):
    too_much_energy = client.post("/api/evs", json={
        "name": "APT-INVALID-ENERGY",
        "battery_capacity_kwh": 40,
        "max_power_kw": 7.2,
        "required_energy_kwh": 45,
    })
    invalid_window = client.post("/api/evs", json={
        "name": "APT-INVALID-WINDOW",
        "battery_capacity_kwh": 40,
        "max_power_kw": 7.2,
        "arrival_slot": 10,
        "departure_slot": 10,
    })
    assert too_much_energy.status_code == 422
    assert invalid_window.status_code == 422


def test_load_profile_rejects_ev_window_outside_proposed_horizon(client):
    client.post("/api/evs", json={
        "name": "APT-LATE",
        "battery_capacity_kwh": 50,
        "max_power_kw": 7.2,
        "arrival_slot": 17,
        "departure_slot": 24,
        "required_energy_kwh": 10,
    })
    response = client.post("/api/load-profile", json={"building_load_kw": [10, 12, 14]})
    assert response.status_code == 409
    assert "APT-LATE" in response.json()["detail"]


def test_site_configuration_rejects_unsupported_slot_duration(client):
    response = client.put(
        "/api/site-config",
        json={"site_limit_kw": 100, "slot_minutes": 10},
    )
    assert response.status_code == 422


def test_ev_update_persists_all_charging_fields(client):
    created = client.post("/api/evs", json={
        "name": "APT-EDIT-01", "battery_capacity_kwh": 60,
        "max_power_kw": 7.2, "arrival_slot": 1, "departure_slot": 8,
        "required_energy_kwh": 12, "priority": 1,
    })
    ev_id = created.json()["id"]
    updated = client.put(f"/api/evs/{ev_id}", json={
        "name": "APT-EDIT-01", "battery_capacity_kwh": 75,
        "max_power_kw": 11, "arrival_slot": 2, "departure_slot": 10,
        "required_energy_kwh": 20, "priority": 2.5,
    })
    assert updated.status_code == 200
    assert updated.json()["battery_capacity_kwh"] == 75
    assert updated.json()["max_power_kw"] == 11
    assert updated.json()["arrival_slot"] == 2
    assert updated.json()["departure_slot"] == 10
    assert updated.json()["required_energy_kwh"] == 20
    assert updated.json()["priority"] == 2.5
    assert client.get("/api/evs").json()[0]["required_energy_kwh"] == 20


def test_ev_update_rejects_duplicate_name_and_missing_id(client):
    first = client.post("/api/evs", json={
        "name": "APT-EDIT-A", "battery_capacity_kwh": 40, "max_power_kw": 7.2,
    }).json()
    client.post("/api/evs", json={
        "name": "APT-EDIT-B", "battery_capacity_kwh": 40, "max_power_kw": 7.2,
    })
    payload = {
        "name": "APT-EDIT-B", "battery_capacity_kwh": 40,
        "max_power_kw": 7.2, "arrival_slot": 0,
        "departure_slot": 4, "required_energy_kwh": 5, "priority": 1,
    }
    assert client.put(f"/api/evs/{first['id']}", json=payload).status_code == 409
    assert client.put("/api/evs/99999", json=payload).status_code == 404


def test_ev_update_rejects_invalid_charging_request(client):
    created = client.post("/api/evs", json={
        "name": "APT-EDIT-INVALID", "battery_capacity_kwh": 40, "max_power_kw": 7.2,
    }).json()
    invalid = {
        "name": "APT-EDIT-INVALID", "battery_capacity_kwh": 20,
        "max_power_kw": 7.2, "arrival_slot": 5,
        "departure_slot": 4, "required_energy_kwh": 25, "priority": 1,
    }
    assert client.put(f"/api/evs/{created['id']}", json=invalid).status_code == 422


def test_load_profile_cannot_be_shortened_past_registered_ev_departure(client):
    saved = client.post("/api/load-profile", json={
        "building_load_kw": [10, 12, 14, 16, 18, 20],
    })
    assert saved.status_code == 200
    ev = client.post("/api/evs", json={
        "name": "APT-PROFILE-GUARD",
        "battery_capacity_kwh": 50,
        "max_power_kw": 7.2,
        "arrival_slot": 1,
        "departure_slot": 5,
        "required_energy_kwh": 10,
    })
    assert ev.status_code == 201

    rejected = client.post("/api/load-profile", json={
        "building_load_kw": [30, 32, 34, 36],
    })
    assert rejected.status_code == 409
    assert "APT-PROFILE-GUARD" in rejected.json()["detail"]
    assert "departure slot 5" in rejected.json()["detail"]

    preserved = client.get("/api/load-profile").json()
    assert [point["building_load_kw"] for point in preserved] == [10, 12, 14, 16, 18, 20]


def test_simulation_runs_are_persisted_and_retrievable(client):
    scenario = client.get("/api/demo/scenario").json()
    run = client.post("/api/simulation/run", json=scenario)
    assert run.status_code == 200
    run_data = run.json()
    assert run_data["history_id"] > 0
    history = client.get("/api/simulation/history").json()
    assert len(history) == 1
    assert history[0]["id"] == run_data["history_id"]
    assert history[0]["ev_count"] == len(scenario["evs"])
    detail = client.get(f"/api/simulation/history/{run_data['history_id']}")
    assert detail.status_code == 200
    assert detail.json()["result"]["status"] == run_data["status"]


def test_simulation_history_not_found_and_delete(client):
    assert client.get("/api/simulation/history/999").status_code == 404
    scenario = client.get("/api/demo/scenario").json()
    run = client.post("/api/simulation/run", json=scenario).json()
    run_id = run["history_id"]
    assert client.delete(f"/api/simulation/history/{run_id}").status_code == 200
    assert client.get(f"/api/simulation/history/{run_id}").status_code == 404


def test_simulation_history_limit_validation(client):
    assert client.get("/api/simulation/history?limit=0").status_code == 422
    assert client.get("/api/simulation/history?limit=101").status_code == 422



def test_schema_migration_versions_are_recorded(client):
    with engine.connect() as connection:
        versions = set(connection.execute(
            text("SELECT version FROM schema_migrations")
        ).scalars().all())
    assert {1, 2, 3, 4, 5, 6, 7, 8, 9, 10}.issubset(versions)


def test_schema_migrations_repair_legacy_columns_and_are_idempotent(client):
    # Recreate a representative pre-migration schema, then apply the runner twice.
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE evs DROP COLUMN IF EXISTS arrival_slot"))
        connection.execute(text("ALTER TABLE evs DROP COLUMN IF EXISTS departure_slot"))
        connection.execute(text("ALTER TABLE evs DROP COLUMN IF EXISTS required_energy_kwh"))
        connection.execute(text("ALTER TABLE evs DROP COLUMN IF EXISTS priority"))
        connection.execute(text("ALTER TABLE site_config DROP COLUMN IF EXISTS slot_minutes"))
        connection.execute(text("ALTER TABLE simulation_runs DROP COLUMN IF EXISTS data_provenance"))
        connection.execute(text("DROP INDEX IF EXISTS ix_simulation_runs_created_at_id"))
        connection.execute(text("DROP INDEX IF EXISTS ix_telemetry_readings_device_time"))
        connection.execute(text("DROP INDEX IF EXISTS uq_telemetry_device_boot_sequence"))
        connection.execute(text("ALTER TABLE telemetry_readings DROP COLUMN IF EXISTS boot_id"))
        connection.execute(text("DROP INDEX IF EXISTS ix_telemetry_readings_received_at"))
        connection.execute(text("ALTER TABLE telemetry_readings DROP COLUMN IF EXISTS received_at"))
        connection.execute(text("ALTER TABLE operational_events DROP COLUMN IF EXISTS actor"))
        connection.execute(text("DELETE FROM schema_migrations"))

    # Two application replicas starting together must not race on migration rows.
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda _: run_schema_migrations(engine), range(2)))
    run_schema_migrations(engine)

    with engine.connect() as connection:
        columns = {
            (row.table_name, row.column_name)
            for row in connection.execute(text(
                "SELECT table_name, column_name FROM information_schema.columns "
                "WHERE table_schema = current_schema()"
            ))
        }
        versions = set(connection.execute(
            text("SELECT version FROM schema_migrations")
        ).scalars().all())
        indexes = set(connection.execute(text(
            "SELECT indexname FROM pg_indexes WHERE schemaname = current_schema()"
        )).scalars().all())

    assert {
        ("evs", "arrival_slot"), ("evs", "departure_slot"),
        ("evs", "required_energy_kwh"), ("evs", "priority"),
        ("site_config", "slot_minutes"),
        ("simulation_runs", "data_provenance"),
        ("telemetry_readings", "boot_id"),
        ("telemetry_readings", "received_at"),
        ("operational_events", "actor"),
        ("demo_login_rate_limits", "client_key"),
        ("demo_login_rate_limits", "window_id"),
        ("research_experiments", "name"),
        ("research_experiments", "source_run_ids_json"),
        ("research_experiments", "metrics_json"),
        ("energy_sensitivity_experiments", "name"),
        ("energy_sensitivity_experiments", "input_json"),
        ("energy_sensitivity_experiments", "result_json"),
    }.issubset(columns)
    assert versions == {1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12}
    assert "ix_simulation_runs_created_at_id" in indexes
    assert "ix_telemetry_readings_device_time" in indexes
    assert "uq_telemetry_device_boot_sequence" in indexes
    assert "ix_telemetry_readings_received_at" in indexes
    assert "ix_demo_login_rate_limits_window" in indexes
    assert "ix_research_experiments_created_at" in indexes
    assert "ix_energy_sensitivity_experiments_created_at" in indexes


def test_history_max_record_retention_keeps_newest_run(client, monkeypatch):
    monkeypatch.setattr(main_module, "HISTORY_MAX_RECORDS", 1)
    scenario = client.get("/api/demo/scenario").json()
    first = client.post("/api/simulation/run", json=scenario).json()
    second = client.post("/api/simulation/run", json=scenario).json()

    records = client.get("/api/simulation/history?limit=100").json()
    assert [row["id"] for row in records] == [second["history_id"]]
    assert client.get(f"/api/simulation/history/{first['history_id']}").status_code == 404


def test_history_age_retention_removes_expired_runs(client, monkeypatch):
    monkeypatch.setattr(main_module, "HISTORY_RETENTION_DAYS", 1)
    scenario = client.get("/api/demo/scenario").json()
    first = client.post("/api/simulation/run", json=scenario).json()

    with SessionLocal() as db:
        old_record = db.get(SimulationRun, first["history_id"])
        old_record.created_at = datetime.now(timezone.utc) - timedelta(days=10)
        db.commit()

    second = client.post("/api/simulation/run", json=scenario).json()
    records = client.get("/api/simulation/history?limit=100").json()
    assert [row["id"] for row in records] == [second["history_id"]]
    assert client.get(f"/api/simulation/history/{first['history_id']}").status_code == 404


def test_simulation_provenance_is_returned_and_persisted(client):
    scenario = client.get("/api/demo/scenario").json()
    scenario["data_provenance"] = "synthetic_demo"
    response = client.post("/api/simulation/run", json=scenario)
    assert response.status_code == 200
    run = response.json()
    assert run["data_provenance"] == "synthetic_demo"
    history = client.get("/api/simulation/history").json()
    assert history[0]["data_provenance"] == "synthetic_demo"
    detail = client.get(f"/api/simulation/history/{run['history_id']}").json()
    assert detail["data_provenance"] == "synthetic_demo"


def test_notification_history_persists_operational_events(client):
    from app.models import OperationalEvent
    with SessionLocal() as db:
        db.add(OperationalEvent(
            event_type="telemetry_stale",
            severity="warning",
            status="delivery_failed",
            source="telemetry_monitor",
            subject="MegaVolt telemetry stale: TEST-METER",
            message="No recent server-received telemetry.",
        ))
        db.commit()

    response = client.get("/api/notifications/history?limit=10")
    assert response.status_code == 200
    events = response.json()
    assert len(events) == 1
    assert events[0]["event_type"] == "telemetry_stale"
    assert events[0]["status"] == "delivery_failed"
    assert events[0]["subject"].endswith("TEST-METER")


def test_api_mutations_are_audited_without_storing_request_payloads(client):
    created = client.post("/api/evs", json={
        "name": "AUDIT-EV-01",
        "battery_capacity_kwh": 50,
        "max_power_kw": 7.2,
    })
    assert created.status_code == 201

    response = client.get("/api/audit/events?limit=10")
    assert response.status_code == 200
    events = response.json()
    assert len(events) == 1
    assert events[0]["event_type"] == "api_mutation"
    assert events[0]["actor"] == "authentication-disabled"
    assert events[0]["subject"] == "POST /api/evs"
    assert "AUDIT-EV-01" not in events[0]["message"]
    assert "payloads are intentionally not stored" in events[0]["message"]


def test_audit_events_are_admin_only_when_authentication_enabled(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_VIEWER_USERNAME", "audit-viewer")
    monkeypatch.setenv("MEGAVOLT_VIEWER_PASSWORD", "audit-viewer-password")
    login = client.post("/api/auth/login", json={
        "username": "audit-viewer", "password": "audit-viewer-password",
    })
    token = login.json()["access_token"]
    response = client.get("/api/audit/events", headers={
        "Authorization": f"Bearer {token}",
    })
    assert response.status_code == 403


def test_ai_assistant_reports_unconfigured_and_rejects_chat_without_key(client, monkeypatch):
    monkeypatch.setattr(main_module, "AI_API_KEY", "")
    status = client.get("/api/assistant/status")
    assert status.status_code == 200
    assert status.json()["available"] is False
    response = client.post("/api/assistant/chat", json={"message": "Explain the optimizer"})
    assert response.status_code == 503
    assert "AI_API_KEY" in response.json()["detail"]


def test_ai_assistant_chat_validates_message_length(client):
    response = client.post("/api/assistant/chat", json={"message": " "})
    assert response.status_code == 422
    too_long = client.post("/api/assistant/chat", json={"message": "x" * 2001})
    assert too_long.status_code == 422


def test_operations_health_reports_optional_integrations(client):
    response = client.get("/api/operations/health")
    assert response.status_code == 200
    payload = response.json()
    assert payload["components"]["api"] == "healthy"
    assert payload["components"]["database"] == "healthy"
    assert payload["components"]["mqtt"] in {"disabled", "connected", "disconnected"}
    assert "ai_assistant" in payload["components"]


def test_ai_simulation_analysis_requires_provider_key(client, monkeypatch):
    monkeypatch.setattr(main_module, "AI_API_KEY", "")
    response = client.post("/api/assistant/simulation/999/analysis", json={})
    assert response.status_code == 503
    assert "AI_API_KEY" in response.json()["detail"]


def test_ai_simulation_analysis_returns_not_found_for_missing_run(client, monkeypatch):
    monkeypatch.setattr(main_module, "AI_API_KEY", "test-provider-key")
    response = client.post("/api/assistant/simulation/999999/analysis", json={})
    assert response.status_code == 404
    assert response.json()["detail"] == "Simulation run not found."


def test_load_forecast_requires_at_least_twelve_ordered_slots(client):
    saved = client.post("/api/load-profile", json={"building_load_kw": [10, 12, 11, 13]})
    assert saved.status_code == 200
    response = client.get("/api/analytics/load-forecast?horizon=4")
    assert response.status_code == 422
    assert "At least 12" in response.json()["detail"]


def test_load_forecast_uses_chronological_holdout_and_returns_baseline(client):
    values = [20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35]
    saved = client.post("/api/load-profile", json={"building_load_kw": values})
    assert saved.status_code == 200
    response = client.get("/api/analytics/load-forecast?horizon=3")
    assert response.status_code == 200
    payload = response.json()
    assert payload["method"] == "linear_trend"
    assert payload["backtest"]["chronology"] == "train_on_earlier_slots_test_on_final_20_percent"
    assert payload["training_slots"] == 12
    assert payload["holdout_slots"] == 4
    assert len(payload["forecast_kw"]) == 3
    assert len(payload["persistence_baseline_forecast_kw"]) == 3
    assert "rmse_kw" in payload["backtest"]["linear_trend"]
    assert "rmse_kw" in payload["backtest"]["persistence_baseline"]


def test_load_forecast_rejects_invalid_horizon(client):
    response = client.get("/api/analytics/load-forecast?horizon=25")
    assert response.status_code == 422


def test_simulation_api_passes_solar_and_tariff_assumptions_to_optimizer(client):
    response = client.post("/api/simulation/run", json={
        "site_limit_kw": 1,
        "slot_minutes": 60,
        "building_load_kw": [4, 4],
        "solar_generation_kw": [6, 5],
        "tariff_per_kwh": [10, 1],
        "evs": [{
            "id": "EV-API-SOLAR",
            "arrival_slot": 0,
            "departure_slot": 2,
            "required_energy_kwh": 4,
            "max_power_kw": 2,
            "priority": 1
        }]
    })

    assert response.status_code == 200, response.text
    result = response.json()
    assert result["solar_generation_kw"] == [6, 5]
    assert result["tariff_per_kwh"] == [10, 1]
    assert max(result["coordinated_grid_import_kw"]) <= 1.000001
    assert result["metrics"]["estimated_ev_charging_cost"] is not None


def test_simulation_api_rejects_misaligned_energy_assumption_profiles(client):
    response = client.post("/api/simulation/run", json={
        "site_limit_kw": 10,
        "slot_minutes": 60,
        "building_load_kw": [1, 2],
        "solar_generation_kw": [1],
        "evs": []
    })
    assert response.status_code == 422


def test_simulation_persists_reproducibility_manifest_and_exposes_it(client, monkeypatch):
    monkeypatch.setenv("GIT_COMMIT_SHA", "a" * 40)
    response = client.post("/api/simulation/run", json={
        "site_limit_kw": 8,
        "slot_minutes": 60,
        "building_load_kw": [2, 2],
        "evs": [{
            "id": "EV-REPLAY",
            "arrival_slot": 0,
            "departure_slot": 2,
            "required_energy_kwh": 1,
            "max_power_kw": 1,
            "priority": 1,
        }],
        "data_provenance": "user_supplied_unverified",
    })
    assert response.status_code == 200
    run_id = response.json()["history_id"]
    manifest = response.json()["reproducibility_manifest"]
    assert manifest["schema"] == "megavolt.solver-replay-manifest.v1"
    assert manifest["input_snapshot"]["evs"][0]["id"] == "EV-REPLAY"
    assert len(manifest["input_snapshot_sha256"]) == 64
    assert manifest["solver_configuration"]["random_seed"] == 0
    assert manifest["runtime"]["python_version"]
    assert manifest["runtime"]["source_commit_sha"] == "a" * 40
    assert len(manifest["runtime"]["dependency_spec_sha256"]) == 64
    assert manifest["runtime"]["resolved_packages"]["ortools"]
    assert "container_image_digest" in manifest["runtime"]
    assert manifest["replay_ready"] is False

    detail = client.get(f"/api/energy/history/{run_id}/reproducibility")
    assert detail.status_code == 200
    assert detail.json()["status"] == "captured_inputs_environment_incomplete"
    assert detail.json()["manifest"]["input_snapshot_sha256"] == manifest["input_snapshot_sha256"]


def test_legacy_simulation_reproducibility_endpoint_reports_missing_manifest(client):
    with SessionLocal() as db:
        row = SimulationRun(
            simulation_type="legacy",
            data_provenance="unspecified",
            solver_status="OPTIMAL",
            site_limit_kw=10,
            slot_minutes=60,
            ev_count=0,
            metrics_json={},
            result_json={},
        )
        db.add(row)
        db.commit()
        run_id = row.id
    response = client.get(f"/api/energy/history/{run_id}/reproducibility")
    assert response.status_code == 200
    assert response.json()["status"] == "legacy_metadata_unavailable"
    assert response.json()["replay_ready"] is False
