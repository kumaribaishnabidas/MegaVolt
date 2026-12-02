const METRICS = [
  { key: "peak_reduction_kw", label: "Mean peak reduction", unit: "kW" },
  { key: "mean_fulfillment_percent", label: "Mean EV fulfilment", unit: "%" },
  { key: "peak_grid_import_kw", label: "Mean peak grid import", unit: "kW" },
  { key: "unmet_energy_kwh", label: "Mean unmet EV energy", unit: "kWh" },
];

export function compareResearchExperiments(left, right) {
  if (!left || !right || left.id === right.id) throw new Error("Choose two different research experiments.");
  const sameProvenance = left.data_provenance === right.data_provenance;
  const sameAlgorithm = left.algorithm_version === right.algorithm_version;
  const metrics = METRICS.map((metric) => {
    const a = left.metrics?.distributions?.[metric.key];
    const b = right.metrics?.distributions?.[metric.key];
    const first = a?.mean == null ? null : Number(a.mean);
    const second = b?.mean == null ? null : Number(b.mean);
    return {
      ...metric,
      left: first !== null && Number.isFinite(first) ? first : null,
      right: second !== null && Number.isFinite(second) ? second : null,
      difference: first !== null && second !== null && Number.isFinite(first) && Number.isFinite(second) ? second - first : null,
      leftCount: a?.count ?? 0,
      rightCount: b?.count ?? 0,
      leftStddev: a?.sample_stddev ?? null,
      rightStddev: b?.sample_stddev ?? null,
    };
  });
  return {
    sameProvenance,
    sameAlgorithm,
    comparable: sameProvenance && sameAlgorithm,
    warnings: [
      ...(!sameProvenance ? ["Data provenance differs between groups."] : []),
      ...(!sameAlgorithm ? ["Algorithm versions differ between groups."] : []),
      "Group means are descriptive summaries. Different run settings, sample sizes and selected run membership may affect results.",
      "Differences do not establish causality or statistical significance.",
    ],
    metrics,
  };
}
