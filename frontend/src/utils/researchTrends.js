const METRICS = [
  "peak_reduction_kw",
  "peak_grid_import_kw",
  "mean_fulfillment_percent",
  "unmet_energy_kwh",
  "jain_fairness_index",
];
const CONFIG_FIELDS = ["algorithm_version", "data_provenance"];
const RUN_FIELDS = ["site_limit_kw", "slot_minutes", "ev_count"];

function metricMean(experiment, metric) {
  const value = experiment?.metrics?.distributions?.[metric]?.mean;
  return value == null || !Number.isFinite(Number(value)) ? null : Number(value);
}

function configFor(experiment) {
  const reasons = [];
  for (const field of CONFIG_FIELDS) {
    if (experiment?.[field] == null || experiment[field] === "") {
      reasons.push(`Missing ${field.replaceAll("_", " ")} label.`);
    }
  }
  const runs = experiment?.metrics?.per_run || [];
  if (!runs.length) reasons.push("No per-run configuration snapshots are available.");
  if (runs.some((run) => RUN_FIELDS.some((field) => run?.[field] == null))) {
    reasons.push("One or more runs lack site limit, slot duration, or fleet-size metadata.");
  }
  const signatures = [...new Set(runs.map((run) =>
    RUN_FIELDS.map((field) => String(run?.[field] ?? "missing")).join("|")
  ))].sort();
  if (signatures.length !== 1) reasons.push("Experiment contains mixed or incomplete configurations.");
  return {
    reasons,
    signature: reasons.length ? null : JSON.stringify([
      experiment.algorithm_version,
      experiment.data_provenance,
      signatures[0],
    ]),
    configuration: runs.length && signatures.length === 1 ? {
      site_limit_kw: runs[0].site_limit_kw,
      slot_minutes: runs[0].slot_minutes,
      ev_count: runs[0].ev_count,
      algorithm_version: experiment.algorithm_version,
      data_provenance: experiment.data_provenance,
    } : null,
  };
}

/**
 * Build descriptive time-ordered metric series from saved experiment snapshots.
 * Only experiments with complete, internally consistent configuration metadata
 * are grouped together. This does not infer significance or causality.
 */
export function analyzeResearchTrends(experiments) {
  const groups = new Map();
  const excluded = [];
  const seenIds = new Set();

  for (const experiment of experiments || []) {
    if (!experiment || experiment.id == null || seenIds.has(String(experiment.id))) {
      excluded.push({ id: experiment?.id ?? null, name: experiment?.name ?? "Unknown experiment", reasons: ["Missing or duplicate experiment ID."] });
      continue;
    }
    seenIds.add(String(experiment.id));
    const config = configFor(experiment);
    if (config.reasons.length) {
      excluded.push({ id: experiment.id, name: experiment.name, reasons: config.reasons });
      continue;
    }
    if (!experiment.created_at || !Number.isFinite(Date.parse(experiment.created_at))) {
      excluded.push({ id: experiment.id, name: experiment.name, reasons: ["Missing or invalid experiment timestamp."] });
      continue;
    }
    if (!groups.has(config.signature)) groups.set(config.signature, { configuration: config.configuration, experiments: [] });
    groups.get(config.signature).experiments.push({
      id: experiment.id,
      name: experiment.name,
      created_at: experiment.created_at,
      metrics: Object.fromEntries(METRICS.map((metric) => [metric, metricMean(experiment, metric)])),
      run_count: experiment.run_count ?? (experiment.metrics?.per_run || []).length,
    });
  }

  const compatibleGroups = [...groups.values()].map((group) => ({
    configuration: group.configuration,
    experiments: group.experiments.sort((a, b) =>
      Date.parse(a.created_at) - Date.parse(b.created_at) || String(a.id).localeCompare(String(b.id))
    ),
    metrics: METRICS.filter((metric) => group.experiments.some((item) => item.metrics[metric] !== null)),
  })).filter((group) => group.experiments.length >= 3);

  const tooSmall = [...groups.values()].filter((group) => group.experiments.length < 3);
  for (const group of tooSmall) {
    for (const experiment of group.experiments) {
      excluded.push({
        id: experiment.id,
        name: experiment.name,
        reasons: ["Fewer than three experiments share this exact configuration; no trend series was created."],
      });
    }
  }

  return {
    groups: compatibleGroups,
    excluded,
    experimentCount: (experiments || []).length,
    interpretation: "Chronological descriptive trends only. These series do not establish statistical significance, causality, or algorithm superiority.",
  };
}

function csvCell(value) {
  if (value == null) return "";
  let text = String(value);
  if (/^[\\s\\u0000-\\u001f]*[=+\\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function researchTrendCsv(result, exportedAt = new Date().toISOString()) {
  const columns = ["record_type", "exported_at", "experiment_id", "experiment_name", "created_at", "run_count", "algorithm_version", "data_provenance", "site_limit_kw", "slot_minutes", "ev_count", "metric", "mean_value", "excluded_reasons"];
  const rows = [];
  for (const group of result?.groups || []) {
    for (const experiment of group.experiments) {
      for (const metric of group.metrics) {
        rows.push({
          record_type: "trend_point", exported_at: exportedAt, experiment_id: experiment.id,
          experiment_name: experiment.name, created_at: experiment.created_at, run_count: experiment.run_count,
          ...group.configuration, metric, mean_value: experiment.metrics[metric],
        });
      }
    }
  }
  for (const item of result?.excluded || []) {
    rows.push({ record_type: "excluded_experiment", exported_at: exportedAt, experiment_id: item.id, experiment_name: item.name, excluded_reasons: item.reasons.join("; ") });
  }
  return [columns.join(","), ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(","))].join("\\r\\n");
}

export function researchTrendJson(result, exportedAt = new Date().toISOString()) {
  return JSON.stringify({
    export_schema: "megavolt.research-trends.v1",
    exported_at: exportedAt,
    result,
  }, null, 2);
}
