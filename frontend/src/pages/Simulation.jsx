import { useEffect, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import Notice from "../components/Notice";

export default function Simulation({ onResult }) {
  const [scenario, setScenario] = useState(null);
  const [limit, setLimit] = useState(100);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    Promise.all([api.get("/api/demo/scenario"), api.get("/api/site-config")])
      .then(([data, config]) => {
        setScenario(data);
        setLimit(config.site_limit_kw ?? data.site_limit_kw);
      })
      .catch((err) => setError(err.message));
  }, []);

  async function run() {
    if (!scenario) return;
    const siteLimit = Number(limit);
    if (!Number.isFinite(siteLimit) || siteLimit <= 0) {
      setError("Enter a finite site capacity greater than zero.");
      return;
    }
    setBusy(true); setError("");
    try {
      await api.put("/api/site-config", { site_limit_kw: siteLimit });
      const output = await api.post("/api/simulation/run", { ...scenario, site_limit_kw: siteLimit });
      setResult(output); onResult(output);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const metrics = result?.metrics;
  const labels = result?.building_load_kw.map((_, i) => `${String(i).padStart(2, "0")}:00`) || [];
  return <div className="space-y-6">
    <div><p className="eyebrow">OPTIMIZATION</p><h2 className="section-title">Charging simulation</h2><p className="muted">Compare unmanaged EV charging with the OR-Tools coordinated schedule.</p></div>
    {error && <Notice type="error">{error}</Notice>}
    <section className="panel flex flex-wrap items-end justify-between gap-4 p-5 md:p-6">
      <div><h3 className="font-semibold">Synthetic 24-hour scenario</h3><p className="muted mt-1">{scenario ? `${scenario.evs.length} EV requests · ${scenario.building_load_kw.length} hourly slots` : "Loading scenario…"}</p><p className="mt-2 text-xs text-amber-300">Demonstration data only — not live site telemetry. The selected site limit is saved to PostgreSQL when the simulation runs.</p></div>
      <div className="flex flex-wrap items-end gap-3"><label className="field-label">Site limit (kW)<input className="field-input w-32" type="number" min="1" step="1" value={limit} onChange={(e) => setLimit(e.target.value)} /></label><button className="primary-button" onClick={run} disabled={!scenario || busy}>{busy ? "Solving…" : "Run OR-Tools optimizer"}</button></div>
    </section>
    {metrics && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Unmanaged peak" value={metrics.uncontrolled_peak_kw.toFixed(1)} unit="kW" tone="rose" />
        <MetricCard label="Coordinated peak" value={metrics.coordinated_peak_kw.toFixed(1)} unit="kW" tone="green" />
        <MetricCard label="Peak reduction" value={metrics.peak_reduction_percent.toFixed(2)} unit="%" tone="cyan" />
        <MetricCard label="Energy completion" value={metrics.completion_rate_percent.toFixed(1)} unit="%" tone="green" />
      </div>
      <section className="panel p-5 md:p-6"><div className="mb-5"><h3 className="font-semibold">Total site demand</h3><p className="muted mt-1">Solver: {result.solver} · Status: {result.status}</p></div><LoadChart labels={labels} series={[
        { label: "Unmanaged", data: result.uncontrolled_total_load_kw, color: "#fb7185" },
        { label: "Coordinated", data: result.coordinated_total_load_kw, color: "#34d399" },
        { label: "Site limit", data: labels.map(() => result.site_limit_kw), color: "#fbbf24", dash: [6, 6] },
      ]} title="" /></section>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Energy requested" value={metrics.total_energy_requested_kwh.toFixed(1)} unit="kWh" />
        <MetricCard label="Energy delivered" value={metrics.total_energy_delivered_kwh.toFixed(1)} unit="kWh" tone="green" />
        <MetricCard label="Energy unmet" value={metrics.total_energy_unmet_kwh.toFixed(2)} unit="kWh" tone="amber" />
        <MetricCard label="Coordinated overload" value={metrics.coordinated_overload_duration_hours.toFixed(1)} unit="hours" tone={metrics.coordinated_overload_slots ? "rose" : "green"} />
      </div>
      <section className="panel overflow-hidden"><div className="border-b border-white/10 p-5"><h3 className="font-semibold">Per-EV charging result</h3></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">EV</th><th className="px-5 py-3">Delivered</th><th className="px-5 py-3">Unmet</th><th className="px-5 py-3">Charging profile (kW by slot)</th></tr></thead><tbody>{Object.entries(result.ev_charge_kw).map(([id, slots]) => <tr key={id} className="border-t border-white/[0.07] align-top"><td className="px-5 py-4 font-medium text-white">{id}</td><td className="px-5 py-4 text-emerald-300">{result.ev_energy_delivered_kwh[id].toFixed(2)} kWh</td><td className="px-5 py-4 text-amber-300">{result.ev_energy_unmet_kwh[id].toFixed(2)} kWh</td><td className="max-w-xl px-5 py-4 text-xs leading-5 text-slate-400">{slots.map((v) => v.toFixed(1)).join(" · ")}</td></tr>)}</tbody></table></div></section>
      <Notice>Electrical limitation: the scheduler respects the configured site import limit for EV charging. It does not model transformer thermal limits, phase imbalance, voltage drop, relay curves, or operate physical chargers.</Notice>
    </>}
  </div>;
}
