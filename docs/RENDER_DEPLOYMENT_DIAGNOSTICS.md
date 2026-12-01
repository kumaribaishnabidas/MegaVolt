# MegaVolt Render Deployment Diagnostics

This guide records the repository's Render Blueprint configuration and a safe checklist for diagnosing the public web deployment.

## Expected service layout

The checked-in `render.yaml` defines:

- **`megavolt-web`** — Render static site rooted at `frontend`; build command `npm install && npm run build`; publish directory `dist`; SPA fallback rewrites requests to `/index.html`.
- **`megavolt-api`** — Docker web service rooted at `backend`; health check path `/health/ready`.
- **`megavolt-db`** — PostgreSQL database referenced by the API's `DATABASE_URL`.

The frontend build uses `VITE_API_URL` to select the API base URL. The blueprint currently sets it to `https://megavolt-api.onrender.com`. This variable is embedded during frontend build; changing it requires a new build/deploy.

## Check the public site

1. Open the web service URL from the Render Dashboard.
2. Record the response or browser error and its HTTP status.
3. In the Render Dashboard, inspect the service's Events and Deploys pages for the last deployment and its status.
4. Inspect build logs and runtime logs for errors; avoid sharing credentials or secret environment values.
5. Verify the static service build command and publish directory match the Blueprint.
6. Verify the API service is live and its `/health` endpoint returns a healthy response.
7. Verify `/health/ready` succeeds and reports database readiness.
8. Verify the frontend service's build-time `VITE_API_URL` points to the API service URL.
9. Verify API `CORS_ALLOWED_ORIGINS` includes the exact public frontend origin.
10. If a fix is needed, review it in a branch and confirm a successful deploy before updating the project Website field.

## Repository configuration notes

- Static-site rewrite configuration is present in `render.yaml`.
- The API Dockerfile binds to `0.0.0.0` and uses `PORT` (default 10000).
- The API exposes `/health` and database readiness at `/health/ready`.
- The API service's `DATABASE_URL` is supplied from the Render database Blueprint reference.
- `MQTT_ENABLED` is disabled in the Blueprint; this guide does not enable external device integration.

## Limits of this guide

Repository configuration cannot establish whether a service is currently suspended, its deployed commit, the contents of its logs, the state of its database, or whether the live URL is reachable. Those checks require the Render service dashboard or service owner-provided evidence.
