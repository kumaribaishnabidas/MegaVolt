const COLUMNS = [
  "record_type", "group_label", "experiment_id", "experiment_name", "description",
  "created_at", "algorithm_version", "data_provenance", "run_count", "source_run_ids",
  "run_id", "run_created_at", "solver_status", "run_provenance", "site_limit_kw",
  "slot_minutes", "ev_count", "metric", "value", "count", "mean", "median",
  "sample_stddev", "min", "max", "first_mean", "second_mean", "second_minus_first",
  "first_count", "second_count", "first_sample_stddev", "second_sample_stddev",
];

function csvCell(value) {
  if (value === null || value === undefined) return '""';
  let text = String(value);
  if (typeof value === "string" && /^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function groupRows(group, label) {
  const base = {
    group_label: label, experiment_id: group.id, experiment_name: group.name,
    description: group.description, created_at: group.created_at,
    algorithm_version: group.algorithm_version, data_provenance: group.data_provenance,
    run_count: group.run_count, source_run_ids: (group.source_run_ids || []).join(";"),
  };
  const rows = [{ ...base, record_type: "experiment" }];
  for (const run of group.metrics?.per_run || []) {
    for (const [metric, value] of Object.entries(run.metrics || {})) {
      rows.push({
        ...base, record_type: "run_metric", run_id: run.run_id,
        run_created_at: run.created_at, solver_status: run.solver_status,
        run_provenance: run.data_provenance, site_limit_kw: run.site_limit_kw,
        slot_minutes: run.slot_minutes, ev_count: run.ev_count, metric, value,
      });
    }
  }
  for (const [metric, stats] of Object.entries(group.metrics?.distributions || {})) {
    rows.push({
      ...base, record_type: "distribution", metric, count: stats.count,
      mean: stats.mean, median: stats.median, sample_stddev: stats.sample_stddev,
      min: stats.min, max: stats.max,
    });
  }
  return rows;
}

export function buildResearchComparisonCsv(left, right, comparison, exportedAt = new Date().toISOString()) {
  if (!left || !right || !comparison) throw new Error("Two research groups and their comparison are required.");
  const rows = [
    ...groupRows(left, "first"), ...groupRows(right, "second"),
    ...comparison.metrics.map((metric) => ({
      record_type: "comparison", metric: metric.key, first_mean: metric.left,
      second_mean: metric.right, second_minus_first: metric.difference,
      first_count: metric.leftCount, second_count: metric.rightCount,
      first_sample_stddev: metric.leftStddev, second_sample_stddev: metric.rightStddev,
    })),
    {
      record_type: "report_metadata",
      description: "Exported at " + exportedAt + "; source commit SHA is not present in the saved research-group record.",
      data_provenance: String(left.data_provenance) + " vs " + String(right.data_provenance),
      algorithm_version: String(left.algorithm_version) + " vs " + String(right.algorithm_version),
    },
  ];
  return [COLUMNS.join(","), ...rows.map((row) => COLUMNS.map((column) => csvCell(row[column])).join(","))].join("\r\n");
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function groupSection(group, label) {
  const runRows = (group.metrics?.per_run || []).map((run) =>
    "<tr><td>" + escapeHtml(run.run_id) + "</td><td>" + escapeHtml(run.created_at) +
    "</td><td>" + escapeHtml(run.solver_status) + "</td><td>" + escapeHtml(run.data_provenance) +
    "</td><td>" + escapeHtml(run.ev_count) + "</td><td>" + escapeHtml(run.site_limit_kw) +
    "</td><td>" + escapeHtml(run.slot_minutes) + "</td></tr>"
  ).join("");
  const distributionRows = Object.entries(group.metrics?.distributions || {}).map(([key, stats]) =>
    "<tr><td>" + escapeHtml(key) + "</td><td>" + escapeHtml(stats.count) +
    "</td><td>" + (stats.mean == null ? "Unavailable" : escapeHtml(stats.mean)) +
    "</td><td>" + (stats.median == null ? "Unavailable" : escapeHtml(stats.median)) +
    "</td><td>" + (stats.sample_stddev == null ? "Unavailable" : escapeHtml(stats.sample_stddev)) +
    "</td><td>" + (stats.min == null ? "Unavailable" : escapeHtml(stats.min)) +
    "</td><td>" + (stats.max == null ? "Unavailable" : escapeHtml(stats.max)) + "</td></tr>"
  ).join("");
  return "<section><h2>" + escapeHtml(label) + ": " + escapeHtml(group.name) + "</h2>" +
    "<p><b>ID:</b> " + escapeHtml(group.id) + " · <b>Created:</b> " + escapeHtml(group.created_at) +
    " · <b>Algorithm:</b> " + escapeHtml(group.algorithm_version) +
    " · <b>Provenance:</b> " + escapeHtml(group.data_provenance) +
    " · <b>Runs:</b> " + escapeHtml(group.run_count) +
    "<br><b>Source run IDs:</b> " + escapeHtml((group.source_run_ids || []).join(", ")) +
    "<br><b>Description:</b> " + escapeHtml(group.description) + "</p>" +
    "<h3>Run membership and assumptions</h3><table><thead><tr><th>Run</th><th>Created</th><th>Solver</th><th>Provenance</th><th>EVs</th><th>Site limit (kW)</th><th>Slot (min)</th></tr></thead><tbody>" +
    (runRows || "<tr><td colspan='7'>Per-run metadata unavailable in this saved group.</td></tr>") +
    "</tbody></table><h3>Metric distributions</h3><table><thead><tr><th>Metric</th><th>n</th><th>Mean</th><th>Median</th><th>Sample SD</th><th>Min</th><th>Max</th></tr></thead><tbody>" +
    (distributionRows || "<tr><td colspan='7'>No distribution metrics saved.</td></tr>") +
    "</tbody></table></section>";
}

export function buildResearchComparisonPrintHtml(left, right, comparison, exportedAt = new Date().toISOString()) {
  if (!left || !right || !comparison) throw new Error("Two research groups and their comparison are required.");
  const rows = comparison.metrics.map((metric) =>
    "<tr><td>" + escapeHtml(metric.label) + "</td><td>" + escapeHtml(metric.left) +
    "</td><td>" + escapeHtml(metric.right) + "</td><td>" + escapeHtml(metric.difference) +
    "</td><td>" + escapeHtml(metric.leftCount) + "</td><td>" + escapeHtml(metric.rightCount) +
    "</td></tr>"
  ).join("");
  const warnings = comparison.warnings.map((warning) => "<li>" + escapeHtml(warning) + "</li>").join("");
  return "<!doctype html><html><head><meta charset='utf-8'><title>MegaVolt research comparison</title>" +
    "<style>body{font:12px Arial,sans-serif;color:#172033;margin:24px}h1{font-size:22px}h2{font-size:17px;margin-top:28px}h3{font-size:13px;margin-top:18px}table{width:100%;border-collapse:collapse;margin:8px 0 18px}th,td{border:1px solid #cbd5e1;padding:6px;text-align:left;vertical-align:top}th{background:#eef2f7}p,li{line-height:1.45}.muted{color:#475569}.notice{border:1px solid #94a3b8;padding:10px;margin:14px 0}@media print{body{margin:12mm}section{break-inside:avoid}table{font-size:10px}h2,h3{break-after:avoid}}</style></head><body>" +
    "<h1>MegaVolt · Research experiment comparison</h1><p class='muted'>Exported: " + escapeHtml(exportedAt) +
    " · First group: " + escapeHtml(left.id) + " · Second group: " + escapeHtml(right.id) + "</p>" +
    "<div class='notice'><b>Comparability:</b> " + (comparison.comparable ? "Matching provenance and algorithm version" : "Differences detected") +
    "<br>Source commit SHA is not included in these persisted group records. Review source repository history separately if revision provenance is required.</div>" +
    "<h2>Group comparison</h2><table><thead><tr><th>Metric</th><th>First mean</th><th>Second mean</th><th>Second − first</th><th>First n</th><th>Second n</th></tr></thead><tbody>" +
    rows + "</tbody></table><h3>Interpretation notes</h3><ul>" + warnings + "</ul>" +
    groupSection(left, "First group") + groupSection(right, "Second group") +
    "<p class='muted'>This report contains persisted summary statistics and per-run metadata only. It is descriptive research evidence, not causal proof, a statistical significance test, a certified electrical study, or an operating instruction. Missing metrics remain unavailable rather than being treated as zero.</p>" +
    "</body></html>";
}
