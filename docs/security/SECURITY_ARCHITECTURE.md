# Security Architecture Overview

Security controls must be verified in code and configuration before release.

- API access/role middleware and token validation are present in the backend; review the current configuration and auth-enabled behavior.
- CORS origins are configuration-driven.
- MQTT is optional and supports credentials/TLS configuration; deployment hardening and broker settings require validation.
- Audit records contain bounded metadata; avoid logging submitted payloads, credentials or sensitive data.
- Database and deployment secrets must be supplied through environment configuration, not committed.
- This prototype is not a safety-certified electrical control system and must not be used as a substitute for protective devices.

See [Threat Model](THREAT_MODEL.md) and [Audit Ledger Hardening](../AUDIT_LEDGER_HARDENING.md).
