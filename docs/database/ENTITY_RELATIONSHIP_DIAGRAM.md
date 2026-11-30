# Entity Relationship Diagram (Current ORM Overview)

The following is a conceptual relationship overview of currently inspected ORM entities. Some entities are independent tables rather than relationally linked via foreign keys.

```mermaid
erDiagram
    EV {
      int id PK
      string name
      float battery_capacity_kwh
      float max_power_kw
      int arrival_slot
      int departure_slot
      float required_energy_kwh
      float priority
    }
    SITE_CONFIG {
      int id PK
      float site_limit_kw
      int slot_minutes
    }
    LOAD_POINT {
      int id PK
      int slot UK
      float building_load_kw
    }
    SIMULATION_RUN {
      int id PK
      datetime created_at
      string simulation_type
      string data_provenance
      string solver_status
      int ev_count
      json metrics_json
      json result_json
    }
    TELEMETRY_READING {
      int id PK
      string device_id
      string device_type
      datetime measured_at
      datetime received_at
      float power_kw
    }
    OPERATIONAL_EVENT {
      int id PK
      string event_type
      string severity
      string status
      datetime created_at
    }
    AUDIT_LEDGER_ENTRY {
      int id PK
      string scope_key
      int sequence_number
      string event_type
      string previous_hash
      string current_hash
    }
```

This diagram is an entity inventory, not a claim of foreign-key relationships. Validate model and migration definitions before modifying schema.
