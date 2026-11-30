# Optimizer Mathematical Model (Documentation)

This document describes the existing optimization formulation at a conceptual level. Confirm exact implementation details in `backend/app/optimizer.py` and regression tests. This documentation does not modify or authorize changes to solver objectives or constraints.

## Inputs
- Time slots (t\), slot duration \(\Delta t\).
- Site import limit \(L\).
- Building load \(B_t\).
- EV request set with availability, power limit, energy request and priority.

## Decision variable
\(p_{i,t}\) is modeled EV charging power for EV \(i\) in slot \(t\), represented with integer units internally to avoid floating point feasibility errors.

## Capacity constraint
\[
B_t + \sum_i p_{i,t} \le L
\]

## Availability and power bounds
For each EV, charging power is bounded by its request-specific maximum and is zero outside its arrival/departure window. The exact constraint and discretization implementation should be checked against the source.

## Energy accounting
Delivered energy is accumulated across charging slots using slot duration. Any shortfall relative to requested energy is reported rather than hidden.

## Objective and implementation fidelity
The exact objective coefficients, priority weighting, variable bounds and solver settings are implementation details. Do not invent or claim a complete formal objective here without source review. The optimizer remains unchanged in the current audit-ledger hardening PR.

## Safety boundary
This is a scheduling model for software scenarios. It is not a power-flow, protection-coordination, relay-setting or real charger-control model.
