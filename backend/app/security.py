"""Small dependency-free signed bearer-token authentication for MegaVolt.

Credentials and signing keys are supplied through deployment environment variables.
This is intended as a controlled single-site operator login, not an identity provider.
"""
import base64
import hashlib
import hmac
import json
import os
import time

ROLES = {"viewer", "operator", "admin"}
ROLE_LEVEL = {"viewer": 0, "operator": 1, "admin": 2}
TOKEN_TTL_SECONDS = 8 * 60 * 60


def auth_enabled() -> bool:
    return os.getenv("MEGAVOLT_AUTH_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}


def _b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _secret() -> bytes:
    secret = os.getenv("MEGAVOLT_AUTH_SECRET", "")
    if len(secret) < 32:
        raise RuntimeError("MEGAVOLT_AUTH_SECRET must contain at least 32 characters when authentication is enabled.")
    return secret.encode("utf-8")


def authenticate(username: str, password: str):
    accounts = (
        ("MEGAVOLT_ADMIN_USERNAME", "MEGAVOLT_ADMIN_PASSWORD", "admin"),
        ("MEGAVOLT_OPERATOR_USERNAME", "MEGAVOLT_OPERATOR_PASSWORD", "operator"),
        ("MEGAVOLT_VIEWER_USERNAME", "MEGAVOLT_VIEWER_PASSWORD", "viewer"),
    )
    for username_key, password_key, role in accounts:
        expected_user = os.getenv(username_key, "")
        expected_password = os.getenv(password_key, "")
        if expected_user and expected_password and hmac.compare_digest(username.encode("utf-8"), expected_user.encode("utf-8")):
            if hmac.compare_digest(password.encode("utf-8"), expected_password.encode("utf-8")):
                return {"username": expected_user, "role": role}
            return None
    return None


def issue_token(identity: dict) -> str:
    now = int(time.time())
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": identity["username"],
        "role": identity["role"],
        "iat": now,
        "exp": now + TOKEN_TTL_SECONDS,
    }
    signing_input = f"{_b64encode(json.dumps(header, separators=(',', ':')).encode())}.{_b64encode(json.dumps(payload, separators=(',', ':')).encode())}"
    signature = hmac.new(_secret(), signing_input.encode(), hashlib.sha256).digest()
    return f"{signing_input}.{_b64encode(signature)}"


def verify_token(token: str):
    if not isinstance(token, str) or len(token) > 4096:
        return None
    try:
        header_part, payload_part, signature_part = token.split(".")
        signing_input = f"{header_part}.{payload_part}"
        expected = hmac.new(_secret(), signing_input.encode(), hashlib.sha256).digest()
        supplied = _b64decode(signature_part)
        if not hmac.compare_digest(expected, supplied):
            return None
        header = json.loads(_b64decode(header_part))
        payload = json.loads(_b64decode(payload_part))
        if header != {"alg": "HS256", "typ": "JWT"}:
            return None
        now = int(time.time())
        issued_at = payload.get("iat")
        expires_at = payload.get("exp")
        subject = payload.get("sub")
        role = payload.get("role")
        # Require well-formed temporal and identity claims, with modest clock skew.
        if not isinstance(issued_at, int) or isinstance(issued_at, bool):
            return None
        if not isinstance(expires_at, int) or isinstance(expires_at, bool):
            return None
        if issued_at > now + 60 or issued_at <= 0 or expires_at <= now:
            return None
        if expires_at <= issued_at or expires_at - issued_at > TOKEN_TTL_SECONDS:
            return None
        if not isinstance(subject, str) or not subject.strip() or len(subject) > 120:
            return None
        if role not in ROLES:
            return None
        return {"username": subject, "role": role, "expires_at": expires_at}
    except (ValueError, TypeError, KeyError, json.JSONDecodeError, UnicodeDecodeError, RuntimeError):
        return None


def has_role(identity: dict, minimum_role: str) -> bool:
    return ROLE_LEVEL.get(identity.get("role"), -1) >= ROLE_LEVEL[minimum_role]
