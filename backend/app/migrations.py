"""Versioned, additive PostgreSQL schema migrations for MegaVolt."""
from sqlalchemy import text

MIGRATIONS = (
    (
        1,
        "legacy_ev_charging_fields",
        (
            "ALTER TABLE evs ADD COLUMN IF NOT EXISTS arrival_slot INTEGER NOT NULL DEFAULT 17",
            "ALTER TABLE evs ADD COLUMN IF NOT EXISTS departure_slot INTEGER NOT NULL DEFAULT 24",
            "ALTER TABLE evs ADD COLUMN IF NOT EXISTS required_energy_kwh FLOAT NOT NULL DEFAULT 10.0",
            "ALTER TABLE evs ADD COLUMN IF NOT EXISTS priority FLOAT NOT NULL DEFAULT 1.0",
            "ALTER TABLE site_config ADD COLUMN IF NOT EXISTS slot_minutes INTEGER NOT NULL DEFAULT 60",
        ),
    ),
    (
        2,
        "simulation_run_data_provenance",
        (
            "ALTER TABLE simulation_runs ADD COLUMN IF NOT EXISTS data_provenance VARCHAR(40) NOT NULL DEFAULT 'unspecified'",
        ),
    ),
    (
        3,
        "simulation_history_ordering_index",
        (
            "CREATE INDEX IF NOT EXISTS ix_simulation_runs_created_at_id ON simulation_runs (created_at DESC, id DESC)",
        ),
    ),
    (
        4,
        "telemetry_reading_device_time_index",
        (
            "CREATE INDEX IF NOT EXISTS ix_telemetry_readings_device_time ON telemetry_readings (device_id, measured_at DESC)",
        ),
    ),
    (
        5,
        "telemetry_boot_session_deduplication",
        (
            "ALTER TABLE telemetry_readings ADD COLUMN IF NOT EXISTS boot_id VARCHAR(80)",
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_telemetry_device_boot_sequence "
            "ON telemetry_readings (device_id, boot_id, sequence) "
            "WHERE boot_id IS NOT NULL AND sequence IS NOT NULL",
        ),
    ),
    (
        6,
        "telemetry_server_receive_timestamp",
        (
            "ALTER TABLE telemetry_readings ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ",
            "UPDATE telemetry_readings SET received_at = COALESCE(measured_at, NOW()) WHERE received_at IS NULL",
            "ALTER TABLE telemetry_readings ALTER COLUMN received_at SET DEFAULT NOW()",
            "ALTER TABLE telemetry_readings ALTER COLUMN received_at SET NOT NULL",
            "CREATE INDEX IF NOT EXISTS ix_telemetry_readings_received_at ON telemetry_readings (received_at DESC)",
        ),
    ),
)


def run_schema_migrations(engine):
    """Apply each migration once; statements are additive and safe to retry."""
    with engine.begin() as connection:
        # Serialize startup migrations across API replicas. The transaction-scoped
        # PostgreSQL advisory lock is released automatically on commit/rollback.
        connection.execute(text("SELECT pg_advisory_xact_lock(731204801)"))
        connection.execute(text(
            "CREATE TABLE IF NOT EXISTS schema_migrations ("
            "version INTEGER PRIMARY KEY, "
            "name VARCHAR(120) NOT NULL, "
            "applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
        ))
        applied = {
            row[0]
            for row in connection.execute(text("SELECT version FROM schema_migrations"))
        }
        for version, name, statements in MIGRATIONS:
            if version in applied:
                continue
            for statement in statements:
                connection.execute(text(statement))
            connection.execute(
                text(
                    "INSERT INTO schema_migrations (version, name) "
                    "VALUES (:version, :name)"
                ),
                {"version": version, "name": name},
            )
