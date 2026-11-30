"""Tamper-evident audit ledger services.

The ledger is intentionally separate from ``operational_events``. Operational
notifications remain in that table; this module records security-sensitive and
accountability events in a per-scope hash chain.
"""

from __future__ import annotations

import hashlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import text
from sqlalchemy.orm import Session

from app.models import AuditLedgerEntry


GENESIS_HASH = "0" * 64
HASH_ALGORITHM = "sha256-canonical-json-v1"
DEFAULT_SCOPE_KEY = "__global__"


class AuditLedgerError(ValueError):
    """Raised when an audit event cannot be safely appended or verified."""


def _utc_datetime(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def _iso_datetime(value: datetime) -> str:
    return _utc_datetime(value).isoformat(timespec="microseconds")


def _string_or_none(value: Any) -> str | None:
    return None if value is None else str(value)


def _canonical_payload(entry: AuditLedgerEntry) -> dict[str, Any]:
    """Return the exact fields covered by the version-one hash."""
    occurred_at = entry.occurred_at
    if occurred_at is None:
        raise AuditLedgerError("Audit entry occurred_at is required before hashing.")

    return {
        "actor_id": _string_or_none(entry.actor_id),
        "actor_principal": entry.actor_principal,
        "entity_id": entry.entity_id,
        "entity_type": entry.entity_type,
        "event_id": str(entry.event_id),
        "event_type": entry.event_type,
        "metadata": entry.metadata_json or {},
        "occurred_at": _iso_datetime(occurred_at),
        "organization_id": _string_or_none(entry.organization_id),
        "previous_hash": entry.previous_hash,
        "scope_key": entry.scope_key,
        "sequence_number": entry.sequence_number,
        "site_id": _string_or_none(entry.site_id),
    }


def canonical_json_bytes(payload: dict[str, Any]) -> bytes:
    """Serialize a hash payload deterministically as UTF-8 JSON."""
    try:
        serialized = json.dumps(
            payload,
            ensure_ascii=False,
            allow_nan=False,
            sort_keys=True,
            separators=(",", ":"),
        )
    except (TypeError, ValueError) as exc:
        raise AuditLedgerError("Audit metadata must be finite JSON-compatible data.") from exc
    return serialized.encode("utf-8")


def calculate_entry_hash(entry: AuditLedgerEntry) -> str:
    """Calculate the SHA-256 hash for an entry, excluding current_hash itself."""
    if entry.hash_algorithm != HASH_ALGORITHM:
        raise AuditLedgerError(
            f"Unsupported audit hash algorithm: {entry.hash_algorithm}."
        )
    return hashlib.sha256(canonical_json_bytes(_canonical_payload(entry))).hexdigest()


def _validate_text(value: str | None, field_name: str, maximum: int) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    if len(value) > maximum:
        raise AuditLedgerError(f"{field_name} exceeds the maximum length of {maximum}.")
    return value


def append_audit_event(
    db: Session,
    *,
    scope_key: str = DEFAULT_SCOPE_KEY,
    event_type: str,
    actor_principal: str | None = None,
    actor_id: str | None = None,
    organization_id: str | None = None,
    site_id: str | None = None,
    entity_type: str | None = None,
    entity_id: str | None = None,
    metadata: dict[str, Any] | None = None,
    occurred_at: datetime | None = None,
) -> AuditLedgerEntry:
    """Append one event while serializing writers for the selected scope.

    The caller owns the transaction. ``flush()`` makes the record visible to
    the caller without committing, so a domain mutation and its audit event
    can commit or roll back atomically.
    """
    scope_key = _validate_text(scope_key, "scope_key", 120)
    event_type = _validate_text(event_type, "event_type", 80)
    if scope_key is None or event_type is None:
        raise AuditLedgerError("scope_key and event_type are required.")

    metadata = metadata or {}
    if not isinstance(metadata, dict):
        raise AuditLedgerError("Audit metadata must be a JSON object.")
    # Validate before acquiring the database lock so malformed events do not
    # contend with valid writers.
    canonical_json_bytes(metadata)

    actor_principal = _validate_text(actor_principal, "actor_principal", 160)
    actor_id = _validate_text(actor_id, "actor_id", 36)
    organization_id = _validate_text(organization_id, "organization_id", 36)
    site_id = _validate_text(site_id, "site_id", 36)
    entity_type = _validate_text(entity_type, "entity_type", 80)
    entity_id = _validate_text(entity_id, "entity_id", 120)

    # The advisory lock is transaction-scoped and ensures that the read of the
    # current tail and the insert of the next record are serialized per scope.
    db.execute(
        text(
            "SELECT pg_advisory_xact_lock(hashtextextended(:scope_key, 0))"
        ),
        {"scope_key": scope_key},
    )
    previous = (
        db.query(AuditLedgerEntry)
        .filter(AuditLedgerEntry.scope_key == scope_key)
        .order_by(AuditLedgerEntry.sequence_number.desc())
        .with_for_update()
        .first()
    )

    entry = AuditLedgerEntry(
        event_id=str(uuid.uuid4()),
        scope_key=scope_key,
        organization_id=organization_id,
        site_id=site_id,
        actor_id=actor_id,
        actor_principal=actor_principal,
        event_type=event_type,
        entity_type=entity_type,
        entity_id=entity_id,
        sequence_number=(previous.sequence_number + 1) if previous else 1,
        occurred_at=_utc_datetime(occurred_at or datetime.now(timezone.utc)),
        metadata_json=metadata,
        previous_hash=previous.current_hash if previous else GENESIS_HASH,
        hash_algorithm=HASH_ALGORITHM,
        created_at=datetime.now(timezone.utc),
    )
    entry.current_hash = calculate_entry_hash(entry)
    db.add(entry)
    db.flush()
    return entry


def _invalid_result(
    *,
    scope_key: str,
    checked_records: int,
    failure_type: str,
    entry: AuditLedgerEntry | None,
    message: str,
) -> dict[str, Any]:
    return {
        "valid": False,
        "scope_key": scope_key,
        "checked_records": checked_records,
        "first_invalid_sequence": entry.sequence_number if entry else None,
        "event_id": entry.event_id if entry else None,
        "failure_type": failure_type,
        "message": message,
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }


def verify_scope(
    db: Session,
    *,
    scope_key: str = DEFAULT_SCOPE_KEY,
    from_sequence: int | None = None,
    to_sequence: int | None = None,
) -> dict[str, Any]:
    """Recalculate and validate a contiguous chain range.

    Verification starts at sequence 1 when no lower bound is supplied. A
    bounded verification still validates the selected record's predecessor
    linkage, but a partial range cannot prove the integrity of records outside
    the requested range.
    """
    scope_key = _validate_text(scope_key, "scope_key", 120)
    if scope_key is None:
        raise AuditLedgerError("scope_key is required.")
    if from_sequence is not None and from_sequence < 1:
        raise AuditLedgerError("from_sequence must be positive.")
    if to_sequence is not None and to_sequence < 1:
        raise AuditLedgerError("to_sequence must be positive.")
    if from_sequence is not None and to_sequence is not None and from_sequence > to_sequence:
        raise AuditLedgerError("from_sequence cannot exceed to_sequence.")

    rows = (
        db.query(AuditLedgerEntry)
        .filter(AuditLedgerEntry.scope_key == scope_key)
        .order_by(AuditLedgerEntry.sequence_number.asc())
        .all()
    )
    if from_sequence is not None:
        rows = [row for row in rows if row.sequence_number >= from_sequence]
    if to_sequence is not None:
        rows = [row for row in rows if row.sequence_number <= to_sequence]

    expected_sequence = from_sequence or 1
    expected_previous_hash = GENESIS_HASH
    if expected_sequence > 1:
        predecessor = (
            db.query(AuditLedgerEntry)
            .filter(
                AuditLedgerEntry.scope_key == scope_key,
                AuditLedgerEntry.sequence_number == expected_sequence - 1,
            )
            .one_or_none()
        )
        if predecessor is None:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=0,
                failure_type="missing_predecessor",
                entry=rows[0] if rows else None,
                message="The requested range has no predecessor record.",
            )
        # A partial range must not blindly trust its predecessor's stored hash:
        # validate that predecessor's own payload and genesis/link relationship.
        try:
            predecessor_hash = calculate_entry_hash(predecessor)
        except AuditLedgerError as exc:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=0,
                failure_type="invalid_predecessor_payload",
                entry=predecessor,
                message=str(exc),
            )
        if predecessor_hash != predecessor.current_hash:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=0,
                failure_type="predecessor_hash_mismatch",
                entry=predecessor,
                message="The predecessor record's stored hash does not match its payload.",
            )
        if predecessor.sequence_number == 1 and predecessor.previous_hash != GENESIS_HASH:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=0,
                failure_type="predecessor_genesis_mismatch",
                entry=predecessor,
                message="The predecessor genesis linkage is invalid.",
            )
        expected_previous_hash = predecessor.current_hash

    if not rows and expected_sequence == 1:
        # An empty ledger is internally consistent, but an explicitly requested
        # range containing sequence 1 is not; this is handled by the gap check below.
        if to_sequence is not None and to_sequence >= 1:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=0,
                failure_type="sequence_gap",
                entry=None,
                message="The requested range contains no records.",
            )

    for index, entry in enumerate(rows):
        if entry.sequence_number != expected_sequence:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=index,
                failure_type="sequence_gap",
                entry=entry,
                message=f"Expected sequence {expected_sequence}, found {entry.sequence_number}.",
            )
        if entry.previous_hash != expected_previous_hash:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=index,
                failure_type="previous_hash_mismatch",
                entry=entry,
                message="Stored previous_hash does not match the preceding record.",
            )
        try:
            recalculated_hash = calculate_entry_hash(entry)
        except AuditLedgerError as exc:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=index,
                failure_type="invalid_payload",
                entry=entry,
                message=str(exc),
            )
        if recalculated_hash != entry.current_hash:
            return _invalid_result(
                scope_key=scope_key,
                checked_records=index,
                failure_type="current_hash_mismatch",
                entry=entry,
                message="Stored current_hash does not match the recalculated hash.",
            )
        expected_previous_hash = entry.current_hash
        expected_sequence += 1

    # A bounded request with an explicit upper limit must not silently pass
    # when the ledger ends before that limit (or has a trailing gap).
    if to_sequence is not None and expected_sequence <= to_sequence:
        return _invalid_result(
            scope_key=scope_key,
            checked_records=len(rows),
            failure_type="sequence_gap",
            entry=None,
            message=f"Expected sequence {expected_sequence}, but the requested range ends at {to_sequence}.",
        )

    return {
        "valid": True,
        "scope_key": scope_key,
        "checked_records": len(rows),
        "first_invalid_sequence": None,
        "event_id": None,
        "failure_type": None,
        "message": "The selected audit ledger range is internally consistent.",
        "verified_at": datetime.now(timezone.utc).isoformat(),
    }


def serialize_entry(entry: AuditLedgerEntry) -> dict[str, Any]:
    return {
        "event_id": entry.event_id,
        "scope_key": entry.scope_key,
        "organization_id": entry.organization_id,
        "site_id": entry.site_id,
        "actor_id": entry.actor_id,
        "actor_principal": entry.actor_principal,
        "event_type": entry.event_type,
        "entity_type": entry.entity_type,
        "entity_id": entry.entity_id,
        "sequence_number": entry.sequence_number,
        "occurred_at": _iso_datetime(entry.occurred_at),
        "metadata": entry.metadata_json,
        "previous_hash": entry.previous_hash,
        "current_hash": entry.current_hash,
        "hash_algorithm": entry.hash_algorithm,
        "created_at": _iso_datetime(entry.created_at),
    }
