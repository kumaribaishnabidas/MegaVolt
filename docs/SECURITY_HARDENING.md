# MegaVolt security baseline

This document records the security controls implemented in the software prototype and the deployment-owner actions that still require access to external provider or database consoles. It is not a penetration-test certificate or a claim of production certification.

## Implemented controls

| Check | Current control |
|---|---|
| Hide API keys | Provider credentials are read by the backend only. Do not use a `VITE_` prefix for secrets. |
| Environment variables | Production startup fails if the database URL, authentication secret, authentication switch, CORS allowlist, host allowlist, or administrator sign-in configuration is missing. |
| Keys in Git | `.env`, environment-specific files, private keys and secret folders are ignored. Gitleaks scans tracked files and repository history in CI. |
| Protect admin routes | Production API authentication is mandatory; role middleware and administrator-only audit routes remain active. |
| Add auth | Production sign-in uses a signed, short-lived session in an HttpOnly cookie. Bearer-token compatibility remains for direct API clients; production browser sign-in responses do not expose the token. |
| Check user permissions | Existing viewer/operator/admin and isolated demo-role checks remain enforced server-side. |
| Sanitize user inputs | Pydantic constraints and explicit validation remain on EV, simulation, telemetry and assistant inputs. Multipart bodies are rejected because no upload feature exists. |
| Protect against XSS | React renders text as text; the static site receives a restrictive Content-Security-Policy and API responses receive defensive headers. |
| SQL injection | Database operations use SQLAlchemy bound parameters/ORM expressions. CodeQL and backend tests run in CI. |
| Check DB rules | Production requires an explicit PostgreSQL connection string. The app does not silently fall back to a development database. |
| Add rate limiting | API: 240 requests/minute per client; auth endpoints: 10 per 5 minutes; AI endpoints: 8 per minute. Shared demo-login and daily AI limits use PostgreSQL. |
| Set spend cap | AI is limited to 100 requests per UTC day across instances and 1,200 completion tokens per request by default. This is a usage ceiling, not a precise currency-denominated cap. |
| Secure file uploads | No file-upload route is currently exposed; multipart API requests are rejected and request bodies are limited to 1 MB. |
| CSRF protection | Cookie-authenticated state changes require a double-submit CSRF token and an allowed Origin. Bearer-token clients are not ambient-cookie authenticated. |
| Check CORS settings | Production CORS requires explicit HTTPS origins; wildcard origins are rejected. Only required methods and headers are allowed. |
| Enable HTTPS | Render provides HTTPS termination. Production session cookies are Secure and API responses set HSTS when the request is HTTPS. |
| Add security headers | Static site and API set CSP, frame protection, MIME sniffing protection, referrer policy and permissions policy. |
| Secure cookies | Session cookie is HttpOnly, Secure in production, SameSite=Lax, scoped to `/api`, and expires with the signed session. CSRF cookie is separate and non-HttpOnly by design. |
| Disable debug mode | Production FastAPI debug is disabled; interactive API docs and OpenAPI endpoints are disabled in production. |
| Check production settings | Production startup validates auth, secret length, database URL, HTTPS CORS origins, host allowlist and administrator access. Backend Docker image runs as a non-root user. |

## Operational limits and follow-up

1. **Provider billing:** the 100-call/day limit and 1,200-token output ceiling constrain application usage. Set a separate hard spending limit and alerts in the AI provider dashboard; exact currency cost depends on provider/model pricing and is not inferred by MegaVolt.
2. **Rate-limit scaling:** general per-IP request windows are process-local. They are suitable for the current single-instance deployment, but a multi-instance deployment must move them to a shared Redis or equivalent store. The daily AI allowance and demo-login allowance are PostgreSQL-backed.
3. **Database least privilege:** Render's provisioned connection string is used. Before handling real customer data, create a dedicated least-privilege application role and verify backup/restore, network access and database access policies in the database console. This cannot be safely changed by an application commit alone.
4. **Secret rotation:** if Gitleaks finds a credential in current files or Git history, revoke and rotate it in its provider first. Deleting it from the latest commit does not invalidate a leaked key or remove it from Git history.
5. **Cookie domains:** the current Render frontend and API are same-site subdomains, so SameSite=Lax is used. If the frontend/API move to different sites, reassess cookie policy and browser third-party-cookie behavior before changing it.
6. **Uploads:** uploads are not a supported product feature. If added later, introduce explicit file-type allowlists, size limits, malware scanning, private object storage, randomized object names and authorization checks before enabling multipart requests.
7. **Security review:** run an external penetration test and review the legal/privacy notices before a public commercial launch.

## Required production environment

- `APP_ENV=production`
- `MEGAVOLT_AUTH_ENABLED=true`
- `MEGAVOLT_AUTH_SECRET`: randomly generated, at least 32 bytes
- `MEGAVOLT_ADMIN_USERNAME` and `MEGAVOLT_ADMIN_PASSWORD`, or an explicitly approved Google administrator
- `DATABASE_URL`: managed PostgreSQL connection string
- `CORS_ALLOWED_ORIGINS`: explicit HTTPS frontend origin(s), no wildcard
- `ALLOWED_HOSTS`: explicit API host(s), no wildcard
- `AUTH_COOKIE_SAMESITE=lax`
- `AI_MAX_DAILY_REQUESTS=100`
- `AI_MAX_COMPLETION_TOKENS=1200`

Never commit real values. Configure secrets in the Render environment settings or a local ignored `.env` file.
