import json
import asyncio
import pytest
from datetime import datetime, timedelta, timezone
from fastapi.testclient import TestClient
from pydantic import ValidationError
from unittest.mock import AsyncMock

from app.database import Base, engine, SessionLocal
from app.models import TelemetryReading
import main as main_module
from app.schemas import TelemetryMessage
from app.telemetry import persist_telemetry_message
from app.migrations import run_schema_migrations
from main import app, _format_telemetry_sse, _read_telemetry_payloads, telemetry_stream


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    run_schema_migrations(engine)
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def test_telemetry_message_accepts_site_meter_power():
    message = TelemetryMessage.model_validate({
        "device_id": "site-meter-01",
        "device_type": "site_meter",
        "power_kw": 18.4,
        "sequence": 12,
    })
    assert message.power_kw == pytest.approx(18.4)
    assert message.sequence == 12


def test_telemetry_message_rejects_empty_measurements_and_invalid_values():
    with pytest.raises(ValidationError):
        TelemetryMessage.model_validate({
            "device_id": "meter-01",
            "device_type": "site_meter",
        })
    with pytest.raises(ValidationError):
        TelemetryMessage.model_validate({
            "device_id": "meter-01",
            "device_type": "site_meter",
            "power_kw": float("nan"),
        })
    with pytest.raises(ValidationError):
        TelemetryMessage.model_validate({
            "device_id": "charger-01",
            "device_type": "charger",
            "charger_state": "energized",
        })



def test_telemetry_duplicate_sequence_is_idempotent_within_boot_session(client):
    payload = {
        "device_id": "site-meter-dedupe",
        "device_type": "site_meter",
        "boot_id": "boot-a",
        "sequence": 7,
        "power_kw": 12.5,
    }
    with SessionLocal() as db:
        first = persist_telemetry_message(db, payload)
        duplicate = persist_telemetry_message(db, {**payload, "power_kw": 99.0})
        assert duplicate.id == first.id
        assert duplicate.power_kw == pytest.approx(12.5)

    with SessionLocal() as db:
        rows = db.query(TelemetryReading).filter_by(
            device_id="site-meter-dedupe"
        ).all()
        assert len(rows) == 1


def test_telemetry_sequence_can_restart_with_a_new_boot_id(client):
    base = {
        "device_id": "site-meter-reboot",
        "device_type": "site_meter",
        "sequence": 0,
        "power_kw": 10.0,
    }
    with SessionLocal() as db:
        first = persist_telemetry_message(db, {**base, "boot_id": "boot-a"})
        second = persist_telemetry_message(db, {**base, "boot_id": "boot-b"})
        assert second.id != first.id

    with SessionLocal() as db:
        rows = db.query(TelemetryReading).filter_by(
            device_id="site-meter-reboot"
        ).all()
        assert len(rows) == 2


def test_telemetry_payload_is_persisted_with_receive_timestamp(client):
    with SessionLocal() as db:
        row = persist_telemetry_message(db, {
            "device_id": "site-meter-test",
            "device_type": "site_meter",
            "power_kw": 12.75,
            "sequence": 4,
        })
        assert row.id is not None
        assert row.stream_sequence is not None
        assert row.power_kw == pytest.approx(12.75)
        assert row.measured_at.tzinfo is not None

    with SessionLocal() as db:
        stored = db.query(TelemetryReading).filter_by(device_id="site-meter-test").one()
        assert stored.payload_json["sequence"] == 4


def test_telemetry_readings_api_returns_recent_rows_and_status(client):
    response = client.get("/api/telemetry/readings")
    assert response.status_code == 200
    assert response.json() == []
    status = client.get("/api/telemetry/status")
    assert status.status_code == 200
    assert "enabled" in status.json()
    assert "connected" in status.json()
    devices = client.get("/api/telemetry/devices")
    assert devices.status_code == 200
    assert devices.json() == []


