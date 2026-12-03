import { useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import DataTable from "../components/DataTable";
import LoadChart from "../components/LoadChart";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";
import { numericCell, parseCsv } from "../utils/csv";
import { researchExperimentCsv, researchExperimentJson } from "../utils/researchExport";
import { compareResearchExperiments } from "../utils/researchComparison";
import { analyzeResearchTrends, researchTrendCsv, researchTrendJson } from "../utils/researchTrends";

const rawColumns = [
  ["scenario_profile", "Profile"],
  ["availability_mode", "Availability"],
  ["priority_mode", "Priority"],
  ["fleet_size", "EVs"],
  ["site_limit_kw", "Ceiling kW"],
  ["trial", "Trial"],
  ["production_status", "Production"],
  ["minimax_status", "Minimax"],
  ["production_peak_kw", "Production peak"],
  ["minimax_peak_kw", "Minimax peak"],
  ["production_energy_delivered_kwh", "Production delivered"],
  ["minimax_energy_delivered_kwh", "Minimax delivered"],
  ["production_energy_unmet_kwh", "Production unmet"],
  ["minimax_energy_unmet_kwh", "Minimax unmet"],
  ["production_runtime_seconds", "Production s"],
  ["minimax_runtime_seconds", "Minimax s"],
];

function groupLabel(row) {
  return `${row.scenario_profile} / ${row.availability_mode} / ${row.priority_mode} · ${row.fleet_size} EV · ${row.site_limit_kw} kW`;
}

const rawTableColumns = rawColumns.map(([key, header]) => ({
  key,
  header,
  render: (row) => row[key] ?? "—",
}));

export default function BenchmarkAnalysis() {
  const [rawRows, setRawRows] = useState([]);
  const [summaryRows, setSummaryRows] = useState([]);
  const [rawName, setRawName] = useState("");
  const [summaryName, setSummaryName] = useState("");
  const [error, setError] = useState("");
  const [savedRuns, setSavedRuns] = useState([]);
  const [selectedRunIds, setSelectedRunIds] = useState([]);
  const [experiments, setExperiments] = useState([]);
  const [experimentName, setExperimentName] = useState("");
  const [algorithmVersion, setAlgorithmVersion] = useState("phase1-cp-sat-v1");
  const [experimentBusy, setExperimentBusy] = useState(false);
  const [experimentError, setExperimentError] = useState("");
  const [experimentMessage, setExperimentMessage] = useState("");
  const [comparisonLeftId, setComparisonLeftId] = useState("");
  const [comparisonRightId, setComparisonRightId] = useState("");
  const [comparisonResult, setComparisonResult] = useState(null);
  const [comparisonBusy, setComparisonBusy] = useState(false);
  const [comparisonError, setComparisonError] = useState("");
  const [trendIds, setTrendIds] = useState([]);
  const [trendResult, setTrendResult] = useState(null);
  const [trendBusy, setTrendBusy] = useState(false);
  const [trendError, setTrendError] = useState("");

  async function refreshExperiments() {
    const [runs, history] = await Promise.all([
      api.get("/api/simulation/history?limit=100"),
      api.get("/api/energy/research/experiments?limit=50"),
    ]);
    setSavedRuns(runs);
    setExperiments(history.items || []);
    setSelectedRunIds((current) => current.filter((id) => runs.some((run) => run.id === id)));
  }

  useEffect(() => {
    refreshExperiments().catch((err) => setExperimentError(err.message));
  }, []);

  function downloadExperiment(experiment, format) {
    const content = format === "csv" ? researchExperimentCsv(experiment) : researchExperimentJson(experiment);
    const mime = format === "csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "megavolt-experiment-" + experiment.id + "." + format;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function compareExperiments() {
    if (!comparisonLeftId || !comparisonRightId) return;
    setComparisonBusy(true);
    setComparisonError("");
    setComparisonResult(null);
    try {
      const [left, right] = await Promise.all([
        api.get("/api/energy/research/experiments/" + comparisonLeftId),
        api.get("/api/energy/research/experiments/" + comparisonRightId),
      ]);
      setComparisonResult(compareResearchExperiments(left, right));
    } catch (err) {
      setComparisonError(err.message);
    } finally {
      setComparisonBusy(false);
    }
  }

  async function buildTrends() {
    if (trendIds.length < 3) return;
    setTrendBusy(true);
    setTrendError("");
    setTrendResult(null);
    try {
      const snapshots = await Promise.all(trendIds.map((id) =>
        api.get("/api/energy/research/experiments/" + id)
      ));
      setTrendResult(analyzeResearchTrends(snapshots));
    } catch (err) {
      setTrendError(err.message);
    } finally {
      setTrendBusy(false);
    }
  }

  function downloadTrends(format) {
    if (!trendResult) return;
    const content = format === "csv" ? researchTrendCsv(trendResult) : researchTrendJson(trendResult);
    const mime = format === "csv" ? "text/csv;charset=utf-8" : "application/json;charset=utf-8";
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "megavolt-research-trends." + format;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  function downloadComparison(format) {
    if (!comparisonResult) return;
    const payload = {
      schema: "megavolt.research-comparison.v1",
      exported_at: new Date().toISOString(),
      left_experiment_id: comparisonLeftId,
      right_experiment_id: comparisonRightId,
      ...comparisonResult,
    };
    const content = format === "json" ? JSON.stringify(payload, null, 2) : [
      ["metric", "left_mean", "right_mean", "right_minus_left", "comparable", "reasons"].join(","),
      ...comparisonResult.metrics.map((item) => [item.key, item.left ?? "", item.right ?? "", item.difference ?? "", comparisonResult.comparable, comparisonResult.reasons.join("; ")].map((value) => `"${String(value).replaceAll('"', '""')}"`).join(",")),
    ].join("\n");
    const mime = format === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8";
    const url = URL.createObjectURL(new Blob([content], { type: mime }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "megavolt-research-comparison." + format;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  async function saveExperiment() {
    setExperimentBusy(true);
    setExperimentError("");
    setExperimentMessage("");
    try {
      const result = await api.post("/api/energy/research/experiments", {
        name: experimentName,
        algorithm_version: algorithmVersion,
        run_ids: selectedRunIds,
      });
      setExperimentMessage("Saved experiment #" + result.id + " from " + result.run_count + " simulation runs.");
      setExperimentName("");
      await refreshExperiments();
    } catch (err) {
      setExperimentError(err.message);
    } finally {
      setExperimentBusy(false);
    }
  }

  async function loadFile(file, kind) {
    if (!file) return;
    try {
      const rows = parseCsv(await file.text());
      if (!rows.length) throw new Error("The selected CSV has no data rows.");
      if (kind === "raw") {
        setRawRows(rows);
        setRawName(file.name);
      } else {
        setSummaryRows(rows);
        setSummaryName(file.name);
      }
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  const chartData = useMemo(() => ({
    labels: summaryRows.map(groupLabel),
    productionPeak: summaryRows.map((row) => numericCell(row, "mean_production_peak_kw")),
    minimaxPeak: summaryRows.map((row) => numericCell(row, "mean_minimax_peak_kw")),
    productionUnmet: summaryRows.map((row) => numericCell(row, "mean_production_energy_unmet_kwh")),
    minimaxUnmet: summaryRows.map((row) => numericCell(row, "mean_minimax_energy_unmet_kwh")),
  }), [summaryRows]);

  const optimalCounts = useMemo(() => ({
    production: rawRows.filter((row) => row.production_status === "OPTIMAL").length,
    minimax: rawRows.filter((row) => row.minimax_status === "OPTIMAL").length,
  }), [rawRows]);

  const rawDisplayRows = useMemo(
    () => rawRows.slice(0, 100).map((row, index) => ({ ...row, __rowKey: `${row.seed ?? "row"}-${index}` })),
    [rawRows],
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">RESEARCH EVALUATION</p>
        <h2 className="section-title">Benchmark analysis</h2>
        <p className="muted mt-1">Import the repeatable benchmark runner's raw and grouped CSV outputs for analysis and research-ready tables.</p>
      </div>
      {error && <Notice type="error">{error}</Notice>}

      <section className="panel space-y-5 p-5 md:p-6">
        <div>
          <p className="eyebrow">PERSISTENT RESEARCH</p>
          <h3 className="font-semibold text-white">Saved multi-run experiments</h3>
          <p className="muted mt-1">Select existing PostgreSQL simulation records to preserve a repeatable comparison summary with source IDs, provenance and descriptive statistics.</p>
        </div>
        {experimentError && <Notice type="error">{experimentError}</Notice>}
        {experimentMessage && <Notice type="success">{experimentMessage}</Notice>}
        <div className="grid gap-3 md:grid-cols-2">
          <label className="field-label">Experiment name
            <input className="field-input mt-2 w-full" value={experimentName} maxLength={160} onChange={(event) => setExperimentName(event.target.value)} placeholder="e.g. Solar-assisted evening trials" />
          </label>
          <label className="field-label">Algorithm / configuration version
            <input className="field-input mt-2 w-full" value={algorithmVersion} maxLength={80} onChange={(event) => setAlgorithmVersion(event.target.value)} />
          </label>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-slate-200">Source simulation runs</h4>
            <span className="text-xs text-slate-500">{selectedRunIds.length} selected · choose 2–100</span>
          </div>
          {savedRuns.length === 0 ? <p className="text-sm text-slate-500">No saved simulations are available yet.</p> : (
            <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
              {savedRuns.map((run) => (
                <label key={run.id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-white/10 p-3 text-sm">
                  <input type="checkbox" className="mt-1" checked={selectedRunIds.includes(run.id)} onChange={(event) => setSelectedRunIds((current) => event.target.checked ? [...current, run.id] : current.filter((id) => id !== run.id))} />
                  <span className="min-w-0"><span className="block font-semibold text-slate-200">Run #{run.id} · {run.status}</span><span className="block text-xs text-slate-500">{run.ev_count} EVs · {run.site_limit_kw} kW · {run.data_provenance || "unspecified"}</span></span>
                </label>
              ))}
            </div>
          )}
        </div>
        <button type="button" className="primary-button !px-4 !py-2 text-xs" onClick={saveExperiment} disabled={experimentBusy || selectedRunIds.length < 2 || selectedRunIds.length > 100 || !experimentName.trim() || !algorithmVersion.trim()}>
          {experimentBusy ? "Saving experiment…" : "Save multi-run experiment"}
        </button>
        <Notice>Experiment records preserve a metrics snapshot and source run IDs. Solver runtime remains unavailable when it was not stored by the original optimizer. Statistics are descriptive, not proof of algorithm superiority.</Notice>
        {experiments.length >= 2 && <section className="space-y-4 rounded-xl border border-cyan-400/20 bg-cyan-400/[0.03] p-4" aria-label="Compare saved experiments">
          <div><h4 className="font-semibold text-white">Compare saved experiments</h4><p className="muted mt-1">Compare persisted snapshots only. Configuration mismatches are surfaced before interpreting differences.</p></div>
          <div className="grid gap-3 md:grid-cols-2">
            <label className="field-label">First experiment
              <select className="field-input mt-2 w-full" value={comparisonLeftId} onChange={(event) => { setComparisonLeftId(event.target.value); setComparisonResult(null); }}><option value="">Choose experiment</option>{experiments.map((item) => <option key={item.id} value={item.id}>#{item.id} · {item.name}</option>)}</select>
            </label>
            <label className="field-label">Second experiment
              <select className="field-input mt-2 w-full" value={comparisonRightId} onChange={(event) => { setComparisonRightId(event.target.value); setComparisonResult(null); }}><option value="">Choose experiment</option>{experiments.map((item) => <option key={item.id} value={item.id}>#{item.id} · {item.name}</option>)}</select>
            </label>
          </div>
          <button type="button" className="primary-button !px-4 !py-2 text-xs" onClick={compareExperiments} disabled={comparisonBusy || !comparisonLeftId || !comparisonRightId}>{comparisonBusy ? "Comparing…" : "Compare experiments"}</button>
          {comparisonError && <Notice type="error">{comparisonError}</Notice>}
          {comparisonResult && <div className="space-y-3" aria-live="polite">
            {comparisonResult.comparable ? <Notice type="success">Configurations match: {comparisonResult.leftRunCount} source runs versus {comparisonResult.rightRunCount}. Differences below are descriptive only.</Notice> : <Notice type="warning">These experiments are not directly comparable. Review the reasons before interpreting any metric differences.</Notice>}
            {comparisonResult.reasons.length > 0 && <ul className="list-disc space-y-1 pl-5 text-xs text-amber-200">{comparisonResult.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>}
            <div className="overflow-x-auto"><table className="data-table w-full text-xs"><thead><tr><th>Metric</th><th>First mean</th><th>Second mean</th><th>Second − first</th></tr></thead><tbody>{comparisonResult.metrics.map((item) => <tr key={item.key}><td>{item.key.replaceAll("_", " ")}</td><td>{item.left == null ? "Unavailable" : item.left.toFixed(3)}</td><td>{item.right == null ? "Unavailable" : item.right.toFixed(3)}</td><td>{item.difference == null ? "Unavailable" : (item.difference > 0 ? "+" : "") + item.difference.toFixed(3)}</td></tr>)}</tbody></table></div>
            <p className="text-xs text-slate-500">{comparisonResult.interpretation} Sample sizes: {comparisonResult.leftRunCount} and {comparisonResult.rightRunCount} source runs.</p>
            <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5" onClick={() => downloadComparison("csv")}>Export comparison CSV</button><button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5" onClick={() => downloadComparison("json")}>Export comparison JSON</button></div>
          </div>}
        </section>}
        {experiments.length >= 3 && <section className="space-y-4 rounded-xl border border-white/10 p-4" aria-label="Research trend analysis">
          <div><h4 className="font-semibold text-white">Multi-experiment trend analysis</h4><p className="muted mt-1">Select at least three saved experiments. Trend lines are grouped only when algorithm version, provenance, site limit, slot duration and fleet size all match.</p></div>
          <div className="grid gap-2 sm:grid-cols-2">
            {experiments.map((item) => <label key={item.id} className="flex items-start gap-2 rounded-lg border border-white/10 p-3 text-xs text-slate-300">
              <input type="checkbox" checked={trendIds.includes(item.id)} onChange={(event) => { setTrendIds((current) => event.target.checked ? [...current, item.id] : current.filter((id) => id !== item.id)); setTrendResult(null); }} />
              <span>#{item.id} · {item.name}<span className="block text-slate-500">{item.algorithm_version} · {item.data_provenance}</span></span>
            </label>)}
          </div>
          <div className="flex flex-wrap items-center gap-3"><span className="text-xs text-slate-500">{trendIds.length} selected · choose 3 or more</span><button type="button" className="primary-button !px-4 !py-2 text-xs" onClick={buildTrends} disabled={trendBusy || trendIds.length < 3}>{trendBusy ? "Building trends…" : "Analyze experiment trends"}</button></div>
          {trendError && <Notice type="error">{trendError}</Notice>}
          {trendResult && <div className="space-y-4" aria-live="polite">
            <Notice>{trendResult.interpretation}</Notice>
            {trendResult.groups.length === 0 && <Notice type="warning">No configuration group contains at least three compatible experiments. Review excluded records below.</Notice>}
            {trendResult.groups.map((group, index) => <div key={index} className="space-y-3 rounded-lg border border-white/10 p-3">
              <div><p className="text-sm font-semibold text-slate-100">Matched configuration group {index + 1}</p><p className="text-xs text-slate-500">{group.configuration.algorithm_version} · {group.configuration.data_provenance} · {group.configuration.site_limit_kw} kW · {group.configuration.slot_minutes}-minute slots · {group.configuration.ev_count} EVs</p></div>
              <div className="overflow-x-auto"><table className="data-table w-full text-xs"><thead><tr><th>Experiment</th><th>Created</th><th>Runs</th>{group.metrics.map((metric) => <th key={metric}>{metric.replaceAll("_", " ")}</th>)}</tr></thead><tbody>{group.experiments.map((item) => <tr key={item.id}><td>#{item.id} · {item.name}</td><td>{new Date(item.created_at).toLocaleString()}</td><td>{item.run_count}</td>{group.metrics.map((metric) => <td key={metric}>{item.metrics[metric] == null ? "Unavailable" : item.metrics[metric].toFixed(3)}</td>)}</tr>)}</tbody></table></div>
            </div>)}
            {trendResult.excluded.length > 0 && <div className="space-y-2"><h5 className="text-sm font-semibold text-amber-200">Excluded or insufficiently matched experiments</h5>{trendResult.excluded.map((item, index) => <div key={index} className="rounded-lg bg-amber-400/[0.05] p-3 text-xs"><strong>#{item.id ?? "?"} · {item.name}</strong><ul className="mt-1 list-disc pl-5">{item.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul></div>)}</div>}
            <div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5" onClick={() => downloadTrends("csv")}>Export trend CSV</button><button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5" onClick={() => downloadTrends("json")}>Export trend JSON</button></div>
          </div>}
        </section>}
        {experiments.length > 0 && <div className="space-y-3 border-t border-white/10 pt-4">
          <h4 className="text-sm font-semibold text-white">Persistent experiment history</h4>
          {experiments.map((experiment) => (
            <article key={experiment.id} className="rounded-xl border border-white/10 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold text-slate-100">#{experiment.id} · {experiment.name}</p><p className="mt-1 text-xs text-slate-500">{experiment.run_count} runs · {experiment.algorithm_version} · {experiment.data_provenance} · {new Date(experiment.created_at).toLocaleString()}</p></div><div className="flex flex-wrap gap-2"><button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5" onClick={() => downloadExperiment(experiment, "csv")}>Export CSV</button><button type="button" className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/5" onClick={() => downloadExperiment(experiment, "json")}>Export JSON</button></div></div>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                <div><p className="text-xs text-slate-500">Mean peak reduction</p><p className="font-semibold text-cyan-200">{experiment.metrics?.distributions?.peak_reduction_kw?.mean == null ? "—" : Number(experiment.metrics.distributions.peak_reduction_kw.mean).toFixed(2) + " kW"}</p></div>
                <div><p className="text-xs text-slate-500">Mean EV fulfilment</p><p className="font-semibold text-slate-100">{experiment.metrics?.distributions?.mean_fulfillment_percent?.mean == null ? "—" : Number(experiment.metrics.distributions.mean_fulfillment_percent.mean).toFixed(1) + "%"}</p></div>
                <div><p className="text-xs text-slate-500">Mean grid peak</p><p className="font-semibold text-slate-100">{experiment.metrics?.distributions?.peak_grid_import_kw?.mean == null ? "—" : Number(experiment.metrics.distributions.peak_grid_import_kw.mean).toFixed(2) + " kW"}</p></div>
              </div>
              <p className="mt-2 text-xs text-slate-500">Source run IDs: {(experiment.source_run_ids || []).join(", ")}</p>
              <details className="mt-3 rounded-lg border border-white/10 p-3">
                <summary className="cursor-pointer text-sm font-semibold text-slate-200">Inspect statistical details and source runs</summary>
                <div className="mt-3 space-y-4">
                  <div className="overflow-x-auto"><table className="data-table w-full text-xs"><thead><tr><th>Metric</th><th>n</th><th>Mean</th><th>Median</th><th>Sample SD</th><th>Min</th><th>Max</th></tr></thead><tbody>
                    {Object.entries(experiment.metrics?.distributions || {}).map(([metric, stats]) => <tr key={metric}><td>{metric.replaceAll("_", " ")}</td><td>{stats.count}</td><td>{stats.mean == null ? "—" : Number(stats.mean).toFixed(3)}</td><td>{stats.median == null ? "—" : Number(stats.median).toFixed(3)}</td><td>{stats.sample_stddev == null ? "—" : Number(stats.sample_stddev).toFixed(3)}</td><td>{stats.min == null ? "—" : Number(stats.min).toFixed(3)}</td><td>{stats.max == null ? "—" : Number(stats.max).toFixed(3)}</td></tr>)}
                  </tbody></table></div>
                  <div className="space-y-2">{(experiment.metrics?.per_run || []).map((run) => <div key={run.run_id} className="rounded-lg bg-white/[0.03] p-3 text-xs"><div className="flex flex-wrap justify-between gap-2"><strong>Run #{run.run_id}</strong><span className="text-slate-500">{run.solver_status} · {run.data_provenance} · {new Date(run.created_at).toLocaleString()}</span></div><p className="mt-1 text-slate-400">{run.ev_count} EVs · {run.site_limit_kw} kW ceiling · {run.slot_minutes}-minute slots</p><p className="mt-1 text-slate-300">{Object.entries(run.metrics || {}).map(([key, value]) => key.replaceAll("_", " ") + ": " + (value == null ? "not available" : Number(value).toFixed(3))).join(" · ")}</p></div>)}</div>
                  <Notice>Runtime: not reported because the source optimizer records do not persist a consistent runtime measure. Distribution values are descriptive; sample size and data provenance should accompany any research interpretation.</Notice>
                </div>
              </details>
            </article>
          ))}
        </div>}
      </section>

      <section className="panel space-y-5 p-5 md:p-6">
        <div>
          <h3 className="font-semibold text-white">Load benchmark experiment files</h3>
          <p className="muted mt-1">Generate both files with <code>python scripts/benchmark_objectives.py</code> from the backend directory.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="field-label">Raw trial CSV
            <input className="field-input mt-2 w-full" type="file" accept=".csv,text/csv" onChange={(event) => loadFile(event.target.files?.[0], "raw")} />
            <span className="mt-2 block text-xs font-normal text-slate-500">{rawName || "objective-comparison.csv · one row per paired trial"}</span>
          </label>
          <label className="field-label">Grouped summary CSV
            <input className="field-input mt-2 w-full" type="file" accept=".csv,text/csv" onChange={(event) => loadFile(event.target.files?.[0], "summary")} />
            <span className="mt-2 block text-xs font-normal text-slate-500">{summaryName || "objective-comparison-summary.csv · means and sample standard deviations"}</span>
          </label>
        </div>
        <Notice>Only CSV files selected in this browser session are read. They are not uploaded to the backend or persisted. These benchmark outputs are deterministic synthetic experiments, not measured Bhubaneswar or operational site data.</Notice>
      </section>

      {rawRows.length > 0 && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Raw paired trials" value={rawRows.length} unit="trials" detail={rawName} />
          <MetricCard label="Grouped experiment rows" value={summaryRows.length || "—"} unit="groups" detail={summaryName || "Load summary CSV"} />
          <MetricCard label="Production OPTIMAL" value={optimalCounts.production} unit={`/ ${rawRows.length}`} />
          <MetricCard label="Minimax OPTIMAL" value={optimalCounts.minimax} unit={`/ ${rawRows.length}`} />
        </div>
        <section className="panel overflow-hidden">
          <div className="border-b border-white/10 p-5"><h3 className="font-semibold text-white">Raw trial data</h3><p className="muted mt-1">Showing up to 100 rows; retain the CSV as the complete experiment record.</p></div>
          <DataTable
            columns={rawTableColumns}
            rows={rawDisplayRows}
            rowKey="__rowKey"
            caption="Raw paired benchmark trials"
            primaryKey="scenario_profile"
            emptyState="No raw benchmark rows loaded."
          />
        </section>
      </>}

      {summaryRows.length > 0 && <>
        <section className="panel space-y-4 p-5 md:p-6">
          <div><h3 className="font-semibold text-white">Mean coordinated peak by experiment group</h3><p className="muted mt-1">Production objective and isolated minimax benchmark, evaluated on paired synthetic inputs.</p></div>
          <LoadChart labels={chartData.labels} series={[
            { label: "Production mean peak", data: chartData.productionPeak, color: "var(--status-success)" },
            { label: "Minimax mean peak", data: chartData.minimaxPeak, color: "var(--accent-secondary)" },
          ]} title="Mean coordinated peak demand (kW)" />
        </section>
        <section className="panel space-y-4 p-5 md:p-6">
          <div><h3 className="font-semibold text-white">Mean unmet energy by experiment group</h3><p className="muted mt-1">Energy completion is evaluated alongside demand outcomes to avoid interpreting peak changes in isolation.</p></div>
          <LoadChart labels={chartData.labels} series={[
            { label: "Production mean unmet", data: chartData.productionUnmet, color: "var(--status-error)" },
            { label: "Minimax mean unmet", data: chartData.minimaxUnmet, color: "var(--status-warning)" },
          ]} title="Mean unmet energy (kWh)" />
        </section>
        <section className="panel overflow-hidden">
          <div className="border-b border-white/10 p-5"><h3 className="font-semibold text-white">Grouped research summary</h3><p className="muted mt-1">Mean values, sample standard deviations and optimality counts from the runner.</p></div>
          <div className="overflow-x-auto">
            <table className="data-table w-full text-xs">
              <thead><tr><th>Profile</th><th>Availability</th><th>Priority</th><th>EVs</th><th>Ceiling kW</th><th>Trials</th><th>Production OPTIMAL</th><th>Minimax OPTIMAL</th><th>Production peak mean ± SD</th><th>Minimax peak mean ± SD</th><th>Peak difference mean</th><th>Production delivered mean</th><th>Minimax delivered mean</th><th>Production unmet mean</th><th>Minimax unmet mean</th><th>Production runtime mean ± SD (s)</th><th>Minimax runtime mean ± SD (s)</th></tr></thead>
              <tbody>{summaryRows.map((row, index) => <tr key={index}>
                <td>{row.scenario_profile}</td><td>{row.availability_mode}</td><td>{row.priority_mode}</td><td>{row.fleet_size}</td><td>{row.site_limit_kw}</td><td>{row.trial_count}</td><td>{row.production_optimal_trials}</td><td>{row.minimax_optimal_trials}</td>
                <td>{row.mean_production_peak_kw} ± {row.production_peak_stddev_kw}</td><td>{row.mean_minimax_peak_kw} ± {row.minimax_peak_stddev_kw}</td><td>{row.mean_minimax_minus_production_peak_kw}</td><td>{row.mean_production_energy_delivered_kwh}</td><td>{row.mean_minimax_energy_delivered_kwh}</td><td>{row.mean_production_energy_unmet_kwh}</td><td>{row.mean_minimax_energy_unmet_kwh}</td><td>{row.mean_production_runtime_seconds} ± {row.production_runtime_stddev_seconds}</td><td>{row.mean_minimax_runtime_seconds} ± {row.minimax_runtime_stddev_seconds}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
        <Notice>Runtime comparison requires caution: production runtime is measured end-to-end around the optimizer call, while minimax runtime sums two solver-stage measurements. Solver statuses and unmet energy must be reported alongside peaks. A FEASIBLE result is not a proof of optimality.</Notice>
      </>}
    </div>
  );
}
