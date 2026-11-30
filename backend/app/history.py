"""Retention helpers for persisted simulation result snapshots."""
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import SimulationRun


def prune_simulation_history(
    db: Session,
    retention_days: int = 0,
    max_records: int = 0,
    now: datetime | None = None,
) -> int:
    """Delete expired and excess records; zero disables the corresponding rule."""
    if retention_days < 0 or max_records < 0:
        raise ValueError("History retention settings cannot be negative.")

    deleted = 0
    current_time = now or datetime.now(timezone.utc)
    if retention_days:
        cutoff = current_time - timedelta(days=retention_days)
        expired_ids = db.scalars(
            select(SimulationRun.id).where(SimulationRun.created_at < cutoff)
        ).all()
        if expired_ids:
            deleted += db.query(SimulationRun).filter(
                SimulationRun.id.in_(expired_ids)
            ).delete(synchronize_session=False)

    if max_records:
        excess_ids = db.scalars(
            select(SimulationRun.id)
            .order_by(SimulationRun.created_at.desc(), SimulationRun.id.desc())
            .offset(max_records)
        ).all()
        if excess_ids:
            deleted += db.query(SimulationRun).filter(
                SimulationRun.id.in_(excess_ids)
            ).delete(synchronize_session=False)

    return deleted
