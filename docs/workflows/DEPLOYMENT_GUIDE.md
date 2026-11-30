# Deployment Guide

## Local development
The repository README currently documents `docker compose up --build` and the local dashboard/API addresses. Refer to the root master document and compose configuration for canonical setup.

## Deployment checklist
- [ ] Confirm environment variables and secret handling.
- [ ] Review authentication configuration and roles.
- [ ] Configure allowed origins.
- [ ] Configure PostgreSQL persistence and backups.
- [ ] If MQTT is enabled, review broker, credentials, TLS and topic permissions.
- [ ] Apply/verify migrations.
- [ ] Run available backend, frontend and integration checks.
- [ ] Verify health/readiness endpoints.
- [ ] Label synthetic/demo data and disable unintended demo exposure.
- [ ] Record deployment target, commit and verification evidence.

Deployment is not verified merely because configuration files exist.
