import pytest

from app.anomaly_detection import detect_telemetry_anomalies


def row(device, kind, power, state=None, stamp="2026-12-01T00:00:00+00:00", ident=1):
    return {
        "id": ident, "device_id": device, "device_type": kind,
        "power_kw": power, "charger_state": state, "received_at": stamp,
    }


def test_site_meter_import_limit_finding_is_explainable():
    findings = detect_telemetry_anomalies(
        [row("meter-1", "site_meter", 112.5)], site_limit_kw=100
    )
    assert len(findings) == 1
    assert findings[0]["rule_id"] == "SITE_IMPORT_LIMIT_EXCEEDED"
    assert findings[0]["observed_value"] == pytest.approx(112.5)
    assert "does not operate protection" in findings[0]["suggested_action"]


def test_charger_power_while_faulted_is_flagged():
    findings = detect_telemetry_anomalies(
        [row("charger-1", "charger", 1.2, "fault")], site_limit_kw=100
    )
    assert [item["rule_id"] for item in findings] == ["CHARGER_POWER_WHILE_IDLE_OR_FAULT"]


def test_normal_idle_reading_is_not_flagged():
    assert detect_telemetry_anomalies(
        [row("charger-1", "charger", 0.05, "idle")], site_limit_kw=100
    ) == []


def test_power_spike_uses_recent_device_baseline():
    readings = [
        row("charger-1", "charger", 3.0, "charging", f"2026-12-01T00:0{i}:00+00:00", i)
        for i in range(1, 6)
    ]
    readings[-1]["power_kw"] = 8.0
    findings = detect_telemetry_anomalies(readings, site_limit_kw=100)
    assert any(item["rule_id"] == "CHARGER_POWER_SPIKE" for item in findings)


def test_insufficient_history_does_not_claim_a_power_spike():
    readings = [
        row("charger-1", "charger", 8.0, "charging", f"2026-12-01T00:0{i}:00+00:00", i)
        for i in range(1, 4)
    ]
    assert detect_telemetry_anomalies(readings, site_limit_kw=100) == []


def test_only_latest_site_meter_sample_is_evaluated():
    readings = [
        row("meter-1", "site_meter", 120, stamp="2026-12-01T00:00:00+00:00", ident=1),
        row("meter-1", "site_meter", 80, stamp="2026-12-01T00:01:00+00:00", ident=2),
    ]
    assert detect_telemetry_anomalies(readings, site_limit_kw=100) == []
