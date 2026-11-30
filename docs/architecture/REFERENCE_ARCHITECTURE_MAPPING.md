# Reference Architecture Mapping for MegaVolt

## Scope and terminology
The three supplied reference diagrams depict physical EV charging infrastructure. MegaVolt currently remains a software prototype with simulation and receive-only telemetry paths. This mapping proposes software representations of those three concepts; it does not claim physical equipment is installed or connected.

## Reference 1: Load management with grid, transformer, PV, battery and EV network
**Software representation:** scenario model of grid import capacity, modeled transformer capacity, synthetic PV profile, storage state/limits, building demand and EV charging requests. Users may compare baseline and coordinated scenario results. All PV/storage values are simulated unless marked user-provided-unverified.

**Boundary:** no inverter, battery, transformer, relay or charger commands. Model assumptions must be visible and outputs advisory.

## Reference 2: Remote monitoring site with edge device, communication, sensors and cloud
**Software representation:** device inventory, simulated telemetry source, monitoring dashboard, freshness/status indicators, simulated fault/stale-data scenarios, configuration records and a future adapter interface. The existing MQTT subscriber remains receive-only.

**Boundary:** do not claim PLC, RS485, LTE, door sensor, fan, firmware update, remote-control or physical maintenance integration. No device-control commands or remotely executable firmware/config actions.

## Reference 3: Distribution network, AMI hub, smart meters and charging piles
**Software representation:** topology/asset model for a conceptual network hierarchy, simulated meter observations and aggregated network load; scenario aggregation may feed software scheduling inputs only after user selection and validation.

**Boundary:** the model is not a power-flow solver, certified network model or real AMI. Voltage, transformer and feeder behavior are not asserted without verified inputs and validated calculation methods. No PLC or meter control.

## Proposed modules (staged)
1. Scenario asset model and synthetic profile generators.
2. Monitoring dashboard and telemetry provenance/freshness.
3. Network topology editor/viewer and simulated aggregation.
4. Scenario integration into existing optimizer input, only with explicit selection and no change to optimizer constraints/objectives in the current audit-hardening work.
5. Tests, benchmark protocol and documentation.

This document is a roadmap and mapping, not evidence that these modules are implemented.
