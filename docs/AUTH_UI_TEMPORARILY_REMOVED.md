# MegaVolt Authentication UI — Temporary Removal

The login, sign-in, sign-up and registration screens have been temporarily removed from the active frontend entry flow at the owner's request.

- The dashboard is currently opened directly.
- Backend authentication endpoints and related security code are intentionally retained.
- The original frontend entry file and Login component were preserved in `docs/auth-ui-temporary-backup/App-auth-enabled.jsx` for restoration.
- This is a temporary presentation change for the software prototype, not a security change. Do not expose sensitive data or production services as a result.

To restore the previous frontend authentication flow, restore the preserved App entry file and Login component from the backup, then review routing/configuration before deploying.
