const CONFIG_FIELDS = [
  ["scenario", (run) => run?.scenario],
  ["EV fleet size", (run) => run?.configuration?.ev_count],
  ["Transformer rating", (run) => run?.configuration?.transformer_rating_kva],
  ["Site import ceiling", (run) => run?.configuration?.site_grid_import_ceiling_kw],
  ["Slot duration", (run) => run?.configuration?.time_window?.slot_minutes],
  ["Slot count", (run) => run?.configuration?.time_window?.slot_count],
  ["Schema version", (run) => run?.schema_version],
  ["Solver seed", (run) => run?.solver_seed],
];

const METRICS = [
  ["peak_reduction_kw", "Peak reduction", "kW"],
  ["peak_reduction_percent", "Peak reduction", "%"],
  ["unmanaged.peak_total_load_kw", "Unmanaged peak load", "kW"],
  ["coordinated.peak_total_load_kw", "Coordinated peak load", "kW"],
  ["unmanaged.peak_transformer_loading_percent", "Unmanaged transformer loading", "%"],
  ["coordinated.peak_transformer_loading_percent", "Coordinated transformer loading", "%"],
  ["unmanaged.max_phase_imbalance_percent", "Unmanaged phase imbalance", "%"],
  ["coordinated.max_phase_imbalance_percent", "Coordinated phase imbalance", "%"],
  ["unmanaged.max_estimated_voltage_drop_percent", "Unmanaged estimated voltage drop", "%"],
  ["coordinated.max_estimated_voltage_drop_percent", "Coordinated estimated voltage drop", "%"],
  ["unmanaged.max_estimated_hotspot_temperature_c", "Unmanaged estimated hotspot", "°C"],
  ["coordinated.max_estimated_hotspot_temperature_c", "Coordinated estimated hotspot", "°C"],
  ["energy_delivered_kwh", "EV energy delivered", "kWh"],
  ["energy_unmet_kwh", "EV energy unmet", "kWh"],
];

function readPath(object, path) {
  return path.split(".").reduce((value, key) => value?.[key], object);
}

function numeric(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Compare stored summaries. Compatibility is reported separately from descriptive deltas. */
export function compareEveningPeakRuns(left, right) {
  if (!left || !right || left.id === right.id) {
    return { comparable: false, reasons: ["Select two different saved benchmark runs."], metrics: [] };
  }
  const differences = [];
  const matches = CONFIG_FIELDS.map(([label, get]) => {
    const a = get(left);
    const b = get(right);
    const equal = a !== null && a !== undefined && b !== null && b !== undefined && String(a) === String(b);
    if (!equal) differences.push(label + " differs or is missing.");
    return { label, left: a ?? null, right: b ?? null, matches: equal };
  });
  const metrics = METRICS.map(([key, label, unit]) => {
    const a = numeric(readPath(left.metrics, key));
    const b = numeric(readPath(right.metrics, key));
    return { key, label, unit, left: a, right: b, difference: a === null || b === null ? null : b - a };
  }).filter((metric) => metric.left !== null || metric.right !== null);
  return {
    comparable: differences.length === 0,
    reasons: differences,
    configuration: matches,
    metrics,
    left: { id: left.id, name: left.name, scenario: left.scenario },
    right: { id: right.id, name: right.name, scenario: right.scenario },
    interpretation: "Descriptive comparison only. Different assumptions are shown explicitly; this is not a controlled trial or a statistical significance test.",
  };
}
