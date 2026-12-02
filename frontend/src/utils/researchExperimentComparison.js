const METRICS = [
  { key: "peak_reduction_kw", label: "Mean peak reduction", unit: "kW" },
  { key: "mean_fulfillment_percent", label: "Mean EV fulfilment", unit: "%" },
  { key: "peak_grid_import_kw", label: "Mean peak grid import", unit: "kW" },
  { key: "unmet_energy_kwh", label: "Mean unmet EV energy", unit: "kWh" },
];

function configurationProfile(group) {
  const runs = group.metrics?.per_run;
  if (!Array.isArray(runs) || runs.length === 0) return null;
  const counts = new Map();
  for (const run of runs) {
    const fields = [run.ev_count, run.site_limit_kw, run.slot_minutes];
    if (fields.some((value) => value === null || value === undefined || !Number.isFinite(Number(value)))) return null;
    const signature = JSON.stringify({
      ev_count: Number(run.ev_count),
      site_limit_kw: Number(run.site_limit_kw),
      slot_minutes: Number(run.slot_minutes),
    });
    counts.set(signature, (counts.get(signature) || 0) + 1);
  }
  return [...counts.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([configuration, count]) => ({
    configuration: JSON.parse(configuration), run_count: count,
  }));
}

export function compareResearchExperiments(left, right) {
  if (!left || !right || left.id === right.id) throw new Error("Choose two different research experiments.");
  const sameProvenance = left.data_provenance === right.data_provenance;
  const sameAlgorithm = left.algorithm_version === right.algorithm_version;
  const leftConfigurationProfile = configurationProfile(left);
  const rightConfigurationProfile = configurationProfile(right);
  const configurationKnown = leftConfigurationProfile !== null && rightConfigurationProfile !== null;
  const sameConfigurationProfile = configurationKnown &&
    JSON.stringify(leftConfigurationProfile) === JSON.stringify(rightConfigurationProfile);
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
    configurationKnown,
    sameConfigurationProfile,
    leftConfigurationProfile,
    rightConfigurationProfile,
    comparable: sameProvenance && sameAlgorithm && sameConfigurationProfile,
    warnings: [
      ...(!sameProvenance ? ["Data provenance differs between groups."] : []),
      ...(!sameAlgorithm ? ["Algorithm versions differ between groups."] : []),
      ...(!configurationKnown ? ["Run configuration metadata is incomplete; fleet size, site limit and slot duration could not be fully checked."] : []),
      ...(configurationKnown && !sameConfigurationProfile ? ["The groups have different EV fleet-size, site-import-limit or slot-duration configuration profiles."] : []),
      "Group means are descriptive summaries. Different run settings, sample sizes and selected run membership may affect results.",
      "Differences do not establish causality or statistical significance.",
    ],
    metrics,
  };
}
