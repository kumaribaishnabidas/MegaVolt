function safeCsvCell(value) {
  const text = value == null ? "" : String(value);
  const protectedText = /^[=+@\-\t\r]/.test(text) ? `'${text}` : text;
  return `"${protectedText.replace(/"/g, '""')}"`;
}

export function buildForecastComparisonCsv(runs, comparison) {
  if (!Array.isArray(runs) || runs.length < 2 || !comparison?.metrics) {
    throw new Error("A comparison of at least two saved runs is required.");
  }
  const rows = [
    ["record_type", "run_id", "run_name", "created_at", "dataset_sha256", "model_version", "min_train_size", "horizon", "step_size", "metric", "value", "delta_vs_first_run", "fold", "training_slots", "test_start", "test_end"],
  ];
  for (const run of runs) {
    const config = run.configuration || {};
    for (const metric of comparison.metrics) {
      const item = metric.values.find((value) => value.runId === run.id);
      const baseline = metric.values[0]?.value;
      const delta = item?.value == null || baseline == null ? "" : Number(item.value) - Number(baseline);
      rows.push([
        "aggregate_metric", run.id, run.name, run.created_at, run.dataset_sha256,
        run.model_version, config.min_train_size, config.horizon, config.step_size,
        metric.label, item?.value ?? "", delta, "", "", "", "",
      ]);
    }
    for (const fold of run.folds || []) {
      for (const [model, label] of [["linear_trend", "Trend"], ["persistence_baseline", "Persistence"]]) {
        for (const [key, suffix] of [["mae_kw", "MAE"], ["rmse_kw", "RMSE"], ["smape_percent", "sMAPE"]]) {
          rows.push([
            "fold_metric", run.id, run.name, run.created_at, run.dataset_sha256,
            run.model_version, config.min_train_size, config.horizon, config.step_size,
            `${label} ${suffix}`, fold[model]?.[key] ?? "", "", fold.fold,
            fold.training_slots, fold.test_start, fold.test_end,
          ]);
        }
      }
    }
  }
  return rows.map((row) => row.map(safeCsvCell).join(",")).join("\r\n") + "\r\n";
}
