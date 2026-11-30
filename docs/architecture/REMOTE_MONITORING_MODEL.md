# Remote Monitoring Software Model

## Implemented software model endpoints
- `POST /api/model/monitoring/summary`: summarize caller-supplied timestamp observations, select the latest observation per software device ID, and label each recent/stale based on a configurable age threshold.
- Supported sample device types are deliberately limited to software sample meters and software EV groups.
- Provenance can be synthetic demo or user-supplied-unverified.

## Existing monitoring infrastructure
The project also has optional receive-only telemetry ingestion and telemetry/anomaly/status routes. Deployment configuration and actual external data availability are not verified by this document.

## Limitations
The new summary endpoint is a pure request-driven summary and does not register hardware, connect to a network, subscribe to MQTT, actuate equipment or diagnose safety. A recent timestamp does not establish a device is safe or functioning. Synthetic and unverified observations must not be presented as measured/validated readings.

## Future work
Dashboard integration, persistent model registry, synthetic sample generator and additional UI tests are planned. Physical remote operation, firmware update and control features are explicitly excluded.
