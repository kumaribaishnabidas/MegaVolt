import { useEffect, useMemo, useState } from "react";
import { api, getSiteScenario } from "../services/api";
import LoadChart from "../components/LoadChart";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";
import { buildSiteLimitSweep } from "../utils/sensitivity";
import { applyChargerPowerMultiplier, buildMultiVariableMatrix, scaleScenarioFleet, scenarioCsvCell } from "../utils/whatIfScenarios";

const number = (value, digits = 2) => Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—";

export default function ScenarioLab() {
  const [demoScenario, setDemoScenario] = useState(null);
  const [siteScenario, setSiteScenario] = useState(null);
  const [source, setSource] = useState("demo");
  const [baseLimit, setBaseLimit] = useState("100");
  const [stepKw, setStepKw] = useState("10");
  const [pointCount, setPointCount] = useState("5");
  const [chargerPowerMultiplier, setChargerPowerMultiplier] = useState("1");
  const [fleetScaleFactor, setFleetScaleFactor] = useState("1");
  const [multiVariable, setMultiVariable] = useState(false);
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [completed, setCompleted] = useState(0);

  useEffect(() => {
    async function loadScenarios() {
      try {
        const demo = await api.get("/api/demo/scenario");
        setDemoScenario(demo);
        setBaseLimit(String(demo.site_limit_kw));
      } catch (err) {
        setError(err.message);
      }
      try {
        const saved = await getSiteScenario();
        setSiteScenario(saved);
      } catch {
        setSiteScenario(null);
      }
    }
    loadScenarios();
  }, []);

  const scenario = source === "site" ? siteScenario : demoScenario;
  const summary = useMemo(() => {
    if (!results.length) return null;
    const bestCompletion = [...results].sort((a, b) =>
      b.result.metrics.completion_rate_percent - a.result.metrics.completion_rate_percent
    )[0];
    const lowestPeak = [...results].sort((a, b) =>
      a.result.metrics.coordinated_peak_kw - b.result.metrics.coordinated_peak_kw
    )[0];
    return { bestCompletion, lowestPeak };
  }, [results]);

  function changeSource(nextSource) {
    setSource(nextSource);
    const selected = nextSource === "site" ? siteScenario : demoScenario;
    if (selected) setBaseLimit(String(selected.site_limit_kw));
    setResults([]);
    setError("");
  }

  async function runSweep() {
    if (!scenario) return;
    let combinations;
    try {
      const limits = buildSiteLimitSweep(baseLimit, stepKw, multiVariable ? 3 : Number(pointCount));
      if (multiVariable) {
        combinations = buildMultiVariableMatrix(limits);
      } else {
        const scaled = scaleScenarioFleet(scenario, Number(fleetScaleFactor));
        applyChargerPowerMultiplier(scaled, Number(chargerPowerMultiplier));
        combinations = limits.map((limit) => ({
          limit,
          chargerPowerMultiplier: Number(chargerPowerMultiplier),
          fleetScaleFactor: Number(fleetScaleFactor),
        }));
      }
    } catch (err) {
      setError(err.message);
      return;
    }

    setBusy(true);
    setError("");
    setResults([]);
    setCompleted(0);
    const next = [];
    try {
      for (const combination of combinations) {
        const scaled = scaleScenarioFleet(scenario, combination.fleetScaleFactor);
        const transformed = applyChargerPowerMultiplier(scaled, combination.chargerPowerMultiplier);
        const result = await api.post("/api/simulation/run", {
          ...transformed,
          site_limit_kw: combination.limit,
          data_provenance: source === "demo" ? "synthetic_demo" : "user_supplied_unverified",
        });
        next.push({ ...combination, fleetCount: transformed.evs.length, result });
        setResults([...next]);
        setCompleted(next.length);
      }
    } catch (err) {
      setError(err.message + " The completed runs remain available below and in Simulation History.");
    } finally {
      setBusy(false);
    }
  }

  function downloadScenarioCsv() {
    const columns = ["experiment_mode", "site_limit_kw", "fleet_scale_factor", "ev_count", "charger_power_multiplier", "solver_status", "uncontrolled_peak_kw", "coordinated_peak_kw", "peak_reduction_kw", "energy_delivered_kwh", "energy_unmet_kwh", "completion_rate_percent", "history_id"];
    const rows = results.map(({ limit, chargerPowerMultiplier: factor, fleetScaleFactor: fleetFactor, fleetCount, result }) => ({
      experiment_mode: multiVariable ? "multi_variable" : "single_variable", site_limit_kw: limit, fleet_scale_factor: fleetFactor, ev_count: fleetCount, charger_power_multiplier: factor, solver_status: result.status,
      uncontrolled_peak_kw: result.metrics.uncontrolled_peak_kw, coordinated_peak_kw: result.metrics.coordinated_peak_kw,
      peak_reduction_kw: result.metrics.peak_reduction_kw, energy_delivered_kwh: result.metrics.total_energy_delivered_kwh,
      energy_unmet_kwh: result.metrics.total_energy_unmet_kwh, completion_rate_percent: result.metrics.completion_rate_percent, history_id: result.history_id,
    }));
    const csv = [columns.join(","), ...rows.map((row) => columns.map((key) => scenarioCsvCell(row[key])).join(","))].join("\r\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a"); anchor.href = url; anchor.download = "megavolt-what-if-scenarios.csv";
    document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="eyebrow">RESEARCH WORKBENCH</p>
        <h2 className="section-title">What-if Simulation Studio</h2>
        <p className="muted mt-1">Explore how site scheduling ceilings and assumed per-EV charger power affect the optimizer response.</p>
      </div>
      {error && <Notice type="error">{error}</Notice>}

      <section className="panel space-y-5 p-5 md:p-6">
        <div>
          <h3 className="font-semibold text-white">Experiment configuration</h3>
          <p className="muted mt-1">The building profile, request windows, requested energy and priorities stay fixed. Each run changes the site scheduling ceiling while applying one selected charger-power assumption to every EV request.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`rounded-xl px-4 py-2.5 text-sm font-semibold ${source === "demo" ? "bg-cyan-300 text-slate-950" : "border border-white/10 text-slate-300"}`} onClick={() => changeSource("demo")}>Synthetic demo</button>
          <button type="button" disabled={!siteScenario} className={`rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-40 ${source === "site" ? "bg-cyan-300 text-slate-950" : "border border-white/10 text-slate-300"}`} onClick={() => changeSource("site")}>Saved site inputs</button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <label className="field-label">Centre site ceiling (kW)
            <input className="field-input mt-2 w-full" type="number" min="0.1" step="0.1" value={baseLimit} onChange={(event) => setBaseLimit(event.target.value)} />
          </label>
          <label className="field-label">Sweep increment (kW)
            <input className="field-input mt-2 w-full" type="number" min="0.1" step="0.1" value={stepKw} onChange={(event) => setStepKw(event.target.value)} />
          </label>
          <label className="field-label">Assumed charger power
            <select disabled={multiVariable} className="field-input mt-2 w-full disabled:opacity-50" value={chargerPowerMultiplier} onChange={(event) => setChargerPowerMultiplier(event.target.value)}>
              <option value="0.5">50% of request rating</option>
              <option value="0.75">75% of request rating</option>
              <option value="1">100% baseline rating</option>
              <option value="1.25">125% of request rating</option>
              <option value="1.5">150% of request rating</option>
            </select>
          </label>
          <label className="field-label">Fleet size assumption
            <select disabled={multiVariable} className="field-input mt-2 w-full disabled:opacity-50" value={fleetScaleFactor} onChange={(event) => setFleetScaleFactor(event.target.value)}>
              <option value="1">1× baseline fleet</option>
              <option value="1.5">1.5× baseline fleet</option>
              <option value="2">2× baseline fleet</option>
              <option value="3">3× baseline fleet</option>
            </select>
          </label>
          <label className="field-label">Number of scenarios
            <select disabled={multiVariable} className="field-input mt-2 w-full disabled:opacity-50" value={pointCount} onChange={(event) => setPointCount(event.target.value)}>
              <option value="3">3 points</option>
              <option value="5">5 points</option>
              <option value="7">7 points</option>
            </select>
          </label>
        </div>
        <label className="flex items-start gap-3 rounded-xl border border-white/10 p-3 text-sm text-slate-200">
          <input type="checkbox" checked={multiVariable} onChange={(event) => setMultiVariable(event.target.checked)} className="mt-1" />
          <span><strong>Run multi-variable comparison matrix</strong><span className="mt-1 block text-xs text-slate-500">Runs 3 site ceilings × 3 charger-power assumptions (75%, 100%, 125%) × 3 fleet sizes (1×, 1.5×, 2×): 27 separately saved simulations. Individual selectors are replaced by this fixed, bounded research design.</span></span>
        </label>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">{scenario ? scenario.evs.length + " EV requests · " + scenario.building_load_kw.length + " slots · " + scenario.slot_minutes + "-minute resolution" + (multiVariable ? " · 27-run matrix" : "") : "Loading scenario inputs…"}</p>
          <button type="button" className="primary-button" onClick={runSweep} disabled={!scenario || busy}>
            {busy ? "Running " + completed + "/" + (multiVariable ? 27 : Number(pointCount)) + "…" : multiVariable ? "Run 27-scenario matrix" : "Run sensitivity sweep"}
          </button>
        </div>
        <Notice>Each run is saved as a simulation-history record. Fleet scaling deterministically replicates the supplied EV request pattern; it is a synthetic assumption, not a measured fleet count. Charger-power multipliers are software assumptions capped at the API maximum of 350 kW. The multi-variable matrix is limited to 27 runs. Neither control changes physical hardware or establishes a safe operating limit. Saved site inputs remain unverified.</Notice>
      </section>

      {results.length > 0 && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Completed scenarios" value={results.length} unit={`/ ${multiVariable ? 27 : pointCount}`} />
          <MetricCard label="Lowest coordinated peak" value={number(summary.lowestPeak.result.metrics.coordinated_peak_kw, 2)} unit="kW" detail={`At ${summary.lowestPeak.limit} kW ceiling`} tone="cyan" />
          <MetricCard label="Highest completion" value={number(summary.bestCompletion.result.metrics.completion_rate_percent, 1)} unit="%" detail={`At ${summary.bestCompletion.limit} kW ceiling`} tone="green" />
          <MetricCard label="Total unmet energy range" value={number(Math.min(...results.map((row) => row.result.metrics.total_energy_unmet_kwh)), 2)} unit="kWh min" detail={`Maximum ${number(Math.max(...results.map((row) => row.result.metrics.total_energy_unmet_kwh)), 2)} kWh`} tone="amber" />
        </div>

        <section className="panel space-y-4 p-5 md:p-6">
          <div><h3 className="font-semibold text-white">Demand response to site-ceiling changes</h3><p className="muted mt-1">Coordinated peak and configured ceiling are plotted for each independent run.</p></div>
          <LoadChart labels={results.map((row) => number(row.limit, 0) + "kW · " + number(row.chargerPowerMultiplier * 100, 0) + "% · " + number(row.fleetScaleFactor, 1) + "×")} series={[
            { label: "Coordinated peak", data: results.map((row) => row.result.metrics.coordinated_peak_kw), color: "var(--status-success)" },
            { label: "Configured ceiling", data: results.map((row) => row.limit), color: "var(--status-warning)", dash: [6, 6] },
          ]} title="Site demand (kW) by configured ceiling" />
        </section>

        <section className="panel space-y-4 p-5 md:p-6">
          <div><h3 className="font-semibold text-white">Unmet energy sensitivity</h3><p className="muted mt-1">Energy shortfall is shown separately from demand because these quantities use different units.</p></div>
          <LoadChart labels={results.map((row) => String(row.limit))} series={[
            { label: "Unmet energy", data: results.map((row) => row.result.metrics.total_energy_unmet_kwh), color: "var(--status-error)" },
          ]} title="Unmet energy (kWh) by configured ceiling" />
        </section>

        <section className="panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 p-5"><div><h3 className="font-semibold text-white">Scenario result matrix</h3><p className="muted mt-1">Every row is a separately persisted OR-Tools simulation.</p></div><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={downloadScenarioCsv}>Export scenario CSV</button></div>
          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Site ceiling (kW)</th><th>Fleet size</th><th>Charger power factor</th><th>Solver status</th><th>Unmanaged peak</th><th>Coordinated peak</th><th>Peak reduction</th><th>Delivered (kWh)</th><th>Unmet (kWh)</th><th>Completion</th><th>History ID</th></tr></thead>
              <tbody>{results.map(({ limit, chargerPowerMultiplier: factor, fleetCount, result }, index) => <tr key={`${limit}-${factor}-${index}`}>
                <td>{number(limit, 1)}</td><td>{fleetCount} EVs</td><td>{number(factor * 100, 0)}%</td><td>{result.status}</td>
                <td>{number(result.metrics.uncontrolled_peak_kw)}</td><td>{number(result.metrics.coordinated_peak_kw)}</td>
                <td>{number(result.metrics.peak_reduction_kw)}</td><td>{number(result.metrics.total_energy_delivered_kwh)}</td>
                <td>{number(result.metrics.total_energy_unmet_kwh)}</td><td>{number(result.metrics.completion_rate_percent, 1)}%</td>
                <td>#{result.history_id ?? "—"}</td>
              </tr>)}</tbody>
            </table>
          </div>
        </section>
      </>}
    </div>
  );
}
