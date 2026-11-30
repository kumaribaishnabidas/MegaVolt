from concurrent.futures import ThreadPoolExecutor

import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from sqlalchemy import text
import main as main_module
from app.database import Base, engine, SessionLocal
from app.models import SimulationRun, EV, AuditLedgerEntry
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

def test_health_and_database_readiness(client):
    assert client.get("/health").json()["status"] == "ok"
    assert client.get("/health/ready").json()["database"] == "connected"

def test_ev_creation_rolls_back_when_audit_append_fails(client, monkeypatch):
    def fail_audit(*args, **kwargs):
        raise RuntimeError("simulated audit append failure")

    monkeypatch.setattr(main_module, "append_audit_event", fail_audit)
    with TestClient(app, raise_server_exceptions=False) as failing_client:
        response = failing_client.post("/api/evs", json={
            "name": "ROLLBACK-TEST-EV", "battery_capacity_kwh": 50,
            "max_power_kw": 7.2, "arrival_slot": 0, "departure_slot": 8,
            "required_energy_kwh": 10, "priority": 1,
        })
    assert response.status_code == 500
    with SessionLocal() as db:
        assert db.query(EV).filter(EV.name == "ROLLBACK-TEST-EV").count() == 0
        assert db.query(AuditLedgerEntry).filter(AuditLedgerEntry.event_type == "ev.created").count() == 0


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


def test_simulation_and_history_delete_are_transactionally_audited(client):
    scenario = client.get("/api/demo/scenario").json()
    run = client.post("/api/simulation/run", json=scenario)
    assert run.status_code == 200
    run_id = run.json()["history_id"]

    ledger = client.get("/api/audit/ledger?scope_key=__global__&limit=20").json()["items"]
    created = [event for event in ledger if event["event_type"] == "simulation.completed"]
    assert len(created) == 1
    assert created[0]["entity_id"] == str(run_id)
    assert created[0]["metadata"] == {
        "solver_status": run.json()["status"],
        "data_provenance": run.json()["data_provenance"],
        "ev_count": len(scenario["evs"]),
    }

    deleted = client.delete(f"/api/simulation/history/{run_id}")
    assert deleted.status_code == 200
    assert client.get(f"/api/simulation/history/{run_id}").status_code == 404

    ledger = client.get("/api/audit/ledger?scope_key=__global__&limit=20").json()["items"]
    deletion = [event for event in ledger if event["event_type"] == "simulation.history_deleted"]
    assert len(deletion) == 1
    assert deletion[0]["entity_id"] == str(run_id)
    assert deletion[0]["metadata"] == {
        "solver_status": run.json()["status"],
        "data_provenance": run.json()["data_provenance"],
    }
    assert client.get("/api/audit/verify?scope_key=__global__").json()["valid"] is True


def test_failed_simulation_does_not_append_transactional_ledger_event(client, monkeypatch):
    def fail_optimizer(*args, **kwargs):
        raise ValueError("test-only failure")

    monkeypatch.setattr(main_module, "optimize_schedule", fail_optimizer)
    scenario = client.get("/api/demo/scenario").json()
    response = client.post("/api/simulation/run", json=scenario)
    assert response.status_code == 422
    ledger = client.get("/api/audit/ledger?scope_key=__global__&limit=20").json()["items"]
    assert not [event for event in ledger if event["event_type"] == "simulation.completed"]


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
    assert {1, 2, 3, 4, 5, 6, 7, 8}.issubset(versions)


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
    }.issubset(columns)
    assert versions == {1, 2, 3, 4, 5, 6, 7, 8, 9}
    assert "ix_simulation_runs_created_at_id" in indexes
    assert "ix_telemetry_readings_device_time" in indexes
    assert "uq_telemetry_device_boot_sequence" in indexes
    assert "ix_telemetry_readings_received_at" in indexes


def test_history_max_record_retention_keeps_newest_run(client, monkeypatch):
    monkeypatch.setattr(main_module, "HISTORY_MAX_RECORDS", 1)
    scenario = client.get("/api/demo/scenario").json()
    first = client.post("/api/simulation/run", json=scenario).json()
    second = client.post("/api/simulation/run", json=scenario).json()

    records = client.get("/api/simulation/history?limit=100").json()
    assert [row["id"] for row in records] == [second["history_id"]]
    assert client.get(f"/api/simulation/history/{first['history_id']}").status_code == 404
    ledger = client.get("/api/audit/ledger?scope_key=__global__&limit=20").json()["items"]
    pruning = [event for event in ledger if event["event_type"] == "simulation.history_pruned"]
    assert len(pruning) == 1
    assert pruning[0]["metadata"] == {"pruned_count": 1, "retention_days": 0, "max_records": 1}
    assert client.get("/api/audit/verify?scope_key=__global__").json()["valid"] is True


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

    # EV mutations are now audited inside their domain transaction, rather than
    # by the legacy post-response operational-event middleware.
    response = client.get("/api/audit/ledger?scope_key=__global__&limit=10")
    assert response.status_code == 200
    ledger = response.json()
    events = ledger["items"]
    assert len(events) == 1
    assert events[0]["event_type"] == "ev.created"
    assert events[0]["actor_principal"] == "authentication-disabled"
    assert events[0]["entity_type"] == "ev"
    # Metadata uses a minimal allowlist; identifying EV name is recorded, but\n    # full request payload fields are intentionally excluded.\n    assert events[0]["metadata"] == {"name": "AUDIT-EV-01"}\n    assert "battery_capacity_kwh" not in str(events[0]["metadata"])\n    assert "max_power_kw" not in str(events[0]["metadata"])
    verified = client.get("/api/audit/verify?scope_key=__global__")
    assert verified.status_code == 200
    assert verified.json()["valid"] is True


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
