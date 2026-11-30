"""Pure, software-only topology and simulated monitoring helpers.

No real devices are configured or controlled by these helpers.
"""
from datetime import datetime, timezone


def validate_topology(nodes: list[dict]) -> dict:
    ids = [n["node_id"] for n in nodes]
    if len(set(ids)) != len(ids):
        raise ValueError("Node IDs must be unique.")
    by_id = {n["node_id"]: n for n in nodes}
    for node in nodes:
        parent = node.get("parent_id")
        if parent is not None and parent not in by_id:
            raise ValueError(f"Unknown parent reference for {node['node_id']}.")
    for node_id in ids:
        seen = set()
        current = node_id
        while current is not None:
            if current in seen:
                raise ValueError("Topology contains a parent cycle.")
            seen.add(current)
            current = by_id[current].get("parent_id")
    roots = [n["node_id"] for n in nodes if n.get("parent_id") is None]
    return {"valid": True, "node_count": len(nodes), "root_node_ids": roots}


def summarize_simulated_monitoring(readings: list[dict], stale_after_seconds: int, now: datetime | None = None) -> dict:
    if stale_after_seconds < 1:
        raise ValueError("stale_after_seconds must be positive.")
    now = now or datetime.now(timezone.utc)
    devices = {}
    for item in readings:
        timestamp = item["observed_at"]
        if timestamp.tzinfo is None:
            timestamp = timestamp.replace(tzinfo=timezone.utc)
        age = max(0, int((now - timestamp).total_seconds()))
        status = "stale" if age > stale_after_seconds else "recent"
        previous = devices.get(item["device_id"])
        if previous is None or timestamp > previous["observed_at"]:
            devices[item["device_id"]] = {
                "device_id": item["device_id"],
                "device_type": item["device_type"],
                "observed_at": timestamp,
                "age_seconds": age,
                "status": status,
                "provenance": item.get("provenance", "synthetic_demo"),
            }
    return {
        "model": "software_monitor_summary_v1",
        "device_count": len(devices),
        "recent_count": sum(d["status"] == "recent" for d in devices.values()),
        "stale_count": sum(d["status"] == "stale" for d in devices.values()),
        "devices": sorted(devices.values(), key=lambda d: d["device_id"]),
        "limitations": [
            "This is a software summary of supplied sample observations.",
            "It does not connect to or control physical equipment.",
            "Status is based only on timestamps, not equipment diagnostics or safety.",
        ],
    }
