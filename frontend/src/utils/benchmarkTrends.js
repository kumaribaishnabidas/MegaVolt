const TREND_METRICS = [
  { key: "peak_reduction_kw", label: "Peak reduction", unit: "kW", read: (run) => run.metrics?.peak_reduction_kw },
  { key: "coordinated_transformer_loading_percent", label: "Coordinated transformer loading", unit: "%", read: (run) => run.metrics?.coordinated?.peak_transformer_loading_percent },
  { key: "jain_fairness_index", label: "Jain fairness index", unit: "", read: (run) => run.metrics?.fairness?.jain_fairness_index },
  { key: "energy_unmet_kwh", label: "Unmet EV energy", unit: "kWh", read: (run) => run.metrics?.energy_unmet_kwh },
];

export function buildBenchmarkTrend(runs, metricKey, scenario = "all") {
  const metric = TREND_METRICS.find((item) => item.key === metricKey);
  if (!metric) throw new Error("Unsupported benchmark trend metric.");
  const selected = (Array.isArray(runs) ? runs : [])
    .filter((run) => scenario === "all" || run.scenario === scenario)
    .slice()
    .sort((a, b) => {
      const time = String(a.created_at || "").localeCompare(String(b.created_at || ""));
      return time || Number(a.id) - Number(b.id);
    });
  const points = selected.map((run) => {
    const raw = metric.read(run);
    const value = raw === null || raw === undefined || raw === "" ? null : Number(raw);
    return {
      id: run.id,
      label: (run.name || "Run") + " (#" + run.id + ")",
      created_at: run.created_at || null,
      value: value !== null && Number.isFinite(value) ? value : null,
      scenario: run.scenario,
      ev_count: run.configuration?.ev_count ?? null,
      transformer_rating_kva: run.configuration?.transformer_rating_kva ?? null,
      site_limit_kw: run.configuration?.site_grid_import_ceiling_kw ?? null,
      solver_status: run.solver_status || "Unknown",
      data_provenance: run.data_provenance || "unspecified",
    };
  });
  return {
    key: metric.key,
    label: metric.label,
    unit: metric.unit,
    points,
    availableCount: points.filter((point) => point.value !== null).length,
  };
}

export const BENCHMARK_TREND_METRICS = TREND_METRICS.map(({ key, label }) => ({ key, label }));
