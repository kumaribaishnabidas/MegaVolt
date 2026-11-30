from datetime import datetime, timedelta, timezone
import pytest
from app.monitoring_topology import validate_topology, summarize_simulated_monitoring


def test_topology_valid_hierarchy():
    result = validate_topology([
        {"node_id":"site","parent_id":None},
        {"node_id":"meter-group","parent_id":"site"},
    ])
    assert result["valid"] is True
    assert result["root_node_ids"] == ["site"]


def test_topology_rejects_cycle():
    with pytest.raises(ValueError, match="cycle"):
        validate_topology([
            {"node_id":"a","parent_id":"b"},
            {"node_id":"b","parent_id":"a"},
        ])


def test_topology_rejects_unknown_parent():
    with pytest.raises(ValueError, match="Unknown parent"):
        validate_topology([{"node_id":"a","parent_id":"missing"}])


def test_monitoring_summary_flags_stale_and_recent():
    now = datetime.now(timezone.utc)
    result = summarize_simulated_monitoring([
        {"device_id":"fresh","device_type":"sample_meter","observed_at":now,"provenance":"synthetic_demo"},
        {"device_id":"old","device_type":"sample_meter","observed_at":now-timedelta(seconds=300),"provenance":"synthetic_demo"},
    ], 120, now)
    assert result["recent_count"] == 1
    assert result["stale_count"] == 1


def test_monitoring_summary_chooses_latest_observation_per_device():
    now = datetime.now(timezone.utc)
    result = summarize_simulated_monitoring([
        {"device_id":"d","device_type":"sample_meter","observed_at":now-timedelta(seconds=50)},
        {"device_id":"d","device_type":"sample_meter","observed_at":now},
    ], 120, now)
    assert result["device_count"] == 1
    assert result["devices"][0]["age_seconds"] == 0
