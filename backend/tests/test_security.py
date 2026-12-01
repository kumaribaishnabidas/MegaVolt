import pytest
from app.security import authenticate, has_role, hash_password, issue_token, verify_password, verify_token


def test_demo_access_requires_auth_and_explicit_enablement(monkeypatch):
    from app.security import demo_access_enabled

    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("DEMO_MODE_ENABLED", "true")
    assert demo_access_enabled() is True
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "false")
    assert demo_access_enabled() is False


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
    assert has_role({"role": "platform_admin"}, "admin")
    assert has_role({"role": "organization_admin"}, "operator")
    assert not has_role({"role": "ev_owner"}, "operator")


def test_demo_claims_are_signed_and_round_trip_only_when_present(monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", "test-secret-that-is-at-least-32-characters-long")
    identity = {
        "username": "demo-ev-owner", "role": "ev_owner", "demo_mode": True,
        "organization_id": "demo-org", "site_id": "demo-site",
        "display_name": "EV Owner",
    }
    verified = verify_token(issue_token(identity))
    assert verified["demo_mode"] is True
    assert verified["organization_id"] == "demo-org"
    assert verified["site_id"] == "demo-site"
    assert verified["display_name"] == "EV Owner"


def test_registered_passwords_are_hashed_and_verified():
    stored_hash = hash_password("SafePassword123")
    assert stored_hash != "SafePassword123"
    assert verify_password("SafePassword123", stored_hash)
    assert not verify_password("wrong-password", stored_hash)
