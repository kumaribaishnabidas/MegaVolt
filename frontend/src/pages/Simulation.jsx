import { useEffect, useState } from "react";
import { api, getSiteScenario } from "../services/api";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import Notice from "../components/Notice";
import ChargingTimeline from "../components/ChargingTimeline";
import SimulationReport from "../components/SimulationReport";
import ChargeSparkline from "../components/ChargeSparkline";

function formatSlotLabel(index, slotMinutes = 60) {
  const totalMinutes = index * slotMinutes;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

function parseOptionalProfile(raw, slotCount, label) {
  if (!raw.trim()) return undefined;
  const values = raw.split(",").map((value) => Number(value.trim()));
  if (values.length !== slotCount || values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error(`${label} must contain exactly ${slotCount} finite, non-negative comma-separated values.`);
  }
  return values;
}

function downloadScheduleCsv(result) {
  const evIds = Object.keys(result.ev_charge_kw || {});
  const headers = ["slot", "time_label", "building_load_kw", "solar_generation_kw", "tariff_per_kwh", "unmanaged_total_kw", "coordinated_total_kw", "unmanaged_grid_import_kw", "coordinated_grid_import_kw", "site_limit_kw", ...evIds.map((id) => "ev_" + id + "_kw")];
  const rows = [headers];
  result.building_load_kw.forEach((buildingKw, index) => {
    const minutes = index * (result.slot_minutes ?? 60);
    const timeLabel = String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
    rows.push([index, timeLabel, buildingKw, result.solar_generation_kw?.[index] ?? 0, result.tariff_per_kwh?.[index] ?? "", result.uncontrolled_total_load_kw[index] ?? "", result.coordinated_total_load_kw[index] ?? "", result.uncontrolled_grid_import_kw?.[index] ?? result.uncontrolled_total_load_kw[index] ?? "", result.coordinated_grid_import_kw?.[index] ?? result.coordinated_total_load_kw[index] ?? "", result.site_limit_kw, ...evIds.map((id) => result.ev_charge_kw[id]?.[index] ?? 0)]);
  });
  const csv = rows.map((row) => row.map((value) => JSON.stringify(String(value))).join(",")).join("\r\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "megavolt-charging-schedule-" + new Date().toISOString().slice(0, 10) + ".csv";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}
export default function Simulation({ onResult }) {
  const [demoScenario, setDemoScenario] = useState(null);
  const [siteScenario, setSiteScenario] = useState(null);
  const [siteScenarioMessage, setSiteScenarioMessage] = useState("");
  const [source, setSource] = useState("demo");
  const [limit, setLimit] = useState(100);
  const [solarProfile, setSolarProfile] = useState("");
  const [tariffProfile, setTariffProfile] = useState("");
  const [savedSlotMinutes, setSavedSlotMinutes] = useState(60);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadScenarios() {
      try {
        const [demo, config] = await Promise.all([
          api.get("/api/demo/scenario"),
          api.get("/api/site-config"),
        ]);
        setDemoScenario(demo);
        setLimit(config.site_limit_kw ?? demo.site_limit_kw);
        setSavedSlotMinutes(config.slot_minutes ?? 60);
      } catch (err) {
        setError(err.message);
        return;
      }

      try {
        const saved = await getSiteScenario();
        setSiteScenario(saved);
        setSiteScenarioMessage("");
      } catch (err) {
        setSiteScenario(null);
        setSiteScenarioMessage(err.message);
      }
    }
    loadScenarios();
  }, []);

  const scenario = source === "site" ? siteScenario : demoScenario;

  async function refreshSiteScenario() {
    setError("");
    try {
      const saved = await api.get("/api/simulation/registered-scenario");
      setSiteScenario(saved);
      setSavedSlotMinutes(saved.slot_minutes ?? 60);
      setSiteScenarioMessage("");
      setSource("site");
      setResult(null);
    } catch (err) {
      setSiteScenario(null);
      setSiteScenarioMessage(err.message);
    }
  }

  async function run() {
    if (!scenario) return;
    const siteLimit = Number(limit);
    if (!Number.isFinite(siteLimit) || siteLimit <= 0) {
      setError("Enter a finite site capacity greater than zero.");
      return;
    }
    let solarGeneration;
    let tariff;
    try {
      solarGeneration = parseOptionalProfile(solarProfile, scenario.building_load_kw.length, "Solar generation");
      tariff = parseOptionalProfile(tariffProfile, scenario.building_load_kw.length, "Tariff");
    } catch (profileError) {
      setError(profileError.message);
      return;
    }
    setBusy(true);
    setError("");
    try {
      await api.put("/api/site-config", {
        site_limit_kw: siteLimit,
        slot_minutes: source === "site" ? (scenario.slot_minutes ?? 60) : savedSlotMinutes,
      });
      const output = await api.post("/api/simulation/run", {
        ...scenario,
        site_limit_kw: siteLimit,
        ...(solarGeneration ? { solar_generation_kw: solarGeneration } : {}),
        ...(tariff ? { tariff_per_kwh: tariff } : {}),
        data_provenance: source === "demo" ? "synthetic_demo" : "user_supplied_unverified",
      });
      setResult(output);
      onResult(output);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const metrics = result?.metrics;
  const labels = result?.building_load_kw.map((_, i) => formatSlotLabel(i, result.slot_minutes ?? scenario?.slot_minutes ?? savedSlotMinutes)) || [];

  return <div className="space-y-6">
    <div>
      <p className="eyebrow">OPTIMIZATION</p>
      <h2 className="section-title">Charging simulation</h2>
      <p className="muted">Compare unmanaged EV charging with the OR-Tools coordinated schedule.</p>
    </div>
    {error && <Notice type="error">{error}</Notice>}

    <section className="panel space-y-5 p-5 md:p-6">
      <div>
        <h3 className="font-semibold">Choose simulation data</h3>
        <p className="muted mt-1">Run the bundled example or use your registered EV requests and saved building profile.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition ${source === "demo" ? "bg-cyan-300 text-slate-950" : "border border-white/10 text-slate-300 hover:bg-white/5"}`} onClick={() => { setSource("demo"); setResult(null); }}>
          Synthetic demo
        </button>
        <button type="button" disabled={!siteScenario} className={`rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${source === "site" ? "bg-cyan-300 text-slate-950" : "border border-white/10 text-slate-300 hover:bg-white/5"}`} onClick={() => { setSource("site"); setResult(null); }}>
          Use my saved site data
        </button>
        <button type="button" className="rounded-xl border border-white/10 px-4 py-2.5 text-sm text-slate-300 hover:bg-white/5" onClick={refreshSiteScenario}>
          Refresh saved data
        </button>
      </div>
      {source === "site" && siteScenario ? (
        <Notice type="success">Using {siteScenario.evs.length} registered EV request(s) and {siteScenario.building_load_kw.length} saved building-load slot(s) at {siteScenario.slot_minutes}-minute resolution.</Notice>
      ) : (
        <div>
          <Notice>Demonstration data only — synthetic EV requests and building demand, not live site telemetry.</Notice>
          {!siteScenario && <p className="mt-3 text-xs text-amber-300">Custom site data is not ready: {siteScenarioMessage || "Register at least one EV charging request and save a building load profile."}</p>}
        </div>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-white">{source === "site" ? "Your saved site scenario" : "Synthetic 24-hour scenario"}</p>
          <p className="muted mt-1">{scenario ? `${scenario.evs.length} EV requests · ${scenario.building_load_kw.length} slots · ${scenario.slot_minutes}-minute resolution` : "Loading scenario…"}</p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="field-label">Site limit (kW)
            <input className="field-input w-32" type="number" min="1" step="0.1" value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
          <button className="primary-button" onClick={run} disabled={!scenario || busy}>
            {busy ? "Solving…" : "Run OR-Tools optimizer"}
          </button>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="field-label">Solar generation per slot (kW)
          <textarea className="field-input mt-2 min-h-24 w-full" value={solarProfile} onChange={(event) => setSolarProfile(event.target.value)} placeholder={`Optional · ${scenario?.building_load_kw.length ?? 24} comma-separated values`} />
          <span className="mt-1 block text-xs font-normal text-slate-500">Optional scenario assumption. Solar reduces modeled grid import and may support EV charging.</span>
        </label>
        <label className="field-label">Electricity tariff per slot (currency/kWh)
          <textarea className="field-input mt-2 min-h-24 w-full" value={tariffProfile} onChange={(event) => setTariffProfile(event.target.value)} placeholder={`Optional · ${scenario?.building_load_kw.length ?? 24} comma-separated values`} />
          <span className="mt-1 block text-xs font-normal text-slate-500">Optional scenario assumption. Lower tariff slots are preferred after capacity and peak-import objectives.</span>
        </label>
      </div>
      <p className="text-xs text-slate-500">Enter exactly one non-negative value per slot, separated by commas. Leave a field blank to disable that assumption. The selected site capacity is saved to PostgreSQL when the simulation runs.</p>
    </section>

    {metrics && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Unmanaged gross peak" value={metrics.uncontrolled_peak_kw.toFixed(1)} unit="kW" tone="rose" />
        <MetricCard label="Coordinated gross peak" value={metrics.coordinated_peak_kw.toFixed(1)} unit="kW" tone="green" />
        <MetricCard label="Gross peak reduction" value={metrics.peak_reduction_percent.toFixed(2)} unit="%" tone="cyan" />
        <MetricCard label="Energy completion" value={metrics.completion_rate_percent.toFixed(1)} unit="%" tone="green" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard label="Unmanaged grid-import peak" value={(metrics.uncontrolled_grid_import_peak_kw ?? metrics.uncontrolled_peak_kw).toFixed(1)} unit="kW" tone="rose" />
        <MetricCard label="Coordinated grid-import peak" value={(metrics.coordinated_grid_import_peak_kw ?? metrics.coordinated_peak_kw).toFixed(1)} unit="kW" tone="green" />
        {metrics.estimated_ev_charging_cost != null && <MetricCard label="Estimated EV charging cost" value={metrics.estimated_ev_charging_cost.toFixed(2)} unit="configured currency" tone="cyan" />}
      </div>
      <section className="panel p-5 md:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold">Grid import demand</h3>
            <p className="muted mt-1">Solver: {result.solver} · Status: {result.status}</p>
            <p className="mt-1 text-xs text-slate-500">The chart compares the unmanaged baseline with the returned coordinated schedule.</p>
          </div>
          <div className="flex flex-wrap gap-2"><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={() => downloadScheduleCsv(result)}>↓ Export schedule CSV</button><SimulationReport result={result} scenarioLabel={source === "site" ? "User-managed saved scenario" : "Synthetic demonstration scenario"} /></div>
        </div>
        <LoadChart labels={labels} series={[
          { label: "Unmanaged grid import", data: result.uncontrolled_grid_import_kw || result.uncontrolled_total_load_kw, color: "var(--status-error)" },
          { label: "Coordinated grid import", data: result.coordinated_grid_import_kw || result.coordinated_total_load_kw, color: "var(--status-success)" },
          { label: "Grid-import ceiling", data: labels.map(() => result.site_limit_kw), color: "var(--status-warning)", dash: [6, 6] },
        ]} title="" />
      </section>
      <ChargingTimeline result={result} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Energy requested" value={metrics.total_energy_requested_kwh.toFixed(1)} unit="kWh" />
        <MetricCard label="Energy delivered" value={metrics.total_energy_delivered_kwh.toFixed(1)} unit="kWh" tone="green" />
        <MetricCard label="Energy unmet" value={metrics.total_energy_unmet_kwh.toFixed(2)} unit="kWh" tone="amber" />
        <MetricCard label="Coordinated overload" value={metrics.coordinated_overload_duration_hours.toFixed(1)} unit="hours" tone={metrics.coordinated_overload_slots ? "rose" : "green"} />
      </div>
      {result.fairness && <section className="panel space-y-3 p-5 md:p-6">
        <div><h3 className="font-semibold">EV fulfilment fairness</h3><p className="muted mt-1">The scheduler improves fulfilment equality only after preserving the priority-weighted energy outcome.</p></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-400">Jain fairness index</p><p className="mt-1 text-2xl font-semibold text-cyan-200">{Number(result.fairness.jain_fairness_index ?? 1).toFixed(3)}</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-400">Fulfilment gap</p><p className="mt-1 text-2xl font-semibold text-cyan-200">{(Number(result.fairness.fulfillment_gap ?? 0) * 100).toFixed(1)} pp</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-400">Mean fulfilment</p><p className="mt-1 text-2xl font-semibold text-cyan-200">{Number(result.fairness.mean_fulfillment_percent ?? 100).toFixed(1)}%</p></div>
        </div>
        <p className="text-xs text-slate-500">{result.fairness.interpretation}</p>
      </section>}
      <section className="panel space-y-4 p-5 md:p-6">
        <div><h3 className="font-semibold">Coordination decision analysis</h3><p className="muted mt-1">Potential contention and per-EV unmet-energy explanations from this schedule.</p></div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-400">Potential bottleneck slots</p><p className="mt-1 text-2xl font-semibold text-amber-300">{result.coordination_analysis?.bottleneck_slot_count ?? 0}</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-400">EVs with unmet energy</p><p className="mt-1 text-2xl font-semibold text-amber-300">{Object.values(result.ev_energy_unmet_kwh || {}).filter((value) => value > 0.000001).length}</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-xs text-slate-400">EV requests</p><p className="mt-1 text-2xl font-semibold text-cyan-200">{Object.keys(result.ev_charge_kw || {}).length}</p></div>
        </div>
        {(result.coordination_analysis?.bottleneck_slots || []).length ? <div className="overflow-x-auto">
          <h4 className="mb-2 text-sm font-semibold text-white">Potential capacity contention by slot</h4>
          <table className="w-full text-left text-xs"><thead className="text-slate-400"><tr><th className="py-2 pr-3">Slot</th><th className="py-2 pr-3">Headroom</th><th className="py-2 pr-3">Concurrent rated power</th><th className="py-2 pr-3">Excess</th><th className="py-2">EV requests</th></tr></thead>
            <tbody>{result.coordination_analysis.bottleneck_slots.map((item) => <tr key={item.slot} className="border-t border-white/10"><td className="py-2 pr-3">{item.slot}</td><td className="py-2 pr-3">{item.available_headroom_kw.toFixed(2)} kW</td><td className="py-2 pr-3">{item.concurrent_rated_power_kw.toFixed(2)} kW</td><td className="py-2 pr-3 text-amber-300">{item.rated_power_excess_kw.toFixed(2)} kW</td><td className="py-2">{item.ev_ids.join(", ")}</td></tr>)}</tbody></table>
        </div> : <Notice type="success">No slot has simultaneous EV rated power above calculated site headroom in this scenario.</Notice>}
        <div className="space-y-2"><h4 className="text-sm font-semibold text-white">Why energy may remain unmet</h4>
          {Object.entries(result.coordination_analysis?.ev_diagnostics || {}).filter(([, item]) => item.unmet_energy_kwh > 0.000001).map(([id, item]) => <div key={id} className="rounded-xl border border-amber-300/20 bg-amber-300/[0.04] p-3">
            <p className="text-sm font-semibold text-white">{id} · {item.unmet_energy_kwh.toFixed(2)} kWh unmet</p><p className="mt-1 text-sm text-slate-300">{item.explanation}</p>
            <p className="mt-1 text-xs text-slate-500">Individual headroom potential: {item.individual_site_headroom_max_energy_kwh.toFixed(2)} kWh · Charger/window maximum: {item.charger_window_max_energy_kwh.toFixed(2)} kWh</p>
            {item.overlapping_ev_ids.length > 0 && <p className="mt-1 text-xs text-slate-500">Overlapping requests: {item.overlapping_ev_ids.join(", ")}</p>}
          </div>)}
          {!Object.values(result.coordination_analysis?.ev_diagnostics || {}).some((item) => item.unmet_energy_kwh > 0.000001) && <p className="text-sm text-emerald-300">All EV energy requests were fulfilled in this schedule.</p>}
        </div><p className="text-xs text-slate-500">{result.coordination_analysis?.interpretation_note}</p>
      </section>
      <section className="panel overflow-hidden">
        <div className="border-b border-white/10 p-5"><h3 className="font-semibold">Per-EV charging result</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400">
              <tr><th className="px-5 py-3">EV</th><th className="px-5 py-3">Delivered</th><th className="px-5 py-3">Unmet</th><th className="px-5 py-3">Fulfilment</th><th className="px-5 py-3">Scheduled slots</th><th className="px-5 py-3">Charging profile (shaded = plug-in window)</th></tr>
            </thead>
            <tbody>{Object.entries(result.ev_charge_kw).map(([id, slots]) => (
              <tr key={id} className="border-t border-white/[0.07] align-top">
                <td className="px-5 py-4 font-medium text-white">{id}</td>
                <td className="px-5 py-4 text-emerald-300">{result.ev_energy_delivered_kwh[id].toFixed(2)} kWh</td>
                <td className="px-5 py-4 text-amber-300">{result.ev_energy_unmet_kwh[id].toFixed(2)} kWh</td>
                <td className="px-5 py-4 text-cyan-200"><span>{(result.ev_allocation_summary?.[id]?.energy_fulfillment_percent ?? 0).toFixed(1)}%</span><span className="fulfilment-bar mt-2"><span style={{ width: `${Math.min(100, result.ev_allocation_summary?.[id]?.energy_fulfillment_percent ?? 0)}%` }} /></span></td>
                <td className="px-5 py-4 text-slate-300">{result.ev_allocation_summary?.[id]?.scheduled_slots ?? slots.filter((power) => power > 0).length} / {result.ev_allocation_summary?.[id]?.available_slots ?? "—"}</td>
                <td className="px-5 py-3"><ChargeSparkline evId={id} slots={slots} slotMinutes={result.slot_minutes ?? 60} arrivalSlot={result.ev_allocation_summary?.[id]?.arrival_slot} departureSlot={result.ev_allocation_summary?.[id]?.departure_slot} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>
      <Notice>Electrical limitation: the scheduler respects the configured site import limit for EV charging. It does not model transformer thermal limits, phase imbalance, voltage drop, relay curves, or operate physical chargers.</Notice>
    </>}
  </div>;
}
