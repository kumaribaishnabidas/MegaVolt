function safeCell(value) {
  const text = value == null ? "" : String(value);
  const protectedText = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
  return '"' + protectedText.replace(/"/g, '""') + '"';
}

export function buildEveningPeakComparisonCsv(left, right, comparison) {
  if (!left || !right || left.id === right.id || !comparison?.metrics) {
    throw new Error("Choose two different saved benchmark runs before exporting.");
  }
  const rows = [
    ["section", "item", "first_run", "second_run", "difference", "unit", "notes"],
    ["metadata", "report_type", "Evening-peak benchmark comparison", "", "", "", "Descriptive summary; not a controlled experiment."],
    ["metadata", "data_provenance", left.data_provenance || "synthetic_demo", right.data_provenance || "synthetic_demo", "", "", "Synthetic scenario outputs, not measured-site evidence."],
    ["metadata", "run_id", left.id, right.id, "", "", ""],
    ["metadata", "run_name", left.name, right.name, "", "", ""],
    ["metadata", "scenario", left.scenario, right.scenario, "", "", ""],
    ["metadata", "solver_status", left.solver_status, right.solver_status, "", "", ""],
    ["metadata", "solver_seed", left.solver_seed, right.solver_seed, "", "", ""],
    ["metadata", "commit_sha", left.commit_sha || "", right.commit_sha || "", "", "", ""],
    ["metadata", "created_at", left.created_at || "", right.created_at || "", "", "", ""],
  ];
  for (const item of comparison.configuration || []) {
    rows.push(["configuration", item.label, item.left ?? "", item.right ?? "", "", "", item.matches ? "Match" : "Different or missing"]);
  }
  for (const metric of comparison.metrics) {
    rows.push(["metric", metric.label, metric.left ?? "", metric.right ?? "", metric.difference ?? "", metric.unit, "Second run minus first run"]);
  }
  rows.push(["limitations", "electrical_estimates", "", "", "", "", "Voltage-drop and hotspot values are simplified screening estimates, not certified load-flow, protection, or equipment-life calculations."]);
  rows.push(["limitations", "comparison", "", "", "", "", "Differences in scenario assumptions reduce like-for-like comparability. No causal or statistical-significance claim is made."]);
  return rows.map((row) => row.map(safeCell).join(",")).join("\r\n") + "\r\n";
}
