# Initial Threat Model

| Threat | Impact | Existing/required mitigation | Status |
|---|---|---|---|
| Unauthorized API access | Data exposure or modification | Auth middleware, role checks, test auth-enabled deployment | Requires configuration-specific validation |
| Credential/secrets leakage | Account/service compromise | Environment variables, secret hygiene, rotation | Process requirement |
| Telemetry spoofing/replay | Misleading readings | Schema validation, deduplication keys where supplied; device authentication and trust remain deployment concerns | Partial |
| Audit-ledger rewrite/truncation | Reduced historical integrity | Hash chain and verification; independent checkpoint needed | Known limitation |
| MQTT broker compromise | Invalid or disrupted telemetry | TLS/auth, broker access controls and monitoring | Deployment dependent |
| Prototype mistaken for control system | Electrical risk | Explicit boundary: no charger command path or protection control | Design boundary |

This is an initial project threat register, not a formal risk assessment. Review it when architecture or deployment changes.
