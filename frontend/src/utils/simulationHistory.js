export const DEFAULT_FILTERS = { search: "", simulationType: "all", status: "all" };
export const DEFAULT_SORT = "date_desc";

export const SORT_OPTIONS = [
  { value: "date_desc", label: "Newest first" },
  { value: "date_asc", label: "Oldest first" },
  { value: "reduction_desc", label: "Peak reduction: high to low" },
  { value: "unmet_asc", label: "Unmet energy: low to high" },
  { value: "completion_desc", label: "Completion rate: high to low" },
];

function metric(run, key) {
  const value = Number(run?.metrics?.[key]);
  return Number.isFinite(value) ? value : null;
}

export function runMatches(run, filters = DEFAULT_FILTERS) {
  const search = (filters.search || "").trim().toLowerCase();
  if (filters.simulationType && filters.simulationType !== "all" && run.simulation_type !== filters.simulationType) {
    return false;
  }
  if (filters.status && filters.status !== "all" && run.status !== filters.status) {
    return false;
  }
  if (!search) return true;
  const haystack = [
    run.id,
    `run ${run.id}`,
    `#${run.id}`,
    run.status,
    run.simulation_type,
    run.data_provenance,
    run.metrics?.solver_name,
  ]
    .filter((value) => value !== undefined && value !== null)
    .join(" ")
    .toLowerCase();
  return haystack.includes(search);
}

export function filterRuns(runs, filters = DEFAULT_FILTERS) {
  return (Array.isArray(runs) ? runs : []).filter((run) => runMatches(run, filters));
}

function compareNumbers(a, b) {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

export function sortRuns(runs, sortKey = DEFAULT_SORT) {
  const copy = [...(Array.isArray(runs) ? runs : [])];
  copy.sort((a, b) => {
    if (sortKey === "date_asc") {
      return new Date(a.created_at).getTime() - new Date(b.created_at).getTime() || a.id - b.id;
    }
    if (sortKey === "reduction_desc") {
      return compareNumbers(metric(b, "peak_reduction_kw"), metric(a, "peak_reduction_kw")) || b.id - a.id;
    }
    if (sortKey === "unmet_asc") {
      return compareNumbers(metric(a, "total_energy_unmet_kwh"), metric(b, "total_energy_unmet_kwh")) || b.id - a.id;
    }
    if (sortKey === "completion_desc") {
      return compareNumbers(metric(b, "completion_rate_percent"), metric(a, "completion_rate_percent")) || b.id - a.id;
    }
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id;
  });
  return copy;
}

export function uniqueValues(runs, key) {
  return Array.from(new Set((runs || []).map((run) => run[key]).filter(Boolean))).sort();
}

export function activeFilterCount(filters = DEFAULT_FILTERS) {
  return (filters.search?.trim() ? 1 : 0)
    + (filters.simulationType && filters.simulationType !== "all" ? 1 : 0)
    + (filters.status && filters.status !== "all" ? 1 : 0);
}

export function sortLabel(sortKey) {
  return SORT_OPTIONS.find((option) => option.value === sortKey)?.label || SORT_OPTIONS[0].label;
}
