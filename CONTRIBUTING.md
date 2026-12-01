# Contributing to MegaVolt

Thanks for taking an interest in MegaVolt.

## Before making changes

1. Read the [README](README.md) and [master documentation](documentation.md).
2. Keep changes scoped and explain the motivation.
3. Keep scenario outputs labelled as unverified software outputs, not validated electrical advice.
4. Do not introduce physical-device control or commissioning claims into this prototype.

## Development expectations

- Follow the existing code structure and conventions.
- Validate API inputs and handle errors clearly.
- Add or update automated tests for behavior changes.
- Update documentation when user-facing behavior, configuration or architecture changes.
- Never commit credentials, real personal data, or secrets.

## Validation

Run checks appropriate to the change. See workflows under `.github/workflows/` for automated validation. Do not report a check as passing unless it has actually run and passed.

## Pull requests

Describe the problem, the change, how it was validated, and any known limitations. For UI changes, include screenshots when available; do not fabricate screenshots or results.
