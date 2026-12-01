# Live coordination demo: data integrity and scope

## Current implementation
- Weather snapshot: Open-Meteo current temperature and relative humidity for Bhubaneswar (20.2961, 85.8245), fetched directly from the browser. It is not a persisted backend feed.
- Replay: an illustrative time-step evening scenario (17:00–23:00 IST).
- EV sessions: explicitly synthetic/fabricated values. No ACN-Data records are currently imported.
- Load profile: illustrative baseline values. The replay is not the existing optimization engine's output and should not be described as a validated optimizer schedule.
- Hardware: no charger or meter is controlled. The page is read-only simulation.

## Data source next steps
1. Add a backend weather proxy and cache to avoid browser-side dependency and enforce timeout/rate handling.
2. Import ACN-Data through its official API / dataset terms, preserving source metadata and timezone conversion.
3. Feed imported sessions into the existing optimizer and validate the resulting schedule against its constraints.
4. Separate live observations, recorded dataset playback, and generated assumptions throughout the UI.
5. Only enable MQTT telemetry on a deployment after broker credentials and secure TLS settings are reviewed.

## Honest demo language
The demo uses a live weather snapshot when Open-Meteo is reachable and replays synthetic EV session inputs. It does not control chargers, ingest real EV sessions, or produce a certified electrical operating plan.
