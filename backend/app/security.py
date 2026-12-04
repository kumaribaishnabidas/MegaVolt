"""Small dependency-free signed cookie-session and bearer-token authentication for MegaVolt.

Credentials and signing keys are supplied through deployment environment variables.
This is intended as a controlled single-site operator login, not an identity provider.
"""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time

ROLES = {"viewer", "operator", "admin", "platform_admin", "organization_admin", "facility_manager", "charging_operator", "ev_owner"}
ROLE_LEVEL = {"viewer": 0, "ev_owner": 0, "operator": 1, "charging_operator": 1, "facility_manager": 1, "admin": 2, "organization_admin": 2, "platform_admin": 3}
TOKEN_TTL_SECONDS = 8 * 60 * 60
SESSION_COOKIE_NAME = "megavolt_session"
CSRF_COOKIE_NAME = "megavolt_csrf"
PASSWORD_HASH_ITERATIONS = 310_000
GOOGLE_ROLE_ENV = {
    "admin": "MEGAVOLT_GOOGLE_ADMIN_EMAILS",
    "operator": "MEGAVOLT_GOOGLE_OPERATOR_EMAILS",
    "viewer": "MEGAVOLT_GOOGLE_VIEWER_EMAILS",
}


def auth_enabled() -> bool:
    return os.getenv("MEGAVOLT_AUTH_ENABLED", "false").strip().lower() in {"1", "true", "yes", "on"}


def registration_enabled() -> bool:
    return (
        auth_enabled()
        and not google_auth_enabled()
        and os.getenv("MEGAVOLT_REGISTRATION_ENABLED", "false").strip().lower()
        in {"1", "true", "yes", "on"}
    )


def demo_access_enabled() -> bool:
    flag = os.getenv("DEMO_MODE_ENABLED", os.getenv("MEGAVOLT_DEMO_ACCESS_ENABLED", "false"))
    return auth_enabled() and flag.strip().lower() in {"1", "true", "yes", "on"}


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt, PASSWORD_HASH_ITERATIONS
    )
    return f"pbkdf2_sha256${PASSWORD_HASH_ITERATIONS}${_b64encode(salt)}${_b64encode(digest)}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algorithm, iterations, salt, expected = stored_hash.split("$", 3)
        if algorithm != "pbkdf2_sha256":
            return False
        rounds = int(iterations)
        if rounds < 100_000 or rounds > 1_000_000:
            return False
        actual = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), _b64decode(salt), rounds
        )
        return hmac.compare_digest(actual, _b64decode(expected))
    except (ValueError, TypeError, UnicodeDecodeError):
        return False


def google_auth_enabled() -> bool:
    has_client_id = bool(os.getenv("MEGAVOLT_GOOGLE_CLIENT_ID", "").strip())
    has_allowed_account = any(
        email.strip()
        for setting in GOOGLE_ROLE_ENV.values()
        for email in os.getenv(setting, "").split(",")
    )
    return has_client_id and has_allowed_account


def authenticate_google_credential(credential: str) -> dict:
    client_id = os.getenv("MEGAVOLT_GOOGLE_CLIENT_ID", "").strip()
    if not client_id or not any(os.getenv(setting, "").strip() for setting in GOOGLE_ROLE_ENV.values()):
        raise RuntimeError("Google sign-in is not configured on this server.")
    if not isinstance(credential, str) or not credential or len(credential) > 10000:
        raise ValueError("Google did not return a valid sign-in credential.")

    from google.auth.transport.requests import Request as GoogleRequest
    from google.oauth2 import id_token

    claims = id_token.verify_oauth2_token(credential, GoogleRequest(), client_id)
    email_claim = claims.get("email")
    email = email_claim.strip().lower() if isinstance(email_claim, str) else ""
    if not email or claims.get("email_verified") is not True:
        raise ValueError("Use a Google account with a verified email address.")

    for role, setting in GOOGLE_ROLE_ENV.items():
        allowed = {
            item.strip().lower()
            for item in os.getenv(setting, "").split(",")
            if item.strip()
        }
        if email in allowed:
            return {"username": email, "role": role}

    raise PermissionError("This Google account hasn’t been approved for MegaVolt yet. Ask the project administrator for access.")


def _b64encode(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode("ascii")


def _b64decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def _secret() -> bytes:
    secret = os.getenv("MEGAVOLT_AUTH_SECRET", "")
    if len(secret.encode("utf-8")) < 32:
        raise RuntimeError("MEGAVOLT_AUTH_SECRET must contain at least 32 bytes when authentication is enabled.")
    return secret.encode("utf-8")


def validate_auth_secret() -> None:
    """Fail closed when the signing secret is missing or too short."""
    _secret()


def _cookie_options() -> tuple[bool, str]:
    production = os.getenv("APP_ENV", "").strip().lower() == "production" or os.getenv("RENDER", "").strip().lower() == "true"
    secure = production
    same_site = os.getenv("AUTH_COOKIE_SAMESITE", "lax").strip().lower()
    if same_site not in {"lax", "strict", "none"}:
        raise RuntimeError("AUTH_COOKIE_SAMESITE must be lax, strict, or none.")
    if same_site == "none" and not secure:
        raise RuntimeError("SameSite=None cookies require HTTPS.")
    return secure, same_site


def set_auth_cookies(response, token: str, *, remember: bool = False) -> str:
    """Set an HttpOnly session cookie and a separate double-submit CSRF cookie."""
    secure, same_site = _cookie_options()
    max_age = TOKEN_TTL_SECONDS if remember else None
    csrf_token = secrets.token_urlsafe(32)
    common = {"path": "/api", "secure": secure, "samesite": same_site, "max_age": max_age}
    response.set_cookie(SESSION_COOKIE_NAME, token, httponly=True, **common)
    response.set_cookie(CSRF_COOKIE_NAME, csrf_token, httponly=False, **common)
    return csrf_token


def clear_auth_cookies(response) -> None:
    secure, same_site = _cookie_options()
    for name in (SESSION_COOKIE_NAME, CSRF_COOKIE_NAME):
        response.set_cookie(
            name, "", max_age=0, expires=0, path="/api",
            secure=secure, httponly=name == SESSION_COOKIE_NAME, samesite=same_site,
        )


def derive_rate_limit_client_key(client_ip: str) -> str:
    """Return a stable, non-reversible database key for a client address."""
    return hmac.new(_secret(), client_ip.encode("utf-8"), hashlib.sha256).hexdigest()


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
    if identity.get("demo_mode") is True:
        payload.update({
            "demo_mode": True,
            "organization_id": identity.get("organization_id"),
            "site_id": identity.get("site_id"),
            "display_name": identity.get("display_name"),
        })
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
        if not isinstance(payload.get("exp"), int) or payload["exp"] <= int(time.time()):
            return None
        if payload.get("role") not in ROLES or not isinstance(payload.get("sub"), str):
            return None
        identity = {"username": payload["sub"], "role": payload["role"], "expires_at": payload["exp"]}
        if payload.get("demo_mode") is True:
            identity.update({
                "demo_mode": True,
                "organization_id": payload.get("organization_id"),
                "site_id": payload.get("site_id"),
                "display_name": payload.get("display_name"),
            })
        return identity
    except (ValueError, TypeError, KeyError, json.JSONDecodeError, UnicodeDecodeError, RuntimeError):
        return None


def has_role(identity: dict, minimum_role: str) -> bool:
    return ROLE_LEVEL.get(identity.get("role"), -1) >= ROLE_LEVEL[minimum_role]
