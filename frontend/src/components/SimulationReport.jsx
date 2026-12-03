import { formatPower, formatSlotTime } from "../utils/chargingTimeline";

const metricDefinitions = [
  ["Unmanaged gross peak", "uncontrolled_peak_kw", "kW"],
  ["Coordinated gross peak", "coordinated_peak_kw", "kW"],
  ["Gross peak reduction", "peak_reduction_kw", "kW"],
  ["Gross peak reduction percent", "peak_reduction_percent", "%"],
  ["Energy requested", "total_energy_requested_kwh", "kWh"],
  ["Energy delivered", "total_energy_delivered_kwh", "kWh"],
  ["Energy unmet", "total_energy_unmet_kwh", "kWh"],
  ["Energy completion", "completion_rate_percent", "%"],
  ["Unmanaged overload duration", "uncontrolled_overload_duration_hours", "h"],
  ["Coordinated overload duration", "coordinated_overload_duration_hours", "h"],
  ["Unmanaged grid-import peak", "uncontrolled_grid_import_peak_kw", "kW"],
  ["Coordinated grid-import peak", "coordinated_grid_import_peak_kw", "kW"],
  ["Estimated EV charging cost", "estimated_ev_charging_cost", "configured currency"],
];

function printSimulationReport() {
  const cleanup = () => document.body.classList.remove("print-simulation-report");
  document.body.classList.add("print-simulation-report");
  window.addEventListener("afterprint", cleanup, { once: true });
  window.print();
}

