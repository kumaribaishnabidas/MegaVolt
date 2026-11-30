from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

import main as main_module
from app.audit import (
    GENESIS_HASH,
    append_audit_event,
    calculate_entry_hash,
    verify_scope,
)
from app.database import Base, SessionLocal, engine
from app.migrations import run_schema_migrations
from app.models import AuditLedgerEntry
from main import app


@pytest.fixture()
def audit_database():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    run_schema_migrations(engine)
    yield
    Base.metadata.drop_all(bind=engine)


def test_append_creates_genesis_and_links_sequential_events(audit_database):
    with SessionLocal() as db:
        first = append_audit_event(
            db,
            event_type="site.config_updated",
            actor_principal="configured-admin",
            metadata={"changed_fields": ["site_limit_kw"]},
        )
        second = append_audit_event(
            db,
            event_type="optimization.completed",
            actor_principal="configured-admin",
            metadata={"run_id": 12},
        )
        db.commit()

        assert first.sequence_number == 1
        assert first.previous_hash == GENESIS_HASH
        assert first.current_hash == calculate_entry_hash(first)
        assert second.sequence_number == 2
        assert second.previous_hash == first.current_hash
        assert second.current_hash == calculate_entry_hash(second)

        result = verify_scope(db)
        assert result["valid"] is True
        assert result["checked_records"] == 2


def test_concurrent_appends_are_serialized_per_scope(audit_database):
    scope_key = "org:test-concurrency"

    def append_one(index: int):
        with SessionLocal() as db:
            entry = append_audit_event(
                db,
                scope_key=scope_key,
                event_type="optimization.completed",
                actor_principal=f"operator-{index}",
                metadata={"index": index},
            )
            db.commit()
            return entry.sequence_number

    with ThreadPoolExecutor(max_workers=8) as pool:
        sequences = list(pool.map(append_one, range(24)))

    with SessionLocal() as db:
        rows = (
            db.query(AuditLedgerEntry)
            .filter(AuditLedgerEntry.scope_key == scope_key)
            .order_by(AuditLedgerEntry.sequence_number)
            .all()
        )
        result = verify_scope(db, scope_key=scope_key)

    assert sorted(sequences) == list(range(1, 25))
    assert [row.sequence_number for row in rows] == list(range(1, 25))
    assert result["valid"] is True
    assert result["checked_records"] == 24


def test_verification_detects_tampered_metadata(audit_database):
    with SessionLocal() as db:
        entry = append_audit_event(
            db,
            event_type="report.generated",
            metadata={"format": "json"},
        )
        db.commit()
        event_id = entry.event_id

        db.execute(
            text("UPDATE audit_ledger SET metadata_json = '{\"format\":\"csv\"}' WHERE event_id = :event_id"),
            {"event_id": event_id},
        )
        db.commit()

        result = verify_scope(db)

    assert result["valid"] is False
    assert result["failure_type"] == "current_hash_mismatch"
    assert result["first_invalid_sequence"] == 1


def test_verification_detects_middle_record_deletion(audit_database):
    with SessionLocal() as db:
        append_audit_event(db, event_type="one")
        middle = append_audit_event(db, event_type="two")
        append_audit_event(db, event_type="three")
        db.commit()

        db.query(AuditLedgerEntry).filter(
            AuditLedgerEntry.event_id == middle.event_id
        ).delete(synchronize_session=False)
        db.commit()

        result = verify_scope(db)

    assert result["valid"] is False
    assert result["failure_type"] == "sequence_gap"
    assert result["first_invalid_sequence"] == 3


def test_audit_router_lists_and_verifies_when_authentication_disabled(audit_database):
    with SessionLocal() as db:
        append_audit_event(db, event_type="schedule.published")
        db.commit()

    with TestClient(app) as client:
        listing = client.get("/api/audit/ledger")
        verification = client.get("/api/audit/verify")

    assert listing.status_code == 200
    assert listing.json()["items"][0]["event_type"] == "schedule.published"
    assert verification.status_code == 200
    assert verification.json()["valid"] is True


def test_audit_router_requires_admin_when_authentication_enabled(audit_database, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_ADMIN_USERNAME", "audit-admin")
    monkeypatch.setenv("MEGAVOLT_ADMIN_PASSWORD", "audit-admin-password")
    monkeypatch.setenv("MEGAVOLT_VIEWER_USERNAME", "audit-viewer")
    monkeypatch.setenv("MEGAVOLT_VIEWER_PASSWORD", "audit-viewer-password")

    with TestClient(app) as client:
        viewer_login = client.post(
            "/api/auth/login",
            json={"username": "audit-viewer", "password": "audit-viewer-password"},
        )
        assert viewer_login.status_code == 200
        viewer_headers = {"Authorization": f"Bearer {viewer_login.json()['access_token']}"}
        assert client.get("/api/audit/verify", headers=viewer_headers).status_code == 403

        admin_login = client.post(
            "/api/auth/login",
            json={"username": "audit-admin", "password": "audit-admin-password"},
        )
        assert admin_login.status_code == 200
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}
        response = client.get("/api/audit/verify", headers=admin_headers)

    assert response.status_code == 200
    assert response.json()["valid"] is True

def test_bounded_verification_detects_tampered_predecessor(audit_database):
    with SessionLocal() as db:
        first = append_audit_event(db, event_type="first")
        second = append_audit_event(db, event_type="second")
        db.commit()
        db.execute(
            text("UPDATE audit_ledger SET metadata_json = :metadata WHERE event_id = :event_id"),
            {"metadata": '{"tampered":true}', "event_id": first.event_id},
        )
        db.commit()
        result = verify_scope(db, from_sequence=2, to_sequence=2)
    assert result["valid"] is False
    assert result["failure_type"] == "predecessor_hash_mismatch"


def test_bounded_verification_reports_empty_requested_range(audit_database):
    with SessionLocal() as db:
        result = verify_scope(db, from_sequence=1, to_sequence=1)
    assert result["valid"] is False
    assert result["failure_type"] == "sequence_gap"


def test_bounded_verification_detects_missing_trailing_sequence(audit_database):
    with SessionLocal() as db:
        append_audit_event(db, event_type="one")
        append_audit_event(db, event_type="two")
        db.commit()
        # Remove the final row, then ask to verify a range that expects it.
        db.query(AuditLedgerEntry).filter(AuditLedgerEntry.sequence_number == 2).delete()
        db.commit()
        result = verify_scope(db, from_sequence=1, to_sequence=2)
    assert result["valid"] is False
    assert result["failure_type"] == "sequence_gap"


def test_ev_mutation_is_recorded_in_domain_transaction(audit_database):
    with TestClient(app) as client:
        created = client.post(
            "/api/evs",
            json={
                "name": "Atomic test EV",
                "battery_capacity_kwh": 60,
                "max_power_kw": 7,
                "arrival_slot": 0,
                "departure_slot": 8,
                "required_energy_kwh": 12,
                "priority": 1,
            },
        )
        assert created.status_code == 201
        ev_id = created.json()["id"]
        deleted = client.delete(f"/api/evs/{ev_id}")
        assert deleted.status_code == 200
    with SessionLocal() as db:
        rows = db.query(AuditLedgerEntry).filter(
            AuditLedgerEntry.scope_key == "__global__"
        ).order_by(AuditLedgerEntry.sequence_number).all()
        result = verify_scope(db)
    assert [row.event_type for row in rows] == ["ev.created", "ev.deleted"]
    assert result["valid"] is True
    assert result["checked_records"] == 2
