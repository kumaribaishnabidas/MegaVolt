# Conceptual Network Topology Model

## Purpose
Represent a modeled hierarchy (grid context → transformer → site → meters/load groups → EV charging endpoints) for visualization and synthetic scenario analysis. This model is not electrical design software.

## Proposed entity relationships
- NetworkNode: stable ID, label, node type, parent node, provenance and display metadata.
- NetworkScenario: scenario ID, selected topology and scenario provenance.
- MeterProfile: meter/node ID and timestamped synthetic or user-provided-unverified observations.
- ChargingEndpoint: software EV request identity and model parameters; not a physical control target.

## Validation rules for the model
- IDs unique within the scenario.
- Parent references exist and cycles are rejected.
- Numeric observations are finite and non-negative where that convention applies.
- Synthetic and user-provided-unverified data remain explicitly labeled.
- Topology values are not treated as measured voltage, protection settings, fault current or power-flow results.

## Future implementation status
**Planned, not implemented.** Add models, API, UI and test coverage only in a separate feature milestone after review.
