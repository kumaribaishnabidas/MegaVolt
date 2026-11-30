"""Deterministic, explainable checks over received EV telemetry.

Findings are operational data-quality/threshold signals, not diagnoses of
electrical faults. This module is pure and never sends charger commands.
"""
from __future__ import annotations

from statistics import median
from typing import Iterable


def detect_telemetry_anomalies(readings: Iterable[dict], site_limit_kw: float) -> list[dict]:
    rows = sorted(
        (dict(row) for row in readings),
        key=lambda row: str(row.get("received_at") or ""),
    )
    latest_by_device = {}
    by_charger = {}
    for row in rows:
        device_id = row.get("device_id")
        if not device_id:
            continue
        latest_by_device[device_id] = row
        if row.get("device_type") == "charger" and isinstance(row.get("power_kw"), (int, float)):
            by_charger.setdefault(device_id, []).append(row)

    findings = []
    for device_id, row in latest_by_device.items():
        power = row.get("power_kw")
        if row.get("device_type") == "site_meter" and isinstance(power, (int, float)) and power > site_limit_kw:
            findings.append({
                "rule_id": "SITE_IMPORT_LIMIT_EXCEEDED",
                "severity": "high",
                "device_id": device_id,
                "reading_id": row.get("id"),
                "observed_value": round(float(power), 3),
                "reference_value": round(float(site_limit_kw), 3),
                "title": "Latest site-meter reading exceeds configured import limit",
                "explanation": f"The latest received site-meter reading is {power:.2f} kW against a configured {site_limit_kw:.2f} kW limit.",
                "suggested_action": "Verify the meter reading and site configuration; review the load profile and charging schedule. This software alert does not operate protection equipment.",
            })

        if (
            row.get("device_type") == "charger"
            and row.get("charger_state") in {"idle", "fault"}
            and isinstance(power, (int, float))
            and power > 0.25
        ):
            findings.append({
                "rule_id": "CHARGER_POWER_WHILE_IDLE_OR_FAULT",
                "severity": "medium",
                "device_id": device_id,
                "reading_id": row.get("id"),
                "observed_value": round(float(power), 3),
                "reference_value": 0.25,
                "title": "Charger reports power while idle or faulted",
                "explanation": f"The latest charger state is '{row.get('charger_state')}' while reported power is {power:.2f} kW.",
                "suggested_action": "Check the charger status and telemetry mapping; have an authorised technician verify the equipment if the observation persists.",
            })

    for device_id, device_rows in by_charger.items():
        if len(device_rows) < 5:
            continue
        baseline = [float(row["power_kw"]) for row in device_rows[-9:-1]]
        if len(baseline) < 4:
            continue
        latest = float(device_rows[-1]["power_kw"])
        centre = median(baseline)
        deviations = [abs(value - centre) for value in baseline]
        mad = median(deviations)
        threshold = centre + max(3.0 * mad, 1.0)
        if latest > threshold:
            row = device_rows[-1]
            findings.append({
                "rule_id": "CHARGER_POWER_SPIKE",
                "severity": "medium",
                "device_id": device_id,
                "reading_id": row.get("id"),
                "observed_value": round(latest, 3),
                "reference_value": round(threshold, 3),
                "title": "Charger power is unusually high versus its recent baseline",
                "explanation": f"The latest {latest:.2f} kW reading exceeds the robust recent baseline threshold of {threshold:.2f} kW (median {centre:.2f} kW).",
                "suggested_action": "Review adjacent readings, charger rating and meter quality before classifying this as an equipment issue.",
            })

    order = {"high": 0, "medium": 1, "low": 2}
    findings.sort(key=lambda item: (order.get(item["severity"], 9), item["device_id"], item["rule_id"]))
    return findings
