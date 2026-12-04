import pytest
from fastapi import HTTPException
from fastapi.responses import Response
from fastapi.testclient import TestClient
from sqlalchemy import text

import main as main_module

_TEST_AUTH_SECRET = "megavolt-test-" * 3
from app.database import Base, engine, SessionLocal
from app.security import CSRF_COOKIE_NAME, SESSION_COOKIE_NAME, clear_auth_cookies, set_auth_cookies
from main import app


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def test_api_sets_defensive_headers(client):
    response = client.get("/api/auth/config")
    assert response.status_code == 200
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert "default-src 'none'" in response.headers["content-security-policy"]


def test_cookie_session_is_httponly_secure_and_csrf_cookie_is_separate(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    monkeypatch.setenv("AUTH_COOKIE_SAMESITE", "lax")
    response = Response()
    csrf = set_auth_cookies(response, "signed-session-token", remember=True)
    cookies = response.headers.getlist("set-cookie")
    session_cookie = next(value for value in cookies if value.startswith(f"{SESSION_COOKIE_NAME}="))
    csrf_cookie = next(value for value in cookies if value.startswith(f"{CSRF_COOKIE_NAME}="))
    assert csrf
    assert "HttpOnly" in session_cookie
    assert "Secure" in session_cookie
    assert "SameSite=lax" in session_cookie
    assert "Max-Age=28800" in session_cookie
    assert "HttpOnly" not in csrf_cookie
    assert "Secure" in csrf_cookie
    assert "SameSite=lax" in csrf_cookie


def test_logout_clears_both_session_cookies(monkeypatch):
    monkeypatch.setenv("APP_ENV", "production")
    response = Response()
    clear_auth_cookies(response)
    cookies = response.headers.getlist("set-cookie")
    assert len(cookies) == 2
    assert all("Max-Age=0" in value for value in cookies)


def test_cookie_authenticated_mutations_require_csrf_token(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "true")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", _TEST_AUTH_SECRET)
    monkeypatch.setenv("MEGAVOLT_ADMIN_USERNAME", "csrf-admin")
    monkeypatch.setenv("MEGAVOLT_ADMIN_PASSWORD", "correct-test-password")
    origin = "http://localhost:5173"

    login = client.post(
        "/api/auth/login",
        json={"username": "csrf-admin", "password": "correct-test-password"},
        headers={"Origin": origin},
    )
    assert login.status_code == 200
    assert "access_token" in login.json()  # Development-only compatibility for test/API clients.
    csrf_token = login.json()["csrf_token"]
    assert client.cookies.get(SESSION_COOKIE_NAME)
    assert client.cookies.get(CSRF_COOKIE_NAME) == csrf_token

    payload = {
        "name": "CSRF-protected EV",
        "battery_capacity_kwh": 40,
        "max_power_kw": 7.2,
        "arrival_slot": 0,
        "departure_slot": 3,
        "required_energy_kwh": 2,
    }
    denied = client.post("/api/evs", json=payload, headers={"Origin": origin})
    assert denied.status_code == 403
    assert "CSRF" in denied.json()["detail"]

    accepted = client.post(
        "/api/evs",
        json=payload,
        headers={"Origin": origin, "X-CSRF-Token": csrf_token},
    )
    assert accepted.status_code == 201

    logout = client.post(
        "/api/auth/logout",
        json={},
        headers={"Origin": origin, "X-CSRF-Token": csrf_token},
    )
    assert logout.status_code == 200
    assert logout.json()["signed_out"] is True


def test_untrusted_browser_origin_is_rejected(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "false")
    response = client.post(
        "/api/evs",
        json={"name": "origin-test", "battery_capacity_kwh": 40, "max_power_kw": 7.2},
        headers={"Origin": "https://attacker.invalid"},
    )
    assert response.status_code == 403


def test_multipart_uploads_and_oversized_json_are_rejected(client):
    upload = client.post("/api/assistant/public/chat", files={"file": ("test.txt", b"not supported")})
    assert upload.status_code == 415
    oversized = client.post(
        "/api/assistant/public/chat",
        content=b"x" * (1_048_577),
        headers={"Content-Type": "application/json"},
    )
    assert oversized.status_code == 413


def test_rate_limit_window_is_enforced():
    client_ip = "security-test-client"
    allowed, _, remaining = main_module._allow_rate_limited_request(client_ip, "unit-test", 2, 60)
    assert allowed and remaining == 1
    allowed, _, remaining = main_module._allow_rate_limited_request(client_ip, "unit-test", 2, 60)
    assert allowed and remaining == 0
    allowed, retry_after, remaining = main_module._allow_rate_limited_request(client_ip, "unit-test", 2, 60)
    assert not allowed and retry_after > 0 and remaining == 0


def test_ai_daily_request_budget_is_shared_and_has_a_hard_ceiling(client, monkeypatch):
    monkeypatch.setattr(main_module, "AI_MAX_DAILY_REQUESTS", 2)
    with SessionLocal() as db:
        assert main_module._reserve_ai_daily_budget(db) == 1
        assert main_module._reserve_ai_daily_budget(db) == 2
        with pytest.raises(HTTPException) as error:
            main_module._reserve_ai_daily_budget(db)
        assert error.value.status_code == 429


def test_production_configuration_fails_closed_without_auth(monkeypatch):
    monkeypatch.setattr(main_module, "IS_PRODUCTION", True)
    monkeypatch.setattr(main_module, "CORS_ALLOWED_ORIGINS", ["https://megavolt-web.onrender.com"])
    monkeypatch.setattr(main_module, "ALLOWED_HOSTS", ["megavolt-api.onrender.com"])
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "false")
    monkeypatch.setenv("MEGAVOLT_AUTH_SECRET", _TEST_AUTH_SECRET)
    monkeypatch.setenv("DATABASE_URL", "postgresql+psycopg://user:pass@localhost/db")
    monkeypatch.setenv("MEGAVOLT_ADMIN_USERNAME", "admin")
    monkeypatch.setenv("MEGAVOLT_ADMIN_PASSWORD", "test-admin-password")
    with pytest.raises(RuntimeError, match="MEGAVOLT_AUTH_ENABLED"):
        main_module.validate_production_security_config()


def test_sqlalchemy_treats_sql_metacharacters_as_data(client, monkeypatch):
    monkeypatch.setenv("MEGAVOLT_AUTH_ENABLED", "false")
    name = "vehicle'); DROP TABLE evs;--"
    created = client.post("/api/evs", json={
        "name": name,
        "battery_capacity_kwh": 40,
        "max_power_kw": 7.2,
    })
    assert created.status_code == 201
    rows = client.get("/api/evs")
    assert rows.status_code == 200
    assert any(row["name"] == name for row in rows.json())
    with SessionLocal() as db:
        assert db.execute(text("SELECT COUNT(*) FROM evs")).scalar_one() == 1
