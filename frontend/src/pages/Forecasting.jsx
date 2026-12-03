import { useEffect, useMemo, useState } from "react";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend } from "chart.js";
import { Line } from "react-chartjs-2";
import { compareForecastRuns } from "../utils/forecastComparison";
import { buildForecastComparisonCsv } from "../utils/forecastReport";
import { parseForecastCsv } from "../utils/forecastCsv";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Tooltip, Legend);

const foldMetricOptions = [
  { value: "mae_kw", label: "Mean absolute error (MAE)", unit: "kW" },
  { value: "rmse_kw", label: "Root mean square error (RMSE)", unit: "kW" },
  { value: "smape_percent", label: "Symmetric mean absolute percentage error (sMAPE)", unit: "%" },
];

const foldChartOptions = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: "index", intersect: false },
  plugins: {
    legend: { position: "bottom", labels: { color: "var(--text-primary)", usePointStyle: true, boxWidth: 8 } },
    tooltip: { callbacks: { label: (context) => `${context.dataset.label}: ${Number(context.parsed.y).toFixed(3)}` } },
  },
  scales: {
    x: { ticks: { color: "var(--text-muted)" }, grid: { color: "color-mix(in srgb,var(--text-muted) 8%,transparent)" }, title: { display: true, text: "Chronological validation fold", color: "var(--text-muted)" } },
    y: { beginAtZero: true, ticks: { color: "var(--text-muted)" }, grid: { color: "color-mix(in srgb,var(--text-muted) 10%,transparent)" }, title: { display: true, text: "Forecast error", color: "var(--text-muted)" } },
  },
};

function formatMetric(value) {
  return Number.isFinite(value) ? value.toFixed(3) : "—";
}

