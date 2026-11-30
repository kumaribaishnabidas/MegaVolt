"""Optional Resend email delivery for MegaVolt operational alerts.

The API key is backend-only. Delivery errors are logged without exposing
credentials or interrupting optimization and telemetry ingestion.
"""
import json
import logging
import os
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

logger = logging.getLogger(__name__)

RESEND_API_KEY = os.getenv("RESEND_API_KEY", "").strip()
RESEND_FROM_EMAIL = os.getenv("RESEND_FROM_EMAIL", "").strip()
ALERT_RECIPIENT_EMAIL = os.getenv("ALERT_RECIPIENT_EMAIL", "").strip()
RESEND_API_URL = "https://api.resend.com/emails"
ALERTS_ENABLED = bool(RESEND_API_KEY and RESEND_FROM_EMAIL and ALERT_RECIPIENT_EMAIL)


def send_alert(subject: str, message: str) -> bool:
    """Send one plain-text operational alert. Return False on disabled/failure."""
    if not ALERTS_ENABLED:
        return False
    payload = {
        "from": RESEND_FROM_EMAIL,
        "to": [ALERT_RECIPIENT_EMAIL],
        "subject": subject[:180],
        "text": message[:10000],
    }
    request = Request(
        RESEND_API_URL,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {RESEND_API_KEY}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=8) as response:
            if 200 <= response.status < 300:
                return True
            logger.warning("Resend returned HTTP status %s.", response.status)
            return False
    except HTTPError as exc:
        logger.warning("Resend rejected an alert (HTTP %s).", exc.code)
    except (URLError, TimeoutError, OSError) as exc:
        logger.warning("Resend delivery failed: %s", type(exc).__name__)
    except Exception:
        logger.exception("Unexpected error while sending a Resend alert.")
    return False


def notification_status() -> dict:
    return {
        "enabled": ALERTS_ENABLED,
        "provider": "resend",
        "configured": bool(RESEND_API_KEY and RESEND_FROM_EMAIL and ALERT_RECIPIENT_EMAIL),
    }
