# Data Flow

1. The user enters or selects site parameters, EV requests and building-load data.
2. Frontend sends requests to FastAPI using HTTP/JSON.
3. API schemas validate request data.
4. The scheduling path invokes the CP-SAT optimization service; analysis and forecasting paths use their respective modules.
5. API persists applicable configuration, simulation results and records to PostgreSQL.
6. API returns result metrics and data for frontend visualizations.
7. Optional MQTT subscription receives telemetry; messages are validated and persisted separately. Telemetry is not automatically supplied to the optimizer.

All demo data must be identified as synthetic. Data flow does not imply direct electrical control or real-world telemetry availability.
