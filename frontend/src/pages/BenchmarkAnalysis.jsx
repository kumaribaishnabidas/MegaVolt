import { useMemo, useState } from "react";
import DataTable from "../components/DataTable";
import LoadChart from "../components/LoadChart";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";
import { numericCell, parseCsv } from "../utils/csv";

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
          <h3 className="font-semibold text-[var(--text-primary)]">Load benchmark experiment files</h3>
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
          <div className="border-b border-white/10 p-5"><h3 className="font-semibold text-[var(--text-primary)]">Raw trial data</h3><p className="muted mt-1">Showing up to 100 rows; retain the CSV as the complete experiment record.</p></div>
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
          <div><h3 className="font-semibold text-[var(--text-primary)]">Mean coordinated peak by experiment group</h3><p className="muted mt-1">Production objective and isolated minimax benchmark, evaluated on paired synthetic inputs.</p></div>
          <LoadChart labels={chartData.labels} series={[
            { label: "Production mean peak", data: chartData.productionPeak, color: "var(--status-success)" },
            { label: "Minimax mean peak", data: chartData.minimaxPeak, color: "var(--accent-secondary)" },
          ]} title="Mean coordinated peak demand (kW)" />
        </section>
        <section className="panel space-y-4 p-5 md:p-6">
          <div><h3 className="font-semibold text-[var(--text-primary)]">Mean unmet energy by experiment group</h3><p className="muted mt-1">Energy completion is evaluated alongside demand outcomes to avoid interpreting peak changes in isolation.</p></div>
          <LoadChart labels={chartData.labels} series={[
            { label: "Production mean unmet", data: chartData.productionUnmet, color: "var(--status-error)" },
            { label: "Minimax mean unmet", data: chartData.minimaxUnmet, color: "var(--status-warning)" },
          ]} title="Mean unmet energy (kWh)" />
        </section>
        <section className="panel overflow-hidden">
          <div className="border-b border-white/10 p-5"><h3 className="font-semibold text-[var(--text-primary)]">Grouped research summary</h3><p className="muted mt-1">Mean values, sample standard deviations and optimality counts from the runner.</p></div>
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
