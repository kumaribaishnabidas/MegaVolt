import uuid
from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, Integer, String, JSON, Index, UniqueConstraint, text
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