export default function SimulationReport({ result, scenarioLabel }) {
  if (!result?.metrics) return null;
  const slotMinutes = result.slot_minutes ?? 60;
  const evRows = Object.entries(result.ev_charge_kw || {});
  const metrics = result.metrics;

  return (
    <>
      <button type="button" className="secondary-button" onClick={printSimulationReport}>
        Print / Save PDF report
      </button>
      <article className="simulation-report" aria-label="Printable MegaVolt simulation report">
        <header className="mb-6 border-b-2 border-slate-800 pb-4">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-600">TX-ELE-03 · Software prototype</p>
          <h1 className="mt-2 text-3xl font-bold text-slate-950">MegaVolt Simulation Report</h1>
          <p className="mt-2 text-sm text-slate-700">{scenarioLabel} · Generated {new Date().toLocaleString()}</p>
          <p className="mt-1 text-sm text-slate-700">Solver: {result.solver} · Status: {result.status} · Site scheduling ceiling: {result.site_limit_kw} kW · Slot resolution: {slotMinutes} minutes · Provenance: {result.data_provenance || "unspecified"}</p>
        </header>

        <section className="mb-6">
          <h2 className="mb-2 text-lg font-bold text-slate-950">Performance summary</h2>
          <table className="w-full border-collapse text-sm">
            <thead><tr><th className="border border-slate-400 p-2 text-left">Metric</th><th className="border border-slate-400 p-2 text-right">Value</th></tr></thead>
            <tbody>{metricDefinitions.map(([label, key, unit]) => (
              <tr key={key}>
                <td className="border border-slate-300 p-2">{label}</td>
                <td className="border border-slate-300 p-2 text-right tabular-nums">{metrics[key] == null ? "Not supplied" : `${Number(metrics[key]).toFixed(2)} ${unit}`}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>

        {result.fairness && (
          <section className="mb-6">
            <h2 className="mb-2 text-lg font-bold text-slate-950">EV fulfilment fairness</h2>
            <p className="mb-2 text-sm text-slate-700">
              Jain fairness index: <strong>{Number(result.fairness.jain_fairness_index ?? 1).toFixed(3)}</strong>
              {" · "}Fulfilment gap: <strong>{(Number(result.fairness.fulfillment_gap ?? 0) * 100).toFixed(1)} percentage points</strong>
              {" · "}Mean fulfilment: <strong>{Number(result.fairness.mean_fulfillment_percent ?? 100).toFixed(1)}%</strong>
            </p>
            <p className="text-xs text-slate-600">{result.fairness.interpretation}</p>
          </section>
        )}

        <section className="mb-6">
          <h2 className="mb-2 text-lg font-bold text-slate-950">Per-EV charging allocation</h2>
          {evRows.length ? (
            <table className="w-full border-collapse text-xs">
              <thead><tr><th className="border border-slate-400 p-2 text-left">EV</th><th className="border border-slate-400 p-2 text-right">Delivered (kWh)</th><th className="border border-slate-400 p-2 text-right">Unmet (kWh)</th><th className="border border-slate-400 p-2 text-left">Scheduled charging slots (time: kW)</th></tr></thead>
              <tbody>{evRows.map(([id, slots]) => (
                <tr key={id}>
                  <td className="border border-slate-300 p-2">{id}</td>
                  <td className="border border-slate-300 p-2 text-right">{Number(result.ev_energy_delivered_kwh?.[id] ?? 0).toFixed(2)}</td>
                  <td className="border border-slate-300 p-2 text-right">{Number(result.ev_energy_unmet_kwh?.[id] ?? 0).toFixed(2)}</td>
                  <td className="border border-slate-300 p-2">{slots.map((power, slot) => power > 0 ? `${formatSlotTime(slot, slotMinutes)} ${formatPower(power)} kW` : null).filter(Boolean).join(" · ") || "No charging allocated"}</td>
                </tr>
              ))}</tbody>
            </table>
          ) : <p className="text-sm">No EV charging requests were included in this run.</p>}
        </section>

        <section className="mb-6">
          <h2 className="mb-2 text-lg font-bold text-slate-950">Coordination diagnostics</h2>
          <p className="mb-2 text-xs text-slate-700">Potential contention slots: {result.coordination_analysis?.bottleneck_slot_count ?? 0}</p>
          <table className="w-full border-collapse text-xs"><thead><tr><th className="border border-slate-400 p-2 text-left">EV</th><th className="border border-slate-400 p-2 text-left">Diagnostic</th><th className="border border-slate-400 p-2 text-right">Charger/window max (kWh)</th><th className="border border-slate-400 p-2 text-right">Individual headroom max (kWh)</th></tr></thead>
          <tbody>{Object.entries(result.coordination_analysis?.ev_diagnostics || {}).map(([id, item]) => <tr key={id}><td className="border border-slate-300 p-2">{id}</td><td className="border border-slate-300 p-2">{item.explanation}</td><td className="border border-slate-300 p-2 text-right">{Number(item.charger_window_max_energy_kwh).toFixed(2)}</td><td className="border border-slate-300 p-2 text-right">{Number(item.individual_site_headroom_max_energy_kwh).toFixed(2)}</td></tr>)}</tbody></table>
          <p className="mt-2 text-xs text-slate-600">{result.coordination_analysis?.interpretation_note}</p>
        </section>

        <section className="mb-6">
          <h2 className="mb-2 text-lg font-bold text-slate-950">Slot-level site demand</h2>
          <table className="w-full border-collapse text-xs">
            <thead><tr><th className="border border-slate-400 p-2">Slot</th><th className="border border-slate-400 p-2">Time</th><th className="border border-slate-400 p-2">Building (kW)</th><th className="border border-slate-400 p-2">Solar (kW)</th><th className="border border-slate-400 p-2">Unmanaged grid import (kW)</th><th className="border border-slate-400 p-2">Coordinated grid import (kW)</th><th className="border border-slate-400 p-2">Grid ceiling (kW)</th></tr></thead>
            <tbody>{(result.building_load_kw || []).map((building, slot) => (
              <tr key={slot}>
                <td className="border border-slate-300 p-1.5 text-center">{slot}</td>
                <td className="border border-slate-300 p-1.5 text-center">{formatSlotTime(slot, slotMinutes)}–{formatSlotTime(slot + 1, slotMinutes)}</td>
                <td className="border border-slate-300 p-1.5 text-right">{Number(building).toFixed(2)}</td>
                <td className="border border-slate-300 p-1.5 text-right">{Number(result.solar_generation_kw?.[slot] ?? 0).toFixed(2)}</td>
                <td className="border border-slate-300 p-1.5 text-right">{Number(result.uncontrolled_grid_import_kw?.[slot] ?? result.uncontrolled_total_load_kw?.[slot] ?? 0).toFixed(2)}</td>
                <td className="border border-slate-300 p-1.5 text-right">{Number(result.coordinated_grid_import_kw?.[slot] ?? result.coordinated_total_load_kw?.[slot] ?? 0).toFixed(2)}</td>
                <td className="border border-slate-300 p-1.5 text-right">{Number(result.site_limit_kw).toFixed(2)}</td>
              </tr>
            ))}</tbody>
          </table>
        </section>

        <footer className="border-t border-slate-400 pt-3 text-xs leading-5 text-slate-700">
          <p><strong>Data provenance:</strong> {result.data_note || "Simulation output; provenance must be verified from the selected scenario inputs."}</p>
          <p><strong>Interpretation and limitations:</strong> This report documents a software scheduling simulation, not measured charger telemetry or proof of physical energy delivery. The configured site import limit is a software grid-import ceiling after the supplied solar-generation assumption; it is not a transformer rating or sanctioned load. The optimizer minimizes priority-weighted unmet energy first, then minimizes the gap between positive-request EV fulfilment ratios, then modeled peak grid import, then tariff-weighted grid-import cost when tariff assumptions are supplied, with a load-sensitive tie-break. Solar and tariff values are user-supplied assumptions, not live utility data. No transformer thermal, voltage, phase-imbalance, feeder power-flow or protection-relay model is included. No physical charger control or electrical safety certification is provided.</p>
        </footer>
      </article>
    </>
  );
}
