"""Optional, receive-only MQTT telemetry ingestion for MegaVolt.

This module subscribes to telemetry topics only. It intentionally contains no
charger command publisher or electrical control path.
"""
import json
import logging
import os
from datetime import datetime, timezone

import paho.mqtt.client as mqtt
from sqlalchemy.exc import IntegrityError

from app.database import SessionLocal
from app.models import TelemetryReading, TelemetryStreamState
from app.schemas import TelemetryMessage

logger = logging.getLogger(__name__)

MQTT_ENABLED = os.getenv("MQTT_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}
MQTT_BROKER_HOST = os.getenv("MQTT_BROKER_HOST", "localhost")
MQTT_BROKER_PORT = int(os.getenv("MQTT_BROKER_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "megavolt/telemetry/#")
MQTT_CLIENT_ID = os.getenv("MQTT_CLIENT_ID", "megavolt-api")
MQTT_TLS = os.getenv("MQTT_TLS", "false").strip().lower() in {"1", "true", "yes", "on"}

mqtt_state = {
    "enabled": MQTT_ENABLED,
    "connected": False,
    "broker_host": MQTT_BROKER_HOST,
    "broker_port": MQTT_BROKER_PORT,
    "topic": MQTT_TOPIC,
    "last_message_at": None,
    "last_error": None,
}


def persist_telemetry_message(db, payload: dict) -> TelemetryReading:
    """Validate and persist one received telemetry payload."""
    message = TelemetryMessage.model_validate(payload)
    measured_at = message.measured_at or datetime.now(timezone.utc)
    if measured_at.tzinfo is None:
        measured_at = measured_at.replace(tzinfo=timezone.utc)

    record = TelemetryReading(
        device_id=message.device_id,
        device_type=message.device_type,
        measured_at=measured_at,
        received_at=datetime.now(timezone.utc),
        power_kw=message.power_kw,
        energy_kwh=message.energy_kwh,
        voltage_v=message.voltage_v,
        current_a=message.current_a,
        charger_state=message.charger_state,
        boot_id=message.boot_id,
        sequence=message.sequence,
        payload_json=message.model_dump(mode="json"),
    )
    if message.boot_id is not None and message.sequence is not None:
        existing = db.query(TelemetryReading).filter_by(
            device_id=message.device_id,
            boot_id=message.boot_id,
            sequence=message.sequence,
        ).one_or_none()
        if existing is not None:
            return existing
    try:
        stream_state = db.query(TelemetryStreamState).filter_by(id=1).with_for_update().one_or_none()
        if stream_state is None:
            stream_state = TelemetryStreamState(id=1, last_sequence=0)
            db.add(stream_state)
            db.flush()
        stream_state.last_sequence += 1
        record.stream_sequence = stream_state.last_sequence
        db.add(record)
        db.commit()
    except IntegrityError:
        db.rollback()
        if message.boot_id is not None and message.sequence is not None:
            existing = db.query(TelemetryReading).filter_by(
                device_id=message.device_id,
                boot_id=message.boot_id,
                sequence=message.sequence,
            ).one_or_none()
            if existing is not None:
                return existing
        raise
    db.refresh(record)
    return record


def start_mqtt_subscriber():
    """Start the optional MQTT receive loop; return None when disabled."""
    if not MQTT_ENABLED:
        return None

    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=MQTT_CLIENT_ID,
    )
    username = os.getenv("MQTT_USERNAME")
    password = os.getenv("MQTT_PASSWORD")
    if username:
        client.username_pw_set(username, password or None)
    if MQTT_TLS:
        client.tls_set()

    def on_connect(client, userdata, flags, reason_code, properties):
        if int(reason_code) == 0:
            mqtt_state["connected"] = True
            mqtt_state["last_error"] = None
            client.subscribe(MQTT_TOPIC, qos=1)
            logger.info("MegaVolt MQTT telemetry subscription active on %s", MQTT_TOPIC)
        else:
            mqtt_state["connected"] = False
            mqtt_state["last_error"] = f"MQTT connection rejected: {reason_code}"

    def on_disconnect(client, userdata, disconnect_flags, reason_code, properties):
        mqtt_state["connected"] = False
        if int(reason_code) != 0:
            mqtt_state["last_error"] = f"MQTT disconnected: {reason_code}"

    def on_message(client, userdata, message):
        try:
            payload = json.loads(message.payload.decode("utf-8"))
            with SessionLocal() as db:
                persist_telemetry_message(db, payload)
            mqtt_state["last_message_at"] = datetime.now(timezone.utc).isoformat()
            mqtt_state["last_error"] = None
        except Exception as exc:
            mqtt_state["last_error"] = "Invalid telemetry message rejected."
            logger.warning("Rejected MQTT telemetry payload: %s", exc)

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect
    client.on_message = on_message
    client.connect_async(MQTT_BROKER_HOST, MQTT_BROKER_PORT, keepalive=30)
    client.loop_start()
    return client


def stop_mqtt_subscriber(client):
    if client is not None:
        client.disconnect()
        client.loop_stop()
    mqtt_state["connected"] = False
