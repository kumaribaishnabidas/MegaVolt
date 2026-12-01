import pytest
from app.security import authenticate, has_role, issue_token, verify_token


def test_credentials_issue_and_verify_role_token(monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_ADMIN_USERNAME", "admin-test")
    monkeypatch.setenv("MEGAVOLT_ADMIN_PASSWORD", "correct-horse-battery")
    identity = authenticate("admin-test", "correct-horse-battery")
    assert identity == {"username": "admin-test", "role": "admin"}
    token = issue_token(identity)
    verified = verify_token(token)
    assert verified["username"] == "admin-test"
    assert verified["role"] == "admin"
    assert has_role(verified, "viewer")
    assert has_role(verified, "operator")
    assert has_role(verified, "admin")


def test_invalid_credentials_and_tampered_tokens_are_rejected(monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    monkeypatch.setenv("MEGAVOLT_ADMIN_USERNAME", "admin-test")
    monkeypatch.setenv("MEGAVOLT_ADMIN_PASSWORD", "correct-horse-battery")
    assert authenticate("admin-test", "wrong-password") is None
    token = issue_token({"username": "admin-test", "role": "admin"})
    assert verify_token(token + "tampered") is None


def test_operator_and_viewer_role_hierarchy():
    assert has_role({"role": "operator"}, "viewer")
    assert has_role({"role": "operator"}, "operator")
    assert not has_role({"role": "operator"}, "admin")
    assert has_role({"role": "viewer"}, "viewer")
    assert not has_role({"role": "viewer"}, "operator")


def test_token_requires_valid_time_claims_and_bounded_lifetime(monkeypatch):
    import base64
    import hashlib
    import hmac
    import json
    import time

    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    secret = b"test-secret-that-is-at-least-32-characters-long"

    def signed(payload):
        header = {"alg": "HS256", "typ": "JWT"}
        enc = lambda value: base64.urlsafe_b64encode(json.dumps(value, separators=(",", ":")).encode()).rstrip(b"=").decode()
        signing_input = f"{enc(header)}.{enc(payload)}"
        sig = base64.urlsafe_b64encode(hmac.new(secret, signing_input.encode(), hashlib.sha256).digest()).rstrip(b"=").decode()
        return f"{signing_input}.{sig}"

    now = int(time.time())
    base = {"sub": "viewer-test", "role": "viewer", "iat": now, "exp": now + 3600}
    assert verify_token(signed(base))["username"] == "viewer-test"
    assert verify_token(signed({**base, "iat": now + 120})) is None
    assert verify_token(signed({**base, "iat": now - 1, "exp": now + 1, "role": "viewer"})) is None
    assert verify_token(signed({**base, "exp": now + 3600 * 9})) is None
    assert verify_token(signed({**base, "sub": ""})) is None
    assert verify_token(signed({**base, "sub": "x" * 121})) is None
    assert verify_token(signed({**base, "iat": True})) is None
    assert verify_token(signed({**base, "exp": True})) is None
