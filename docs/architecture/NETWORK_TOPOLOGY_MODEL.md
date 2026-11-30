# Conceptual Network Topology Model

## Implemented software model endpoint
- `POST /api/model/topology/validate`: validates unique node identifiers, parent references and parent-cycle absence for a caller-supplied conceptual hierarchy.
- Accepted conceptual node types are context, site, meter group, load group and software EV group.
- Output identifies root nodes and states the software-model boundary.

## Purpose and limitations
This is a hierarchy/relationship validation model for software visualization. It is not electrical design software and does not model voltage, power-flow, impedance, protection, transformer sizing, fault current or physical network behavior. It does not connect to or control equipment.

## Future work
Topology visualization, scenario-linked synthetic aggregation and provenance-aware comparison remain planned. User-supplied values remain unverified and must not be interpreted as electrical design ratings.
