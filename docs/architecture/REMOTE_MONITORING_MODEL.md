# Remote Monitoring Software Model

## Planned monitoring representation
- Software device registry and device-type labels.
- Synthetic telemetry source for demonstration.
- Existing receive-only MQTT/API ingestion, when configured, for externally supplied observations.
- Status, last-received timestamp, stale-data indicator, and anomaly review.
- Device configuration history as non-executable metadata.

## Explicitly excluded
Physical PLC/RS485 commissioning, control outputs, fan/door-sensor actuation, remote firmware update, charger control, safety shutdown, and relay operations are not implemented or supported by this software model. Remote update workflows should not be represented as available until separately reviewed and implemented safely.
