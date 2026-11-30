"""FastAPI routes for the tamper-evident audit ledger."""

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from app.audit import (
    DEFAULT_SCOPE_KEY,
    AuditLedgerError,
    serialize_entry,
    verify_scope,
)
from app.database import get_db
from app.models import AuditLedgerEntry
from app.security import auth_enabled, has_role


router = APIRouter(prefix="/api/audit", tags=["audit"])


def _require_audit_access(request: Request) -> None:
    """Require an administrator when configured authentication is enabled.

    Local development keeps the existing authentication-disabled behavior, but
    production deployments with authentication enabled cannot expose ledger
    contents to viewers or operators.
    """
    if not auth_enabled():
        return
    identity = getattr(request.state, "identity", None)
    if identity is None or not has_role(identity, "admin"):
        raise HTTPException(403, "Administrator role required to access the audit ledger.")


@router.get("/ledger")
def list_ledger_entries(
    request: Request,
    db: Session = Depends(get_db),
    scope_key: str = Query(default=DEFAULT_SCOPE_KEY, min_length=1, max_length=120),
    event_type: str | None = Query(default=None, min_length=1, max_length=80),
    actor_principal: str | None = Query(default=None, min_length=1, max_length=160),
    entity_type: str | None = Query(default=None, min_length=1, max_length=80),
    entity_id: str | None = Query(default=None, min_length=1, max_length=120),
    site_id: str | None = Query(default=None, min_length=1, max_length=36),
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
):
    _require_audit_access(request)
    query = db.query(AuditLedgerEntry).filter(
        AuditLedgerEntry.scope_key == scope_key.strip()
    )
    if event_type:
        query = query.filter(AuditLedgerEntry.event_type == event_type.strip())
    if actor_principal:
        query = query.filter(AuditLedgerEntry.actor_principal == actor_principal.strip())
    if entity_type:
        query = query.filter(AuditLedgerEntry.entity_type == entity_type.strip())
    if entity_id:
        query = query.filter(AuditLedgerEntry.entity_id == entity_id.strip())
    if site_id:
        query = query.filter(AuditLedgerEntry.site_id == site_id.strip())

    rows = query.order_by(
        AuditLedgerEntry.sequence_number.desc(), AuditLedgerEntry.id.desc()
    ).offset(offset).limit(limit + 1).all()
    has_more = len(rows) > limit
    rows = rows[:limit]
    return {
        "items": [serialize_entry(row) for row in rows],
        "scope_key": scope_key.strip(),
        "offset": offset,
        "limit": limit,
        "has_more": has_more,
    }


@router.get("/verify")
def verify_ledger(
    request: Request,
    db: Session = Depends(get_db),
    scope_key: str = Query(default=DEFAULT_SCOPE_KEY, min_length=1, max_length=120),
    from_sequence: int | None = Query(default=None, ge=1),
    to_sequence: int | None = Query(default=None, ge=1),
):
    _require_audit_access(request)
    try:
        return verify_scope(
            db,
            scope_key=scope_key,
            from_sequence=from_sequence,
            to_sequence=to_sequence,
        )
    except AuditLedgerError as exc:
        raise HTTPException(422, str(exc)) from exc
