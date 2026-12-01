const CSV_COLUMNS = [
  "record_type", "experiment_id", "experiment_name", "description", "algorithm_version",
  "data_provenance", "run_count", "source_run_ids", "exported_at", "run_id",
  "run_created_at", "solver_status", "run_provenance", "site_limit_kw", "slot_minutes",
  "ev_count", "metric", "value", "count", "mean", "median", "sample_stddev", "min", "max",
];

function csvValue(value) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if ("=+@-".includes(text[0]) || text.charCodeAt(0) === 9 || text.charCodeAt(0) === 13) text = "\'" + text;
  return `"${text.replace(/"/g, '""')}"`;
}

export function researchExperimentCsv(experiment, exportedAt = new Date().toISOString()) {
  const rows = [];
  const base = {
    experiment_id: experiment.id,
    experiment_name: experiment.name,
    description: experiment.description,
    algorithm_version: experiment.algorithm_version,
    data_provenance: experiment.data_provenance,
    run_count: experiment.run_count,
    source_run_ids: (experiment.source_run_ids || []).join(";"),
    exported_at: exportedAt,
  };
  rows.push({ ...base, record_type: "experiment" });

  for (const run of experiment.metrics?.per_run || []) {
    for (const [metric, value] of Object.entries(run.metrics || {})) {
      rows.push({
        ...base,
        record_type: "run_metric",
        run_id: run.run_id,
        run_created_at: run.created_at,
        solver_status: run.solver_status,
        run_provenance: run.data_provenance,
        site_limit_kw: run.site_limit_kw,
        slot_minutes: run.slot_minutes,
        ev_count: run.ev_count,
        metric,
        value,
      });
    }
  }

  for (const [metric, stats] of Object.entries(experiment.metrics?.distributions || {})) {
    rows.push({
      ...base,
      record_type: "distribution",
      metric,
      count: stats.count,
      mean: stats.mean,
      median: stats.median,
      sample_stddev: stats.sample_stddev,
      min: stats.min,
      max: stats.max,
    });
  }

  return [
    CSV_COLUMNS.join(","),
    ...rows.map((row) => CSV_COLUMNS.map((column) => csvValue(row[column])).join(",")),
  ].join("\r\n");
}

export function researchExperimentJson(experiment, exportedAt = new Date().toISOString()) {
  return JSON.stringify({
    export_schema: "megavolt.research-experiment.v1",
    exported_at: exportedAt,
    experiment,
  }, null, 2);
}
