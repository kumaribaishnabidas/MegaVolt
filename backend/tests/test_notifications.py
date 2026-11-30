import json
from io import BytesIO

from app import notifications


class FakeResponse:
    status = 200

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def test_send_alert_posts_to_resend_without_exposing_key_in_payload(monkeypatch):
    captured = {}
    monkeypatch.setattr(notifications, "ALERTS_ENABLED", True)
    monkeypatch.setattr(notifications, "RESEND_API_KEY", "re_test_secret")
    monkeypatch.setattr(notifications, "RESEND_FROM_EMAIL", "alerts@example.com")
    monkeypatch.setattr(notifications, "ALERT_RECIPIENT_EMAIL", "operator@example.com")

    def fake_urlopen(request, timeout):
        captured["url"] = request.full_url
        captured["headers"] = dict(request.header_items())
        captured["payload"] = json.loads(request.data.decode("utf-8"))
        captured["timeout"] = timeout
        return FakeResponse()

    monkeypatch.setattr(notifications, "urlopen", fake_urlopen)
    assert notifications.send_alert("Test alert", "Test body") is True
    assert captured["url"] == notifications.RESEND_API_URL
    assert captured["headers"]["Authorization"] == "Bearer re_test_secret"
    assert captured["payload"] == {
        "from": "alerts@example.com",
        "to": ["operator@example.com"],
        "subject": "Test alert",
        "text": "Test body",
    }
    assert captured["timeout"] == 8


def test_send_alert_is_disabled_without_complete_configuration(monkeypatch):
    monkeypatch.setattr(notifications, "ALERTS_ENABLED", False)
    assert notifications.send_alert("Ignored", "No delivery") is False


def test_send_alert_handles_provider_failure_without_raising(monkeypatch):
    monkeypatch.setattr(notifications, "ALERTS_ENABLED", True)

    def failing_urlopen(request, timeout):
        raise TimeoutError("provider timeout")

    monkeypatch.setattr(notifications, "urlopen", failing_urlopen)
    assert notifications.send_alert("Test alert", "Test body") is False


def test_notification_status_does_not_expose_provider_credentials(monkeypatch):
    monkeypatch.setattr(notifications, "ALERTS_ENABLED", True)
    monkeypatch.setattr(notifications, "RESEND_API_KEY", "private-api-key")
    monkeypatch.setattr(notifications, "RESEND_FROM_EMAIL", "alerts@example.com")
    monkeypatch.setattr(notifications, "ALERT_RECIPIENT_EMAIL", "operator@example.com")
    status = notifications.notification_status()
    assert status == {"enabled": True, "provider": "resend", "configured": True}
    assert "private-api-key" not in str(status)
