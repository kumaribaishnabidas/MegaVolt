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
    (
        7,
        "persistent_operational_event_history",
        (
            "CREATE TABLE IF NOT EXISTS operational_events ("
            "id SERIAL PRIMARY KEY, "
            "event_type VARCHAR(40) NOT NULL, "
            "severity VARCHAR(16) NOT NULL DEFAULT 'info', "
            "status VARCHAR(20) NOT NULL DEFAULT 'recorded', "
            "source VARCHAR(40) NOT NULL DEFAULT 'system', "
            "subject VARCHAR(180) NOT NULL, "
            "message VARCHAR(2000) NOT NULL, "
            "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), "
            "delivered_at TIMESTAMPTZ NULL)",
            "CREATE INDEX IF NOT EXISTS ix_operational_events_event_type ON operational_events (event_type)",
            "CREATE INDEX IF NOT EXISTS ix_operational_events_status ON operational_events (status)",
            "CREATE INDEX IF NOT EXISTS ix_operational_events_created_at ON operational_events (created_at DESC)",
        ),
    ),
    (
        8,
        "operational_event_actor_identity",
        (
            "ALTER TABLE operational_events ADD COLUMN IF NOT EXISTS actor VARCHAR(120) NOT NULL DEFAULT 'system'",
        ),
    ),
    (
        9,
        "tamper_evident_audit_ledger",
        (
            "CREATE TABLE IF NOT EXISTS audit_ledger ("
            "id SERIAL PRIMARY KEY, "
            "event_id VARCHAR(36) NOT NULL, "
            "scope_key VARCHAR(120) NOT NULL, "
            "organization_id VARCHAR(36) NULL, "
            "site_id VARCHAR(36) NULL, "
            "actor_id VARCHAR(36) NULL, "
            "actor_principal VARCHAR(160) NULL, "
            "event_type VARCHAR(80) NOT NULL, "
            "entity_type VARCHAR(80) NULL, "
            "entity_id VARCHAR(120) NULL, "
            "sequence_number INTEGER NOT NULL, "
            "occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), "
            "metadata_json JSON NOT NULL DEFAULT '{}'::json, "
            "previous_hash VARCHAR(64) NOT NULL, "
            "current_hash VARCHAR(64) NOT NULL, "
            "hash_algorithm VARCHAR(40) NOT NULL DEFAULT 'sha256-canonical-json-v1', "
            "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), "
            "CONSTRAINT uq_audit_ledger_event_id UNIQUE (event_id), "
            "CONSTRAINT uq_audit_ledger_scope_sequence UNIQUE (scope_key, sequence_number), "
            "CONSTRAINT uq_audit_ledger_scope_hash UNIQUE (scope_key, current_hash), "
            "CONSTRAINT ck_audit_ledger_hash_format CHECK ("
            "previous_hash ~ '^[0-9a-f]{64}$' AND current_hash ~ '^[0-9a-f]{64}$'"
            ")"
            ")",
            "CREATE INDEX IF NOT EXISTS ix_audit_ledger_scope_sequence "
            "ON audit_ledger (scope_key, sequence_number DESC)",
            "CREATE INDEX IF NOT EXISTS ix_audit_ledger_event_type_occurred_at "
            "ON audit_ledger (event_type, occurred_at DESC)",
            "CREATE INDEX IF NOT EXISTS ix_audit_ledger_occurred_at "
            "ON audit_ledger (occurred_at DESC)",
            "CREATE INDEX IF NOT EXISTS ix_audit_ledger_organization_site "
            "ON audit_ledger (organization_id, site_id, occurred_at DESC)",
            "CREATE INDEX IF NOT EXISTS ix_audit_ledger_entity "
            "ON audit_ledger (entity_type, entity_id, occurred_at DESC)",
        ),
    ),
    (
        10,
        "shared_demo_login_rate_limits",
        (
            "CREATE TABLE IF NOT EXISTS demo_login_rate_limits ("
            "client_key VARCHAR(64) PRIMARY KEY, "
            "window_id BIGINT NOT NULL, "
            "attempts INTEGER NOT NULL, "
            "updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()"
            ")",
            "CREATE INDEX IF NOT EXISTS ix_demo_login_rate_limits_window "
            "ON demo_login_rate_limits (window_id)",
        ),
    ),
    (
        11,
        "persistent_research_experiment_history",
        (
            "CREATE TABLE IF NOT EXISTS research_experiments ("
            "id SERIAL PRIMARY KEY, "
            "name VARCHAR(160) NOT NULL, "
            "description VARCHAR(1000) NOT NULL DEFAULT '', "
            "algorithm_version VARCHAR(80) NOT NULL DEFAULT 'unspecified', "
            "data_provenance VARCHAR(40) NOT NULL DEFAULT 'unspecified', "
            "source_run_ids_json JSON NOT NULL, "
            "metrics_json JSON NOT NULL, "
            "created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
            "CREATE INDEX IF NOT EXISTS ix_research_experiments_created_at "
            "ON research_experiments (created_at DESC)",
        ),
    ),
    (
        12,
        "persistent_energy_sensitivity_experiments",
        (
            "CREATE TABLE IF NOT EXISTS energy_sensitivity_experiments (id SERIAL PRIMARY KEY, name VARCHAR(160) NOT NULL, description VARCHAR(1000) NOT NULL DEFAULT '', provenance VARCHAR(120) NOT NULL DEFAULT 'caller-supplied assumptions', schema_version VARCHAR(80) NOT NULL DEFAULT 'megavolt.energy-sensitivity.v1', input_json JSON NOT NULL, result_json JSON NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
            "CREATE INDEX IF NOT EXISTS ix_energy_sensitivity_experiments_created_at ON energy_sensitivity_experiments (created_at DESC)",
        ),
    ),
    (
        13,
        "persistent_rolling_origin_forecast_validation_runs",
        (
            "CREATE TABLE IF NOT EXISTS forecast_validation_runs (id SERIAL PRIMARY KEY, name VARCHAR(160) NOT NULL, description VARCHAR(1000) NOT NULL DEFAULT '', schema_version VARCHAR(80) NOT NULL DEFAULT 'megavolt.rolling-origin-forecast.v1', model_version VARCHAR(80) NOT NULL, data_provenance VARCHAR(160) NOT NULL, dataset_sha256 VARCHAR(64) NOT NULL, observation_count INTEGER NOT NULL, configuration_json JSON NOT NULL, metrics_json JSON NOT NULL, folds_json JSON NOT NULL, commit_sha VARCHAR(64) NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
            "CREATE INDEX IF NOT EXISTS ix_forecast_validation_runs_created_at ON forecast_validation_runs (created_at DESC, id DESC)",
            "CREATE INDEX IF NOT EXISTS ix_forecast_validation_runs_dataset_sha256 ON forecast_validation_runs (dataset_sha256)",
        ),
    ),,
    (
        14,
        "persistent_evening_peak_benchmark_runs",
        (
            "CREATE TABLE IF NOT EXISTS evening_peak_benchmark_runs (id SERIAL PRIMARY KEY, name VARCHAR(160) NOT NULL, scenario VARCHAR(24) NOT NULL, schema_version VARCHAR(80) NOT NULL DEFAULT 'megavolt.evening-peak-benchmark.v1', configuration_json JSON NOT NULL, metrics_json JSON NOT NULL, solver_status VARCHAR(24) NOT NULL, solver_seed INTEGER NOT NULL, commit_sha VARCHAR(64) NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW())",
            "CREATE INDEX IF NOT EXISTS ix_evening_peak_benchmark_runs_scenario ON evening_peak_benchmark_runs (scenario)",
            "CREATE INDEX IF NOT EXISTS ix_evening_peak_benchmark_runs_created_at ON evening_peak_benchmark_runs (created_at DESC, id DESC)",
        ),
    ),
)


def run_schema_migrations(engine):
    """Apply each migration once; statements are additive and safe to retry."""
    with engine.begin() as connection:
        # Serialize startup migrations across API replicas. The transaction-scoped
        # PostgreSQL advisory lock is released automatically on commit/rollback.
        connection.execute(text("SELECT pg_advisory_xact_lock(731204801)"))
        connection.execute(
            text(
                "CREATE TABLE IF NOT EXISTS schema_migrations ("
                "version INTEGER PRIMARY KEY, "
                "name VARCHAR(120) NOT NULL, "
                "applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW())"
            )
        )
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
