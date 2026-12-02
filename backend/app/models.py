import uuid
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, DateTime, Float, Integer, String, JSON, Index, UniqueConstraint, text
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base


class EV(Base):
    __tablename__ = "evs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(80), nullable=False)
    battery_capacity_kwh: Mapped[float] = mapped_column(Float, nullable=False)
    max_power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    arrival_slot: Mapped[int] = mapped_column(Integer, nullable=False, default=17)
    departure_slot: Mapped[int] = mapped_column(Integer, nullable=False, default=24)
    required_energy_kwh: Mapped[float] = mapped_column(Float, nullable=False, default=10.0)
    priority: Mapped[float] = mapped_column(Float, nullable=False, default=1.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc)
    )


class UserAccount(Base):
    __tablename__ = "user_accounts"

    username: Mapped[str] = mapped_column(String(120), primary_key=True)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    role: Mapped[str] = mapped_column(String(16), nullable=False, default="viewer")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False
    )


class SiteConfig(Base):
    __tablename__ = "site_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    site_limit_kw: Mapped[float] = mapped_column(Float, nullable=False, default=100.0)
    slot_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)


class LoadPoint(Base):
    __tablename__ = "load_points"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    slot: Mapped[int] = mapped_column(Integer, unique=True, nullable=False)
    building_load_kw: Mapped[float] = mapped_column(Float, nullable=False)


class SimulationRun(Base):
    __tablename__ = "simulation_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
        index=True,
    )
    simulation_type: Mapped[str] = mapped_column(String(40), nullable=False)
    data_provenance: Mapped[str] = mapped_column(
        String(40), nullable=False, default="unspecified"
    )
    solver_status: Mapped[str] = mapped_column(String(20), nullable=False)
    site_limit_kw: Mapped[float] = mapped_column(Float, nullable=False)
    slot_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    ev_count: Mapped[int] = mapped_column(Integer, nullable=False)
    metrics_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    result_json: Mapped[dict] = mapped_column(JSON, nullable=False)


class ResearchExperiment(Base):
    """Immutable summary of a reproducible group of saved simulation runs."""

    __tablename__ = "research_experiments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), nullable=False, default="")
    algorithm_version: Mapped[str] = mapped_column(String(80), nullable=False, default="unspecified")
    data_provenance: Mapped[str] = mapped_column(String(40), nullable=False, default="unspecified")
    source_run_ids_json: Mapped[list] = mapped_column(JSON, nullable=False)
    metrics_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True
    )