export default function Forecasting() {
  const [data, setData] = useState(null);
  const [horizon, setHorizon] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [csvError, setCsvError] = useState("");
  const [dataset, setDataset] = useState(null);
  const [fileName, setFileName] = useState("");
  const [runName, setRunName] = useState("");
  const [provenance, setProvenance] = useState("User-supplied timestamped site load data");
  const [modelVersion, setModelVersion] = useState("linear-trend-v1");
  const [minTrain, setMinTrain] = useState(48);
  const [validationHorizon, setValidationHorizon] = useState(4);
  const [stepSize, setStepSize] = useState(4);
  const [saving, setSaving] = useState(false);
  const [runs, setRuns] = useState([]);
  const [historyError, setHistoryError] = useState("");
  const [expandedRun, setExpandedRun] = useState(null);
  const [selectedRunIds, setSelectedRunIds] = useState([]);
  const [foldMetric, setFoldMetric] = useState("mae_kw");

  async function refresh(nextHorizon = horizon) {
    setBusy(true);
    setError("");
    try {
      const result = await api.get(`/api/analytics/load-forecast?horizon=${nextHorizon}`);
      setData(result);
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setBusy(false);
    }
  }

  async function refreshRuns() {
    setHistoryError("");
    try {
      const result = await api.get("/api/energy/forecast-validation-runs?limit=30");
      setRuns(result.items || []);
    } catch (err) {
      setHistoryError(err.message);
    }
  }

  useEffect(() => { refresh(4); refreshRuns(); }, []);

  async function handleFile(event) {
    const file = event.target.files?.[0];
    setDataset(null);
    setFileName("");
    setCsvError("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setCsvError("Choose a CSV file with timestamp and load_kw columns.");
      return;
    }
    try {
      const parsed = parseForecastCsv(await file.text());
      setDataset(parsed);
      setFileName(file.name);
      if (!runName.trim()) setRunName(file.name.replace(/\.csv$/i, ""));
    } catch (err) {
      setCsvError(err.message);
    }
  }

  async function saveValidation(event) {
    event.preventDefault();
    if (!dataset) { setCsvError("Upload a valid CSV before running validation."); return; }
    setSaving(true);
    setCsvError("");
    try {
      const result = await api.post("/api/energy/forecast-validation-runs", {
        name: runName.trim(),
        model_version: modelVersion.trim(),
        data_provenance: provenance.trim(),
        timestamps: dataset.timestamps,
        load_kw: dataset.load_kw,
        configuration: { min_train_size: Number(minTrain), horizon: Number(validationHorizon), step_size: Number(stepSize) },
      });
      setRuns((current) => [result, ...current.filter((item) => item.id !== result.id)]);
      setExpandedRun(result.id);
    } catch (err) {
      setCsvError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const backtest = data?.backtest;
  const selectedRuns = useMemo(() => selectedRunIds.map((id) => runs.find((run) => run.id === id)).filter(Boolean), [selectedRunIds, runs]);
  const comparison = useMemo(() => selectedRuns.length >= 2 ? compareForecastRuns(selectedRuns) : null, [selectedRuns]);
  function exportComparisonCsv() {
    if (!comparison) return;
    const csv = buildForecastComparisonCsv(selectedRuns, comparison);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `megavolt-forecast-comparison-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  }

  const canSubmit = Boolean(dataset && runName.trim() && provenance.trim() && modelVersion.trim() && Number.isInteger(Number(minTrain)) && Number(minTrain) >= 3 && Number.isInteger(Number(validationHorizon)) && Number(validationHorizon) >= 1 && Number.isInteger(Number(stepSize)) && Number(stepSize) >= 1 && dataset.load_kw.length >= Number(minTrain) + Number(validationHorizon));

  return <div className="space-y-6">
    <div>
      <p className="eyebrow">PREDICTIVE ENERGY MANAGEMENT</p>
      <h2 className="section-title">Building load forecast</h2>
      <p className="muted">Explore a simple forecast and validate it against chronological, timestamped load history.</p>
    </div>
    <Notice type="info">Forecasts are advisory. The saved-profile forecast below uses one ordered sequence; the rolling-origin workspace evaluates timestamped observations over successive future-only windows. Neither result is automatically connected to the charging optimizer.</Notice>
    {error && <Notice type="error">{error}</Notice>}
    <section className="panel flex flex-wrap items-end justify-between gap-4 p-5">
      <label className="field-label min-w-48">Forecast horizon
        <select className="field-input" value={horizon} onChange={(e) => setHorizon(Number(e.target.value))}>
          {[1,2,4,6,8,12,24].map((n) => <option key={n} value={n}>{n} future slots</option>)}
        </select>
      </label>
      <button type="button" className="primary-button" disabled={busy} onClick={() => refresh(horizon)}>{busy ? "Calculating…" : "Generate forecast"}</button>
    </section>
    {data && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Observed slots" value={data.training_summary.observed_slots} unit="slots" />
        <MetricCard label="Forecast peak" value={Math.max(...data.forecast_kw).toFixed(1)} unit="kW" tone="cyan" />
        <MetricCard label="Trend backtest MAE" value={backtest.linear_trend.mae_kw.toFixed(2)} unit="kW" />
        <MetricCard label="Trend backtest RMSE" value={backtest.linear_trend.rmse_kw.toFixed(2)} unit="kW" tone="amber" />
      </div>
      <section className="panel space-y-4 p-5 md:p-6">
        <div><h3 className="font-semibold">Chronological holdout evaluation</h3><p className="muted mt-1">The final 20% of the saved profile is held out; the trend is fitted only on earlier slots.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4"><p className="text-xs text-slate-400">Linear trend</p><p className="mt-2 text-xl font-bold text-cyan-200">{backtest.linear_trend.mae_kw.toFixed(2)} kW MAE</p><p className="text-xs text-slate-500">{backtest.linear_trend.rmse_kw.toFixed(2)} kW RMSE</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4"><p className="text-xs text-slate-400">Last-value persistence</p><p className="mt-2 text-xl font-bold text-amber-200">{backtest.persistence_baseline.mae_kw.toFixed(2)} kW MAE</p><p className="text-xs text-slate-500">{backtest.persistence_baseline.rmse_kw.toFixed(2)} kW RMSE</p></div>
        </div>
        <p className="text-xs text-slate-500">Lower MAE/RMSE indicates lower error on this holdout only. This single profile backtest is not an estimate of generalization to future days.</p>
        <Notice>Forecast bands are heuristic residual ranges, not calibrated statistical prediction intervals. Validate with timestamped multi-day holdouts before operational interpretation.</Notice>
        <h4 className="font-semibold text-white">Forecast values</h4>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {data.forecast_kw.map((value, index) => <div key={index} className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-500">Future slot {index + 1}</p><p className="mt-1 text-lg font-bold text-cyan-100">{value.toFixed(2)} kW</p><p className="mt-1 text-[11px] text-slate-500">Heuristic 80% band</p><p className="text-xs text-slate-400">{data.forecast_interval.lower_kw[index].toFixed(2)}–{data.forecast_interval.upper_kw[index].toFixed(2)} kW</p></div>)}
        </div>
      </section>
    </>}
    <section className="panel space-y-5 p-5 md:p-6">
      <div>
        <p className="eyebrow">RESEARCH WORKSPACE</p>
        <h3 className="text-lg font-semibold text-white">Validate timestamped load data</h3>
        <p className="muted mt-1">Upload a CSV, choose the evaluation window, and save a reproducible validation record.</p>
      </div>
      <div className="rounded-xl border border-dashed border-cyan-300/30 bg-cyan-300/[0.03] p-4">
        <label className="field-label block">Load history CSV
          <input className="field-input mt-2" type="file" accept=".csv,text/csv" onChange={handleFile} />
        </label>
        <p className="mt-2 text-xs text-slate-500">Required headers: timestamp,load_kw. Include at least 15 observations in strictly increasing ISO-8601 timestamp order.</p>
        {fileName && dataset && <p className="mt-3 text-sm text-cyan-100">{fileName} · {dataset.load_kw.length.toLocaleString()} observations · {Math.min(...dataset.load_kw).toFixed(2)}–{Math.max(...dataset.load_kw).toFixed(2)} kW</p>}
      </div>
      {csvError && <Notice type="error">{csvError}</Notice>}
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={saveValidation}>
        <label className="field-label">Validation run name
          <input className="field-input mt-2" value={runName} maxLength={160} onChange={(e) => setRunName(e.target.value)} placeholder="e.g. Apartment weekday baseline" required />
        </label>
        <label className="field-label">Model version label
          <input className="field-input mt-2" value={modelVersion} maxLength={80} onChange={(e) => setModelVersion(e.target.value)} required />
        </label>
        <label className="field-label sm:col-span-2">Data provenance
          <input className="field-input mt-2" value={provenance} maxLength={160} onChange={(e) => setProvenance(e.target.value)} required />
        </label>
        <label className="field-label">Initial training slots
          <input className="field-input mt-2" type="number" min="3" max="99996" value={minTrain} onChange={(e) => setMinTrain(e.target.value)} required />
        </label>
        <label className="field-label">Forecast horizon (slots)
          <input className="field-input mt-2" type="number" min="1" max="99997" value={validationHorizon} onChange={(e) => setValidationHorizon(e.target.value)} required />
        </label>
        <label className="field-label">Step between origins
          <input className="field-input mt-2" type="number" min="1" max="100000" value={stepSize} onChange={(e) => setStepSize(e.target.value)} required />
        </label>
        <div className="flex items-end sm:justify-end">
          <button type="submit" className="primary-button w-full sm:w-auto" disabled={!canSubmit || saving}>{saving ? "Running validation…" : "Run and save validation"}</button>
        </div>
      </form>
      <p className="text-xs leading-5 text-slate-500">The backend reruns the validation. It stores the dataset fingerprint, configuration, computed metrics and fold summaries—not the uploaded raw observations. Keep your source CSV locally if you need to reproduce the run later.</p>
    </section>
    {comparison && <section className="forecast-print-area panel space-y-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="eyebrow">EXPERIMENT ANALYSIS</p><h3 className="text-lg font-semibold text-white">Compare selected runs</h3><p className="muted mt-1">Metric differences are measured against the first selected run.</p></div>
        <div className="flex flex-wrap gap-2 forecast-report-actions">
          <button type="button" className="secondary-button" onClick={exportComparisonCsv}>Download CSV report</button>
          <button type="button" className="secondary-button" onClick={() => window.print()}>Print / Save PDF</button>
          <button type="button" className="secondary-button" onClick={() => setSelectedRunIds([])}>Clear selection</button>
        </div>
      </div>
      <div className="hidden forecast-print-heading">
        <h1>MegaVolt — Forecast validation comparison</h1>
        <p>Generated {new Date().toLocaleString()} · Reference run: {selectedRuns[0]?.name}</p>
        <p>Comparability: {comparison.comparability}</p>
      </div>
      <div className="hidden forecast-print-metadata">
        {selectedRuns.map((run) => <div key={run.id}><strong>{run.name}</strong> · ID {run.id} · {run.model_version} · {run.observation_count} observations<br />Dataset SHA-256: {run.dataset_sha256}<br />Configuration: {run.configuration.min_train_size} training / {run.configuration.horizon} horizon / {run.configuration.step_size} step</div>)}
      </div>
      {comparison.comparability === "like-for-like" ? <Notice type="success">Like-for-like comparison: same dataset fingerprint, model version and validation configuration.</Notice> : comparison.sameDataset ? <Notice type="warning">Same dataset, different model version or validation configuration. Differences cannot be attributed to model quality alone.</Notice> : <Notice type="warning">Different dataset fingerprints detected. Treat this as a cross-dataset comparison, not a controlled model comparison.</Notice>}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-xs">
          <thead><tr className="border-b border-white/10 text-slate-400"><th className="py-2 pr-3">Metric</th>{selectedRuns.map((run) => <th key={run.id} className="py-2 px-3">{run.name}</th>)}</tr></thead>
          <tbody>{comparison.metrics.map((metric) => <tr key={metric.key} className="border-b border-white/5"><td className="py-3 pr-3 font-medium text-slate-300">{metric.label}</td>{metric.values.map((entry, index) => {
            const baseline = metric.values[0].value;
            const delta = index === 0 || entry.value == null || baseline == null ? null : entry.value - baseline;
            return <td key={entry.runId} className="py-3 px-3 text-slate-200">{formatMetric(entry.value)}{delta != null && <span className={delta < 0 ? "ml-2 text-emerald-300" : delta > 0 ? "ml-2 text-amber-300" : "ml-2 text-slate-500"}>{delta > 0 ? "+" : ""}{formatMetric(delta)}</span>}</td>;
          })}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs leading-5 text-slate-500">For MAE, RMSE and sMAPE, lower is better. Use like-for-like runs to assess a model/configuration change. The first selected run is the reference.</p>
    </section>}
    <section className="panel space-y-4 p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h3 className="text-lg font-semibold text-white">Saved validation history</h3><p className="muted mt-1">Select two to four runs to compare forecast accuracy and validation settings.</p></div>
        <button type="button" className="secondary-button" onClick={refreshRuns}>Refresh history</button>
      </div>
      {historyError && <Notice type="error">{historyError}</Notice>}
      {runs.length === 0 ? <p className="rounded-xl border border-white/10 p-5 text-sm text-slate-400">No saved validation runs yet. Upload a timestamped CSV above to create the first record.</p> : <div className="space-y-3">
        {runs.map((run) => <article key={run.id} className="rounded-xl border border-white/10 bg-white/[0.02] p-4">
          <button type="button" className="flex w-full flex-wrap items-center justify-between gap-3 text-left" onClick={() => setExpandedRun((current) => current === run.id ? null : run.id)} aria-expanded={expandedRun === run.id}>
            <span className="min-w-0"><span className="block font-semibold text-white">{run.name}</span><span className="mt-1 block text-xs text-slate-500">{new Date(run.created_at).toLocaleString()} · {run.observation_count} observations · {run.model_version}</span></span>
            <span className="text-sm text-cyan-200">{expandedRun === run.id ? "Hide details" : "View results"}</span>
          </button>
          <label className="mb-3 flex cursor-pointer items-center gap-2 text-xs text-slate-300">
            <input type="checkbox" checked={selectedRunIds.includes(run.id)} disabled={!selectedRunIds.includes(run.id) && selectedRunIds.length >= 4} onChange={(event) => setSelectedRunIds((current) => event.target.checked ? [...current, run.id] : current.filter((id) => id !== run.id))} />
            Include in comparison
          </label>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <MetricCard label="Folds" value={run.metrics.fold_count} />
            <MetricCard label="Trend MAE" value={formatMetric(run.metrics.linear_trend.mae_kw)} unit="kW" />
            <MetricCard label="Persistence MAE" value={formatMetric(run.metrics.persistence_baseline.mae_kw)} unit="kW" />
            <MetricCard label="sMAPE (trend)" value={formatMetric(run.metrics.linear_trend.smape_percent)} unit="%" />
          </div>
          {expandedRun === run.id && <div className="mt-4 space-y-3 border-t border-white/10 pt-4">
            <p className="break-all text-xs text-slate-500">Dataset SHA-256: {run.dataset_sha256}</p>
            <p className="text-xs text-slate-400">Provenance: {run.data_provenance} · Configuration: {run.configuration.min_train_size} training / {run.configuration.horizon} horizon / {run.configuration.step_size} step</p>
            <section className="rounded-xl border border-white/10 bg-slate-950/30 p-4">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div><h4 className="font-semibold text-white">Forecast accuracy across validation folds</h4><p className="mt-1 text-xs text-slate-500">Each point evaluates a future-only test window. Lower error is better; folds are chronological.</p></div>
                <label className="field-label min-w-56">Error metric
                  <select className="field-input mt-1" value={foldMetric} onChange={(event) => setFoldMetric(event.target.value)}>
                    {foldMetricOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                  </select>
                </label>
              </div>
              {(() => {
                const metric = foldMetricOptions.find((option) => option.value === foldMetric) || foldMetricOptions[0];
                const chartData = {
                  labels: run.folds.map((fold) => `Fold ${fold.fold}`),
                  datasets: [
                    { label: "Linear trend", data: run.folds.map((fold) => fold.linear_trend?.[metric.value] ?? null), borderColor: "var(--accent-secondary)", backgroundColor: "color-mix(in srgb,var(--accent-secondary) 14%,transparent)", pointBackgroundColor: "var(--accent-secondary)", pointRadius: 3, borderWidth: 2, tension: 0.2, spanGaps: false },
                    { label: "Persistence baseline", data: run.folds.map((fold) => fold.persistence_baseline?.[metric.value] ?? null), borderColor: "var(--status-warning)", backgroundColor: "color-mix(in srgb,var(--status-warning) 12%,transparent)", pointBackgroundColor: "var(--status-warning)", pointRadius: 3, borderWidth: 2, tension: 0.2, spanGaps: false },
                  ],
                };
                return <div className="mt-4">
                  <p className="mb-2 text-xs text-slate-400">Metric unit: {metric.unit}</p>
                  <div className="h-64 min-w-0"><Line data={chartData} options={foldChartOptions} /></div>
                </div>;
              })()}
              <p className="mt-2 text-xs leading-5 text-slate-500">The chart compares the trend model with the last-value persistence baseline for this saved run. It does not imply that either model is accurate for unmeasured future operating conditions.</p>
            </section>
            <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead><tr className="border-b border-white/10 text-slate-400"><th className="py-2 pr-3">Fold</th><th className="py-2 pr-3">Training slots</th><th className="py-2 pr-3">Test period</th><th className="py-2 pr-3">Trend MAE</th><th className="py-2">Persistence MAE</th></tr></thead><tbody>{run.folds.map((fold) => <tr key={fold.fold} className="border-b border-white/5 text-slate-300"><td className="py-2 pr-3">{fold.fold}</td><td className="py-2 pr-3">{fold.training_slots}</td><td className="py-2 pr-3">{fold.test_start} – {fold.test_end}</td><td className="py-2 pr-3">{formatMetric(fold.linear_trend.mae_kw)} kW</td><td className="py-2">{formatMetric(fold.persistence_baseline.mae_kw)} kW</td></tr>)}</tbody></table></div>
            <p className="text-xs leading-5 text-slate-500">{run.metrics.validation_note} Raw observations persisted: no.</p>
          </div>}
        </article>)}
      </div>}
    </section>
  </div>;
}
