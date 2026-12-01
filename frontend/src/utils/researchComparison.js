const MATCH_FIELDS = ["algorithm_version", "data_provenance"];
const RUN_MATCH_FIELDS = ["site_limit_kw", "slot_minutes", "ev_count"];
const METRICS = [
  "peak_reduction_kw",
  "peak_grid_import_kw",
  "mean_fulfillment_percent",
  "unmet_energy_kwh",
  "jain_fairness_index",
];

function sameValue(a, b) {
  return a === b || (Number.isFinite(Number(a)) && Number.isFinite(Number(b)) && Number(a) === Number(b));
}

function runSignature(run) {
  return RUN_MATCH_FIELDS.map((field) => String(run?.[field] ?? "missing")).join("|");
}

function metricMean(experiment, metric) {
  const value = experiment?.metrics?.distributions?.[metric]?.mean;
  return Number.isFinite(Number(value)) && value !== null ? Number(value) : null;
}

/**
 * Compare persisted experiment snapshots conservatively. This is descriptive
 * only: no significance, causality, or equivalence claim is calculated.
 */
export function compareResearchExperiments(left, right) {
  if (!left || !right || left.id === right.id) {
    return { comparable: false, reasons: ["Select two different saved experiments."], metrics: [] };
  }

  const reasons = [];
  for (const field of MATCH_FIELDS) {
    if (left[field] == null || right[field] == null || left[field] === "" || right[field] === "") {
      reasons.push(`Missing ${field.replaceAll("_", " ")} label.`);
    } else if (!sameValue(left[field], right[field])) {
      reasons.push(`Different ${field.replaceAll("_", " ")}.`);
    }
  }

  const leftRuns = left.metrics?.per_run || [];
  const rightRuns = right.metrics?.per_run || [];
  const leftSignatures = [...new Set(leftRuns.map(runSignature))].sort();
  const rightSignatures = [...new Set(rightRuns.map(runSignature))].sort();
  if (!leftRuns.length || !rightRuns.length) reasons.push("One or both experiments have no per-run snapshots.");
  const requiredRunFields = [...RUN_MATCH_FIELDS];
  if ([...leftRuns, ...rightRuns].some((run) => requiredRunFields.some((field) => run?.[field] == null))) {
    reasons.push("One or more source runs lack site limit, slot duration, or fleet-size metadata.");
  }
  if (leftSignatures.length !== 1 || rightSignatures.length !== 1) reasons.push("An experiment contains mixed site limits, slot durations, or fleet sizes.");
  if (leftSignatures.length === 1 && rightSignatures.length === 1 && leftSignatures[0] !== rightSignatures[0]) {
    reasons.push("Site limit, slot duration, or fleet size differs between experiments.");
  }

  const metrics = METRICS.map((key) => {
    const a = metricMean(left, key);
    const b = metricMean(right, key);
    return { key, left: a, right: b, difference: a === null || b === null ? null : b - a };
  }).filter((item) => item.left !== null || item.right !== null);

  return {
    comparable: reasons.length === 0,
    reasons,
    metrics,
    leftRunCount: leftRuns.length,
    rightRunCount: rightRuns.length,
    interpretation: "Descriptive snapshot comparison only; not a controlled trial or statistical significance test.",
  };
}
