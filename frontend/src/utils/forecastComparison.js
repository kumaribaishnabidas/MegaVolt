function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])]));
  return value;
}

export function compareForecastRuns(runs) {
  if (!Array.isArray(runs) || runs.length < 2) {
    throw new Error("Select at least two saved validation runs to compare.");
  }
  const [baseline, ...others] = runs;
  const sameDataset = others.every((run) => run.dataset_sha256 === baseline.dataset_sha256);
  const sameConfiguration = others.every((run) =>
    run.model_version === baseline.model_version &&
    JSON.stringify(stableValue(run.configuration)) === JSON.stringify(stableValue(baseline.configuration))
  );
  const metricKeys = [
    ["linear_trend", "mae_kw", "Trend MAE"],
    ["linear_trend", "rmse_kw", "Trend RMSE"],
    ["linear_trend", "smape_percent", "Trend sMAPE"],
    ["persistence_baseline", "mae_kw", "Persistence MAE"],
    ["persistence_baseline", "rmse_kw", "Persistence RMSE"],
    ["persistence_baseline", "smape_percent", "Persistence sMAPE"],
  ];
  const metrics = metricKeys.map(([model, key, label]) => ({
    key: `${model}.${key}`,
    label,
    values: runs.map((run) => ({
      runId: run.id,
      runName: run.name,
      value: run.metrics?.[model]?.[key] ?? null,
    })),
  }));
  return {
    baselineRunId: baseline.id,
    sameDataset,
    sameConfiguration,
    comparability: sameDataset && sameConfiguration ? "like-for-like" : sameDataset ? "same-dataset-different-setup" : "different-datasets",
    metrics,
    runs: runs.map((run) => ({
      id: run.id,
      name: run.name,
      dataset_sha256: run.dataset_sha256,
      model_version: run.model_version,
      configuration: run.configuration,
      created_at: run.created_at,
    })),
  };
}
