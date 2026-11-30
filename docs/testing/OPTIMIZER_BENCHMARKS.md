# Optimizer Benchmark Protocol

## Purpose
Measure schedule behavior and solver performance using reproducible, clearly identified synthetic scenarios. This protocol does not change the optimizer's objective or constraints.

## Scenario record
For each benchmark, record scenario identifier, data provenance (synthetic), horizon and slot length, site limit, EV count, EV availability/energy/power/priority inputs, solver status and runtime.

## Metrics
Where the result schema provides them, record uncontrolled/coordinated peak (kW), peak reduction (kW and percent), overload slot count/duration, requested/delivered/unmet energy (kWh), completion rate, runtime and solver status.

## Reproducibility
Store scenario inputs or generation seeds, code commit, environment, and raw results. Avoid claims of statistical superiority without a defined baseline, repeat count and methodology. Benchmarks are not measured campus or utility data unless verified sources are explicitly documented.