class TelemetryReading(Base):
    __tablename__ = "telemetry_readings"
    __table_args__ = (
        Index(
            "uq_telemetry_device_boot_sequence",
            "device_id",
            "boot_id",
            "sequence",
            unique=True,
            postgresql_where=text("boot_id IS NOT NULL AND sequence IS NOT NULL"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    device_id: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    device_type: Mapped[str] = mapped_column(String(20), nullable=False)
    measured_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
    received_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )
    power_kw: Mapped[float | None] = mapped_column(Float, nullable=True)
    energy_kwh: Mapped[float | None] = mapped_column(Float, nullable=True)
    voltage_v: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_a: Mapped[float | None] = mapped_column(Float, nullable=True)
    charger_state: Mapped[str | None] = mapped_column(String(24), nullable=True)
    boot_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    sequence: Mapped[int | None] = mapped_column(Integer, nullable=True)
    payload_json: Mapped[dict] = mapped_column(JSON, nullable=False)


class OperationalEvent(Base):
    """Persistent audit trail for operational alerts and notification delivery."""

    __tablename__ = "operational_events"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    event_type: Mapped[str] = mapped_column(String(40), nullable=False, index=True)
    severity: Mapped[str] = mapped_column(String(16), nullable=False, default="info")
    status: Mapped[str] = mapped_column(String(20), nullable=False, default="recorded", index=True)
    source: Mapped[str] = mapped_column(String(40), nullable=False, default="system")
    actor: Mapped[str] = mapped_column(String(120), nullable=False, default="system")
    subject: Mapped[str] = mapped_column(String(180), nullable=False)
    message: Mapped[str] = mapped_column(String(2000), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True
    )
    delivered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AuditLedgerEntry(Base):
    """Tamper-evident record of security and operational actions.

    The current project is single-site and environment-identity based, so
    organization, site and actor IDs are nullable extension points. The
    scope_key and actor_principal fields keep the ledger useful today without
    introducing a second identity or tenancy system.
    """

    __tablename__ = "audit_ledger"
    __table_args__ = (
        UniqueConstraint("event_id", name="uq_audit_ledger_event_id"),
        UniqueConstraint(
            "scope_key", "sequence_number", name="uq_audit_ledger_scope_sequence"
        ),
        UniqueConstraint(
            "scope_key", "current_hash", name="uq_audit_ledger_scope_hash"
        ),
        Index("ix_audit_ledger_scope_sequence", "scope_key", "sequence_number"),
        Index(
            "ix_audit_ledger_event_type_occurred_at",
            "event_type",
            "occurred_at",
        ),
        Index("ix_audit_ledger_occurred_at", "occurred_at"),
        Index(
            "ix_audit_ledger_organization_site",
            "organization_id",
            "site_id",
            "occurred_at",
        ),
        Index("ix_audit_ledger_entity", "entity_type", "entity_id", "occurred_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    event_id: Mapped[str] = mapped_column(
        String(36), nullable=False, default=lambda: str(uuid.uuid4())
    )
    scope_key: Mapped[str] = mapped_column(String(120), nullable=False)
    organization_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    site_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    actor_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    actor_principal: Mapped[str | None] = mapped_column(String(160), nullable=True)
    event_type: Mapped[str] = mapped_column(String(80), nullable=False)
    entity_type: Mapped[str | None] = mapped_column(String(80), nullable=True)
    entity_id: Mapped[str | None] = mapped_column(String(120), nullable=True)
    sequence_number: Mapped[int] = mapped_column(Integer, nullable=False)
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )
    metadata_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    previous_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    current_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    hash_algorithm: Mapped[str] = mapped_column(
        String(40), nullable=False, default="sha256-canonical-json-v1"
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
    )


# The judge demo lives in its own tables. Demo API routes never query or write
# the legacy production tables above, which keeps the demonstration tenant apart.
class DemoOrganization(Base):
    __tablename__ = "demo_organizations"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False, unique=True)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demonstration data")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)


class DemoSite(Base):
    __tablename__ = "demo_sites"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    site_limit_kw: Mapped[float] = mapped_column(Float, nullable=False)
    slot_minutes: Mapped[int] = mapped_column(Integer, nullable=False, default=60)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demo profile")


class DemoIdentity(Base):
    __tablename__ = "demo_identities"

    username: Mapped[str] = mapped_column(String(64), primary_key=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    role: Mapped[str] = mapped_column(String(32), nullable=False)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    seeded: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)


class DemoOwner(Base):
    __tablename__ = "demo_owners"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    display_name: Mapped[str] = mapped_column(String(120), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(32), nullable=False)


class DemoVehicle(Base):
    __tablename__ = "demo_vehicles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    owner_id: Mapped[str] = mapped_column(String(64), nullable=False)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    vehicle_type: Mapped[str] = mapped_column(String(32), nullable=False)
    battery_capacity_kwh: Mapped[float] = mapped_column(Float, nullable=False)
    max_power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    arrival_slot: Mapped[int] = mapped_column(Integer, nullable=False)
    departure_slot: Mapped[int] = mapped_column(Integer, nullable=False)
    required_energy_kwh: Mapped[float] = mapped_column(Float, nullable=False)
    priority: Mapped[float] = mapped_column(Float, nullable=False)


class DemoCharger(Base):
    __tablename__ = "demo_chargers"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    connector: Mapped[str] = mapped_column(String(40), nullable=False)
    rated_power_kw: Mapped[float] = mapped_column(Float, nullable=False)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Illustrative software record")


class DemoLoadProfile(Base):
    __tablename__ = "demo_load_profiles"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    label: Mapped[str] = mapped_column(String(120), nullable=False)
    values_json: Mapped[list] = mapped_column(JSON, nullable=False)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demo profile")


class DemoScenario(Base):
    __tablename__ = "demo_scenarios"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(String(500), nullable=False)
    requests_json: Mapped[list] = mapped_column(JSON, nullable=False)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demonstration scenario")


class DemoSimulationRun(Base):
    __tablename__ = "demo_simulation_runs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    scenario_id: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
    solver_status: Mapped[str] = mapped_column(String(24), nullable=False)
    site_limit_kw: Mapped[float] = mapped_column(Float, nullable=False)
    slot_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    ev_count: Mapped[int] = mapped_column(Integer, nullable=False)
    metrics_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    result_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demo result")


class DemoNotification(Base):
    __tablename__ = "demo_notifications"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demo notification")


class DemoAnnouncement(Base):
    __tablename__ = "demo_announcements"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    organization_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    site_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    message: Mapped[str] = mapped_column(String(500), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)
    data_label: Mapped[str] = mapped_column(String(80), nullable=False, default="Synthetic demo announcement")


class DemoActivity(Base):
    __tablename__ = "demo_activity"

    organization_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    last_activity_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class DemoLoginRateLimit(Base):
    """One fixed-window login counter per HMAC-derived client address."""

    __tablename__ = "demo_login_rate_limits"
    __table_args__ = (Index("ix_demo_login_rate_limits_window", "window_id"),)

    client_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    window_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    attempts: Mapped[int] = mapped_column(Integer, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )


class EnergySensitivityExperiment(Base):
    """Saved input/result snapshot for reproducible sensitivity analysis."""

    __tablename__ = "energy_sensitivity_experiments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), nullable=False, default="")
    provenance: Mapped[str] = mapped_column(String(120), nullable=False, default="caller-supplied assumptions")
    schema_version: Mapped[str] = mapped_column(String(80), nullable=False, default="megavolt.energy-sensitivity.v1")
    input_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    result_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True)


class ForecastValidationRun(Base):
    """Versioned rolling-origin forecast validation metadata and aggregate results."""
    __tablename__ = "forecast_validation_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str] = mapped_column(String(1000), nullable=False, default="")
    schema_version: Mapped[str] = mapped_column(String(80), nullable=False, default="megavolt.rolling-origin-forecast.v1")
    model_version: Mapped[str] = mapped_column(String(80), nullable=False)
    data_provenance: Mapped[str] = mapped_column(String(160), nullable=False)
    dataset_sha256: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    observation_count: Mapped[int] = mapped_column(Integer, nullable=False)
    configuration_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    metrics_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    folds_json: Mapped[list] = mapped_column(JSON, nullable=False)
    commit_sha: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True)


class EveningPeakBenchmarkRun(Base):
    """Compact, reproducible snapshot of a synthetic evening-peak benchmark."""
    __tablename__ = "evening_peak_benchmark_runs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    scenario: Mapped[str] = mapped_column(String(24), nullable=False, index=True)
    schema_version: Mapped[str] = mapped_column(String(80), nullable=False, default="megavolt.evening-peak-benchmark.v1")
    configuration_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    metrics_json: Mapped[dict] = mapped_column(JSON, nullable=False)
    solver_status: Mapped[str] = mapped_column(String(24), nullable=False)
    solver_seed: Mapped[int] = mapped_column(Integer, nullable=False)
    commit_sha: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc), index=True)
