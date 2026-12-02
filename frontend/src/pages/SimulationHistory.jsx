import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../services/api";
import Notice from "../components/Notice";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import DataTable from "../components/DataTable";
import {
  DEFAULT_FILTERS,
  DEFAULT_SORT,
  SORT_OPTIONS,
  activeFilterCount,
  filterRuns,
  sortLabel,
  sortRuns,
  uniqueValues,
} from "../utils/simulationHistory";

const number = (value, digits = 2) => Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—";
const metricRows = [
  ["Unmanaged peak", "uncontrolled_peak_kw", "kW"],
  ["Coordinated peak", "coordinated_peak_kw", "kW"],
  ["Peak reduction", "peak_reduction_kw", "kW"],
  ["Energy requested", "total_energy_requested_kwh", "kWh"],
  ["Energy delivered", "total_energy_delivered_kwh", "kWh"],
  ["Energy unmet", "total_energy_unmet_kwh", "kWh"],
  ["Completion rate", "completion_rate_percent", "%"],
];

export default function SimulationHistory() {
  const [runs, setRuns] = useState([]);
  const [selected, setSelected] = useState([]);
  const [bulkSelected, setBulkSelected] = useState([]);
  const [detail, setDetail] = useState(null);
  const [reproducibility, setReproducibility] = useState(null);
  const [reproducibilityLoading, setReproducibilityLoading] = useState(false);
  const [reproducibilityError, setReproducibilityError] = useState("");
  const reproducibilityRequestId = useRef(0);
  const [busy, setBusy] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [message, setMessage] = useState("");
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [sortKey, setSortKey] = useState(DEFAULT_SORT);
  const [analysis, setAnalysis] = useState(null);
  const [analysisBusy, setAnalysisBusy] = useState(false);
  const [rescheduleIds, setRescheduleIds] = useState([]);
  const [reschedule, setReschedule] = useState(null);
  const [rescheduleBusy, setRescheduleBusy] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    setLoadError("");
    try {
      const records = await api.get("/api/simulation/history?limit=100");
      setRuns(records);
      setSelected((current) => current.filter((id) => records.some((run) => String(run.id) === String(id))).slice(0, 2));
      setBulkSelected((current) => current.filter((id) => records.some((run) => String(run.id) === String(id))));
      setDetail((current) => current && !records.some((run) => String(run.id) === String(current.id)) ? null : current);
    } catch (err) {
      setLoadError(err.message);
    } finally {
      setBusy(false);
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    setBulkSelected([]);
  }, [filters.search, filters.simulationType, filters.status]);

  const filteredRuns = useMemo(() => sortRuns(filterRuns(runs, filters), sortKey), [runs, filters, sortKey]);
  const simulationTypes = useMemo(() => uniqueValues(runs, "simulation_type"), [runs]);
  const solverStatuses = useMemo(() => uniqueValues(runs, "status"), [runs]);
  const comparison = useMemo(() => selected.map((id) => runs.find((run) => String(run.id) === String(id))).filter(Boolean), [selected, runs]);
  const filterCount = activeFilterCount(filters) + (sortKey === DEFAULT_SORT ? 0 : 1);

  function updateFilter(key, value) {
    setFilters((current) => ({ ...current, [key]: value }));
  }

  function clearFilters() {
    setFilters(DEFAULT_FILTERS);
    setSortKey(DEFAULT_SORT);
  }

  async function openRun(id) {
    try {
      setError("");
      const record = await api.get(`/api/simulation/history/${id}`);
      setDetail(record);
      loadReproducibility(id);
      setRescheduleIds([]);
      setReschedule(null);
    } catch (err) {
      setError(err.message);
    }
  }

  async function loadReproducibility(id) {
    const requestId = ++reproducibilityRequestId.current;
    setReproducibility(null);
    setReproducibilityError("");
    setReproducibilityLoading(true);
    try {
      const result = await api.get(`/api/energy/history/${id}/reproducibility`);
      if (requestId === reproducibilityRequestId.current) setReproducibility(result);
    } catch (err) {
      if (requestId === reproducibilityRequestId.current) {
        setReproducibilityError(err.message || "Reproducibility metadata could not be loaded.");
      }
    } finally {
      if (requestId === reproducibilityRequestId.current) setReproducibilityLoading(false);
    }
  }

  async function analyzeRun(id) {
    setAnalysisBusy(true);
    setAnalysis(null);
    setError("");
    try {
      const result = await api.post(`/api/assistant/simulation/${id}/analysis`, {});
      setAnalysis({ runId: id, text: result.analysis, model: result.model });
    } catch (err) {
      setError(err.message);
    } finally {
      setAnalysisBusy(false);
    }
  }

  async function removeRun(id) {
    if (!window.confirm("Delete this saved simulation record? This cannot be undone.")) return;
    try {
      setError("");
      setMessage("");
      await api.delete(`/api/simulation/history/${id}`);
      if (detail?.id === id) setDetail(null);
      setSelected((current) => current.filter((item) => item !== id));
      await refresh();
      setMessage(`Run #${id} deleted.`);
    } catch (err) {
      setError(err.message);
    }
  }

  async function removeSelectedRuns() {
    const ids = bulkSelected.map(Number).filter((id) => Number.isFinite(id));
    if (!ids.length || deleting) return;
    if (!window.confirm(`Delete ${ids.length} selected simulation record${ids.length === 1 ? "" : "s"}?\n\nThis permanently removes the selected runs from PostgreSQL and cannot be undone.`)) return;
    setDeleting(true);
    setError("");
    setMessage("");
    try {
      const results = await Promise.allSettled(ids.map((id) => api.delete(`/api/simulation/history/${id}`)));
      const failedIds = ids.filter((_, index) => results[index].status === "rejected");
      if (detail && ids.includes(detail.id) && !failedIds.includes(detail.id)) setDetail(null);
      setBulkSelected(failedIds.map(String));
      await refresh();
      if (failedIds.length) {
        setError(`${ids.length - failedIds.length} of ${ids.length} simulation records were deleted. ${failedIds.length} could not be deleted (runs: ${failedIds.map((id) => `#${id}`).join(", ")}). The table was refreshed; review the remaining records and retry.`);
      } else {
        setMessage(`${ids.length} simulation record${ids.length === 1 ? "" : "s"} deleted.`);
      }
    } catch (err) {
      setError(err.message || "Bulk deletion failed. Review the table and retry.");
    } finally {
      setDeleting(false);
    }
  }

  function toggleCompare(id) {
    setSelected((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < 2 ? [...current, id] : [current[1], id]);
  }

  const columns = [
    {
      key: "compare",
      header: "Compare",
      align: "center",
      render: (run) => (
        <input
          type="checkbox"
          className="h-4 w-4 accent-cyan-400"
          checked={selected.includes(run.id)}
          onChange={() => toggleCompare(run.id)}
          aria-label={`Compare run ${run.id}`}
        />
      ),
    },
    {
      key: "id",
      header: "Run",
      render: (run) => (
        <div>
          <p className="font-semibold text-white">Run #{run.id}</p>
          <p className="mt-1 text-xs text-slate-400">{run.status} · {run.simulation_type}</p>
        </div>
      ),
    },
    { key: "created_at", header: "Created", render: (run) => new Date(run.created_at).toLocaleString() },
    { key: "ev_count", header: "EVs", align: "center" },
    { key: "site_limit_kw", header: "Ceiling", render: (run) => `${number(run.site_limit_kw, 1)} kW` },
    {
      key: "peak_reduction",
      header: "Peak reduction",
      align: "right",
      render: (run) => <span className="font-semibold text-cyan-200">{number(run.metrics?.peak_reduction_kw)} kW</span>,
    },
    {
      key: "actions",
      header: "Actions",
      align: "right",
      className: "whitespace-nowrap",
      render: (run) => (
        <div className="flex justify-end gap-2">
          <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={() => openRun(run.id)} aria-label={`View run ${run.id}`}>View</button>
          <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={() => removeRun(run.id)} aria-label={`Delete run ${run.id}`}>Delete</button>
        </div>
      ),
    },
  ];

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow">SIMULATION RECORDS</p>
        <h2 className="section-title">Run history & comparison</h2>
        <p className="muted mt-1">Review saved optimizer outputs, filter historical runs and compare up to two.</p>
      </div>
      <button className="secondary-button" onClick={refresh} disabled={busy}>{busy ? "Refreshing…" : "↻ Refresh history"}</button>
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {message && <Notice type="success">{message}</Notice>}
    <div className="grid gap-4 sm:grid-cols-3">
      <MetricCard label="Saved runs" value={runs.length} unit="records" detail="Persisted in PostgreSQL" />
      <MetricCard label="Matching filters" value={filteredRuns.length} unit="records" detail={filterCount ? `${filterCount} active filter(s)` : "No filters applied"} tone="cyan" />
      <MetricCard label="Selected for comparison" value={selected.length} unit="/ 2" detail="Choose records in the table" />
    </div>

    <section className="panel p-5 md:p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h3 className="font-semibold text-white">Filter and sort</h3><p className="muted mt-1">Filters apply to the latest 100 saved runs returned by the API.</p></div>
        <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={clearFilters} disabled={!filterCount}>Clear all filters</button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        <label className="field-label">Search by run ID or status
          <input className="field-input" placeholder="Run #, OPTIMAL, FEASIBLE…" value={filters.search} onChange={(event) => updateFilter("search", event.target.value)} aria-label="Search simulation runs" />
        </label>
        <label className="field-label">Simulation type
          <select className="field-input" value={filters.simulationType} onChange={(event) => updateFilter("simulationType", event.target.value)} aria-label="Filter by simulation type">
            <option value="all">All simulation types</option>
            {simulationTypes.map((type) => <option key={type} value={type}>{type}</option>)}
          </select>
        </label>
        <label className="field-label">Solver status
          <select className="field-input" value={filters.status} onChange={(event) => updateFilter("status", event.target.value)} aria-label="Filter by solver status">
            <option value="all">All solver statuses</option>
            {solverStatuses.map((status) => <option key={status} value={status}>{status}</option>)}
          </select>
        </label>
        <label className="field-label">Sort
          <select className="field-input" value={sortKey} onChange={(event) => setSortKey(event.target.value)} aria-label="Sort simulation runs">
            {SORT_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </label>
      </div>
      {filterCount > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2" aria-live="polite">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active:</span>
          {filters.search.trim() && <span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-3 py-1 text-xs text-cyan-100">Search: “{filters.search.trim()}”</span>}
          {filters.simulationType !== "all" && <span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-3 py-1 text-xs text-cyan-100">Type: {filters.simulationType}</span>}
          {filters.status !== "all" && <span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-3 py-1 text-xs text-cyan-100">Status: {filters.status}</span>}
          {sortKey !== DEFAULT_SORT && <span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-3 py-1 text-xs text-cyan-100">Sort: {sortLabel(sortKey)}</span>}
        </div>
      )}
    </section>

    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5">
        <div><h3 className="font-semibold text-white">Saved simulations</h3><p className="muted mt-1">Select records to compare or to delete in bulk.</p></div>
        <span className="text-xs text-slate-400">{filteredRuns.length} of {runs.length} shown</span>
      </div>
      {bulkSelected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-300/15 bg-cyan-300/[0.04] px-5 py-3">
          <p className="text-sm text-cyan-100"><strong>{bulkSelected.length}</strong> selected for bulk deletion</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={() => setBulkSelected([])} disabled={deleting}>Clear selection</button>
            <button type="button" className="rounded-xl border border-rose-400/30 bg-rose-400/10 px-3 py-2 text-xs font-bold text-rose-200 hover:bg-rose-400/20 disabled:cursor-not-allowed disabled:opacity-50" onClick={removeSelectedRuns} disabled={deleting}>
              {deleting ? "Deleting…" : `Delete selected (${bulkSelected.length})`}
            </button>
          </div>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={filteredRuns}
        rowKey="id"
        caption="Saved simulation runs"
        loading={initialLoading}
        error={loadError}
        onRetry={refresh}
        selectable
        selectedKeys={bulkSelected}
        onSelectionChange={setBulkSelected}
        selectionLabel="simulation run"
        primaryKey="id"
        emptyState={runs.length === 0
          ? "No saved simulations yet. Run an optimization from the Simulation page to create the first record."
          : <div className="space-y-3"><p>No saved runs match the active filters.</p><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={clearFilters}>Clear all filters</button></div>}
      />
    </section>

    {comparison.length === 2 && <section className="panel p-5 md:p-6 space-y-4">
      <div><p className="eyebrow">SIDE-BY-SIDE</p><h3 className="text-lg font-semibold text-white">Run comparison</h3><p className="muted mt-1">Metric differences are descriptive; runs may use different scenario inputs.</p></div>
      <div className="overflow-x-auto">
        <table className="data-table w-full text-sm">
          <thead><tr><th>Metric</th>{comparison.map((run) => <th key={run.id}>Run #{run.id}</th>)}</tr></thead>
          <tbody>{metricRows.map(([label, key, unit]) => <tr key={key}><td>{label}</td>{comparison.map((run) => <td key={run.id}>{number(run.metrics?.[key])} {unit}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </section>}

    {detail && <section className="panel p-5 md:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="eyebrow">SAVED RESULT</p><h3 className="text-lg font-semibold text-white">Run #{detail.id}</h3><p className="muted mt-1">{new Date(detail.created_at).toLocaleString()} · {detail.status} · {detail.simulation_type} · {detail.data_provenance || "unspecified"}</p></div><button className="secondary-button" onClick={() => { reproducibilityRequestId.current += 1; setDetail(null); setReproducibility(null); setReproducibilityError(""); setReproducibilityLoading(false); }}>Close details</button></div>
      <section className="rounded-xl border border-white/10 p-4 space-y-3" aria-live="polite">
        <div><h4 className="font-semibold text-white">Run reproducibility record</h4><p className="mt-1 text-xs text-slate-400">Captured inputs and runtime fingerprints help audit this saved simulation. They do not guarantee identical solver replay.</p></div>
        {reproducibilityLoading ? <p className="text-sm text-slate-400">Loading reproducibility metadata…</p>
          : reproducibilityError ? <p className="text-sm text-amber-200">{reproducibilityError}</p>
          : reproducibility ? <>
            <div className="flex flex-wrap items-center gap-2"><span className="rounded-full border border-amber-300/30 px-2 py-1 text-xs text-amber-200">{reproducibility.status}</span><span className="text-xs text-slate-500">Replay ready: No</span></div>
            {reproducibility.manifest ? <>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><p className="text-xs text-slate-500">Input SHA-256</p><p className="mt-1 break-all font-mono text-xs text-slate-300">{reproducibility.manifest.input_snapshot_sha256}</p></div>
                <div><p className="text-xs text-slate-500">Source commit</p><p className="mt-1 break-all font-mono text-xs text-slate-300">{reproducibility.manifest.runtime?.source_commit_sha || "Not exposed by deployment"}</p></div>
                <div><p className="text-xs text-slate-500">Requirements specification SHA-256</p><p className="mt-1 break-all font-mono text-xs text-slate-300">{reproducibility.manifest.runtime?.dependency_spec_sha256 || "Unavailable"}</p></div>
                <div><p className="text-xs text-slate-500">Container image digest</p><p className="mt-1 break-all font-mono text-xs text-slate-300">{reproducibility.manifest.runtime?.container_image_digest || "Not exposed by deployment"}</p></div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div><p className="text-xs text-slate-500">Python / OR-Tools</p><p className="mt-1 text-sm text-slate-300">{reproducibility.manifest.runtime?.python_version || "—"} / {reproducibility.manifest.runtime?.ortools_version || "—"}</p></div>
                <div><p className="text-xs text-slate-500">CP-SAT settings</p><p className="mt-1 text-sm text-slate-300">{reproducibility.manifest.solver_configuration?.num_search_workers ?? "—"} worker(s) · {reproducibility.manifest.solver_configuration?.max_time_seconds ?? "—"} s · seed {reproducibility.manifest.solver_configuration?.random_seed ?? "—"}</p></div>
              </div>
              <details className="text-xs text-slate-400"><summary className="cursor-pointer">Installed package versions</summary><pre className="mt-2 overflow-x-auto rounded-lg bg-black/20 p-3">{JSON.stringify(reproducibility.manifest.runtime?.resolved_packages || {}, null, 2)}</pre></details>
              <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">{(reproducibility.manifest.readiness_gaps || []).map((gap) => <li key={gap}>{gap}</li>)}</ul>
            </> : <p className="text-sm text-slate-400">{reproducibility.note || "No replay manifest was stored for this legacy run."}</p>}
          </> : null}
      </section>
      {detail.result?.ev_charge_kw && <section className="rounded-xl border border-amber-300/20 bg-amber-300/[0.03] p-4 space-y-3">
        <div><h4 className="font-semibold text-white">Intelligent charging rescheduling</h4><p className="mt-1 text-xs text-slate-400">Choose EVs to re-optimize. Every unselected EV keeps its original slot-by-slot allocation.</p></div>
        <div className="grid gap-2 sm:grid-cols-2">{Object.keys(detail.result.ev_charge_kw).map((id) => <label key={id} className="flex items-center gap-2 rounded-lg border border-white/10 p-2 text-sm text-slate-200"><input type="checkbox" checked={rescheduleIds.includes(id)} onChange={(event) => setRescheduleIds((current) => event.target.checked ? [...current, id] : current.filter((value) => value !== id))} />{id}</label>)}</div>
        <button type="button" className="primary-button !px-4 !py-2 text-xs" disabled={!rescheduleIds.length || rescheduleBusy} onClick={async () => { setRescheduleBusy(true); setError(""); setReschedule(null); try { const result = await api.post(`/api/simulation/history/${detail.id}/reschedule`, { ev_ids_to_reschedule: rescheduleIds }); setReschedule(result); } catch (err) { setError(err.message); } finally { setRescheduleBusy(false); } }}>{rescheduleBusy ? "Evaluating proposal…" : "Propose reschedule"}</button>
        {reschedule?.run_id === detail.id && <div className="space-y-3 border-t border-white/10 pt-3">
          <p className="text-sm text-emerald-200">Candidate evaluated · {reschedule.rescheduled_ev_ids.length} EV(s) re-optimized · {reschedule.frozen_ev_ids.length} EV(s) held fixed</p>
          <div className="grid gap-2 sm:grid-cols-2"><MetricCard label="Candidate unmet energy" value={number(reschedule.candidate_metrics.total_energy_unmet_kwh)} unit="kWh" tone="amber" /><MetricCard label="Candidate coordinated peak" value={number(reschedule.candidate_metrics.coordinated_peak_kw)} unit="kW" tone="cyan" /></div>
          <div className="overflow-x-auto"><table className="w-full text-xs"><thead><tr><th className="py-2 text-left">Metric</th><th className="py-2 text-right">Original</th><th className="py-2 text-right">Candidate</th><th className="py-2 text-right">Delta</th></tr></thead><tbody>{[["Energy delivered","total_energy_delivered_kwh","kWh"],["Energy unmet","total_energy_unmet_kwh","kWh"],["Coordinated peak","coordinated_peak_kw","kW"],["Peak reduction","peak_reduction_kw","kW"]].map(([label,key,unit]) => <tr key={key} className="border-t border-white/10"><td className="py-2">{label}</td><td className="text-right">{number(reschedule.original_metrics[key])} {unit}</td><td className="text-right">{number(reschedule.candidate_metrics[key])} {unit}</td><td className="text-right">{number(reschedule.metric_deltas[key])} {unit}</td></tr>)}</tbody></table></div>
          <p className="text-xs text-slate-400">{reschedule.note}</p><p className="text-xs text-slate-500">Candidate schedule is preview-only and is not saved as a new simulation.</p>
        </div>}
      </section>}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.04] p-4">
        <div><p className="text-sm font-semibold text-cyan-100">AI simulation analysis</p><p className="mt-1 text-xs text-slate-400">Interpret this saved run's actual metrics, load curves and unmet-energy trade-offs.</p></div>
        <button type="button" className="primary-button !px-4 !py-2 text-xs" disabled={analysisBusy} onClick={() => analyzeRun(detail.id)}>{analysisBusy ? "Analyzing…" : "Analyze this run"}</button>
      </div>
      {analysis?.runId === detail.id && <section className="rounded-xl border border-cyan-300/20 bg-slate-950/40 p-4 md:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h4 className="font-semibold text-white">AI interpretation · Run #{detail.id}</h4><span className="text-[11px] text-slate-500">{analysis.model}</span></div>
        <div className="whitespace-pre-wrap text-sm leading-7 text-slate-300">{analysis.text}</div>
        <p className="mt-4 border-t border-white/10 pt-3 text-[11px] leading-5 text-slate-500">AI-generated interpretation of the saved software simulation. Verify calculations against the displayed metrics. This analysis does not certify electrical safety or predict guaranteed real-world outcomes.</p>
      </section>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Coordinated peak" value={number(detail.metrics?.coordinated_peak_kw)} unit="kW" tone="green" />
        <MetricCard label="Peak reduction" value={number(detail.metrics?.peak_reduction_kw)} unit="kW" tone="cyan" />
        <MetricCard label="Energy delivered" value={number(detail.metrics?.total_energy_delivered_kwh)} unit="kWh" />
        <MetricCard label="Energy unmet" value={number(detail.metrics?.total_energy_unmet_kwh)} unit="kWh" tone="amber" />
      </div>
      {detail.result?.building_load_kw && <LoadChart labels={detail.result.building_load_kw.map((_, index) => String(index))} series={[
        { label: "Unmanaged", data: detail.result.uncontrolled_total_load_kw, color: "#fb7185" },
        { label: "Coordinated", data: detail.result.coordinated_total_load_kw, color: "#34d399" },
        { label: "Site ceiling", data: detail.result.building_load_kw.map(() => detail.site_limit_kw), color: "#fbbf24", dash: [6, 6] },
      ]} />}
      <p className="text-xs text-slate-500">Stored result snapshot. It represents a software simulation, not measured charger telemetry or physical energy delivery.</p>
    </section>}
  </div>;
}
