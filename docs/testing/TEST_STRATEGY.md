# Test Strategy

## Layers
- Unit tests: optimizer, validation, analytical functions and helper logic.
- API tests: request validation, endpoint behavior, persistence, authentication/roles and errors.
- Integration tests: database-backed workflows and migration compatibility.
- Frontend tests: components, state, API handling and key interactions.
- Docker/deployment checks: environment and service integration.
- Benchmark tests: documented reproducible scenarios and metrics.

## Evidence discipline
Record the commit SHA, workflow/run or command, environment, results and limitations. Do not call a check passed unless its evidence is available. Hardware, broker and real-world telemetry tests must be explicitly separated from simulated tests.