def test_telemetry_api_exposes_persisted_reading(client):
    with SessionLocal() as db:
        persist_telemetry_message(db, {
            "device_id": "site-meter-api-test",
            "device_type": "site_meter",
            "boot_id": "api-test-session",
            "sequence": 3,
            "power_kw": 9.25,
        })
    response = client.get("/api/telemetry/readings?limit=10")
    assert response.status_code == 200
    assert response.json()[0]["device_id"] == "site-meter-api-test"
    assert response.json()[0]["power_kw"] == pytest.approx(9.25)
    assert response.json()[0]["stream_sequence"] is not None
    assert response.json()[0]["boot_id"] == "api-test-session"
    assert response.json()[0]["sequence"] == 3
    assert response.json()[0]["received_at"]
    devices = client.get("/api/telemetry/devices")
    assert devices.status_code == 200
    assert len(devices.json()) == 1
    assert devices.json()[0]["freshness"] == "fresh"
    assert devices.json()[0]["device_id"] == "site-meter-api-test"
    assert devices.json()[0]["latest_stream_sequence"] is not None


def test_device_freshness_uses_server_receive_time_not_device_measurement_time(client, monkeypatch):
    monkeypatch.setattr(main_module, "TELEMETRY_STALE_AFTER_SECONDS", 120)
    with SessionLocal() as db:
        persist_telemetry_message(db, {
            "device_id": "fresh-meter", "device_type": "site_meter",
            "measured_at": datetime.now(timezone.utc) - timedelta(days=2),
            "power_kw": 4.2,
        })
        stale = persist_telemetry_message(db, {
            "device_id": "stale-meter", "device_type": "site_meter",
            "power_kw": 5.1,
        })
        stale.received_at = datetime.now(timezone.utc) - timedelta(seconds=180)
        db.commit()

    devices = {row["device_id"]: row for row in client.get("/api/telemetry/devices").json()}
    assert devices["fresh-meter"]["freshness"] == "fresh"
    assert devices["fresh-meter"]["age_seconds"] < 120
    assert devices["stale-meter"]["freshness"] == "stale"
    assert devices["stale-meter"]["age_seconds"] >= 120


def test_telemetry_stream_reads_new_rows_after_cursor_in_id_order(client):
    with SessionLocal() as db:
        first = persist_telemetry_message(db, {
            "device_id": "stream-meter-a", "device_type": "site_meter", "power_kw": 4.0,
        })
        second = persist_telemetry_message(db, {
            "device_id": "stream-meter-b", "device_type": "site_meter", "power_kw": 5.0,
        })
        first_sequence = first.stream_sequence
        second_sequence = second.stream_sequence

    events = _read_telemetry_payloads(first_sequence)
    assert [event["stream_sequence"] for event in events] == [second_sequence]
    assert second_sequence > first_sequence
    assert events[0]["device_id"] == "stream-meter-b"
    assert events[0]["power_kw"] == pytest.approx(5.0)


def test_telemetry_sse_event_has_id_event_and_json_data():
    payload = {"id": 42, "stream_sequence": 99, "device_id": "meter-42", "power_kw": 7.5}
    event = _format_telemetry_sse(payload)

    assert event.startswith("id: 99\nevent: telemetry\ndata: ")
    data = event.split("data: ", 1)[1].strip()
    assert json.loads(data) == payload


def test_telemetry_stream_endpoint_emits_reading_and_cursor(client):
    with SessionLocal() as db:
        reading = persist_telemetry_message(db, {
            "device_id": "stream-endpoint-meter", "device_type": "site_meter", "power_kw": 6.5,
        })
        sequence = reading.stream_sequence

    request = type("RequestStub", (), {"is_disconnected": AsyncMock(side_effect=[False, True])})()
    response = asyncio.run(telemetry_stream(request, after_sequence=sequence - 1))

    async def collect():
        return "".join([chunk async for chunk in response.body_iterator])

    body = asyncio.run(collect())
    assert f"id: {sequence}\nevent: telemetry\n" in body
    assert '"device_id":"stream-endpoint-meter"' in body


def test_telemetry_stream_requires_authentication_when_auth_is_enabled(client, monkeypatch):
    monkeypatch.setattr(main_module, "auth_enabled", lambda: True)
    monkeypatch.setattr(main_module, "verify_token", lambda token: None)

    response = client.get("/api/telemetry/stream")

    assert response.status_code == 401
