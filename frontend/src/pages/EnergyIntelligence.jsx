import { useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";

const initial = {
  building: "28, 34, 31, 26",
  ev: "8, 12, 10, 6",
  solar: "0, 8, 14, 4",
  tariff: "6.5, 6.5, 9, 7",
  carbon: "0.72, 0.70, 0.66, 0.71",
  requested: "20, 15, 12",
  delivered: "18, 15, 6",
  baseline: "36, 46, 41, 32",
  candidate: "30, 38, 35, 29",
  siteLimit: "50",
  slotMinutes: "60",
  batteryCapacity: "20",
  initialSoc: "8",
  batteryCharge: "5",
  batteryDischarge: "5",
};

function parseSeries(value, label) {
  const values = value.split(",").map((part) => Number(part.trim()));
  if (!values.length || values.some((number) => !Number.isFinite(number) || number < 0)) {
    throw new Error(label + " must be a comma-separated list of finite, non-negative numbers.");
  }
  return values;
}

function Field({ label, value, onChange, hint }) {
  return <label className="field-label block">{label}
    <input className="field-input mt-2 w-full" value={value} onChange={(event) => onChange(event.target.value)} />
    {hint && <span className="mt-1 block text-xs font-normal text-slate-500">{hint}</span>}
  </label>;
}

export default function EnergyIntelligence() {
  const [values, setValues] = useState(initial);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function update(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function runAnalysis() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const building = parseSeries(values.building, "Building load");
      const ev = parseSeries(values.ev, "EV charging");
      const solar = parseSeries(values.solar, "Solar generation");
      const tariff = parseSeries(values.tariff, "Tariff");
      const carbon = parseSeries(values.carbon, "Carbon intensity");
      const requested = parseSeries(values.requested, "Requested energy");
      const delivered = parseSeries(values.delivered, "Delivered energy");
      const baseline = parseSeries(values.baseline, "Baseline load");
      const candidate = parseSeries(values.candidate, "Candidate load");
      const slotMinutes = Number(values.slotMinutes);
      const siteLimit = Number(values.siteLimit);
      if (![building.length, ev.length, solar.length, tariff.length, carbon.length].every((length) => length === building.length)) {
        throw new Error("Building, EV, solar, tariff and carbon series must have matching slot counts.");
      }
      if (requested.length !== delivered.length) throw new Error("Requested and delivered energy lists must have matching EV counts.");
      if (baseline.length !== candidate.length) throw new Error("Research baseline and candidate lists must have matching slot counts.");
      const requestedMap = Object.fromEntries(requested.map((value, index) => ["EV-" + String(index + 1).padStart(2, "0"), value]));
      const deliveredMap = Object.fromEntries(delivered.map((value, index) => ["EV-" + String(index + 1).padStart(2, "0"), value]));
      const shared = { building_load_kw: building, ev_charge_kw: ev, solar_generation_kw: solar, slot_minutes: slotMinutes };
      const [balance, economics, fairness, twin, research] = await Promise.all([
        api.post("/api/energy/site-balance", {
          ...shared,
          battery_capacity_kwh: Number(values.batteryCapacity),
          initial_battery_soc_kwh: Number(values.initialSoc),
          battery_charge_limit_kw: Number(values.batteryCharge),
          battery_discharge_limit_kw: Number(values.batteryDischarge),
        }),
        api.post("/api/energy/economics", {
          charging_power_kw: ev,
          slot_minutes: slotMinutes,
          tariff_per_kwh: tariff,
          carbon_intensity_kg_per_kwh: carbon,
        }),
        api.post("/api/energy/fairness", {
          requested_energy_kwh: requestedMap,
          delivered_energy_kwh: deliveredMap,
        }),
        api.post("/api/energy/digital-twin", {
          site_limit_kw: siteLimit,
          building_load_kw: building,
          ev_charge_kw: ev,
          solar_generation_kw: solar,
        }),
        api.post("/api/energy/research/compare", {
          baseline_load_kw: baseline,
          candidate_load_kw: candidate,
          runtime_seconds: 0.25,
        }),
      ]);
      setResult({ balance, economics, fairness, twin, research });
    } catch (err) {
      setError(err.message || "Energy analysis could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    ["building", "Building load (kW)"], ["ev", "EV charging power (kW)"], ["solar", "Solar generation (kW)"],
    ["tariff", "Tariff per kWh"], ["carbon", "Carbon intensity (kg CO2e/kWh)"],
    ["requested", "Requested energy per EV (kWh)"], ["delivered", "Delivered energy per EV (kWh)"],
    ["baseline", "Research baseline load (kW)"], ["candidate", "Research candidate load (kW)"],
  ];

  return <div className="space-y-6">
    <header>
      <p className="eyebrow">ENERGY INTELLIGENCE LAB</p>
      <h2 className="section-title">Energy intelligence & site digital twin</h2>
      <p className="muted mt-1">Explore forecasting-ready site scenarios, solar and battery dispatch, estimated energy economics, EV fairness and reproducible research metrics.</p>
    </header>

    {error && <Notice type="error">{error}</Notice>}

    <section className="panel space-y-5 p-5 md:p-6">
      <div><h3 className="font-semibold text-white">Scenario inputs</h3><p className="muted mt-1">Enter aligned comma-separated time slots. The starter values are illustrative, not measured site data.</p></div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {fields.map(([key, label]) => <Field key={key} label={label} value={values[key]} onChange={(value) => update(key, value)} />)}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Field label="Configured site limit (kW)" value={values.siteLimit} onChange={(value) => update("siteLimit", value)} />
        <label className="field-label">Slot duration
          <select className="field-input mt-2 w-full" value={values.slotMinutes} onChange={(event) => update("slotMinutes", event.target.value)}>
            <option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="60">60 minutes</option>
          </select>
        </label>
        <Field label="Battery capacity (kWh)" value={values.batteryCapacity} onChange={(value) => update("batteryCapacity", value)} />
        <Field label="Initial battery state of charge (kWh)" value={values.initialSoc} onChange={(value) => update("initialSoc", value)} />
        <Field label="Battery charge limit (kW)" value={values.batteryCharge} onChange={(value) => update("batteryCharge", value)} />
        <Field label="Battery discharge limit (kW)" value={values.batteryDischarge} onChange={(value) => update("batteryDischarge", value)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-slate-500">All calculations are read-only software estimates. No charger, battery or site equipment is controlled.</p>
        <button type="button" className="primary-button" disabled={busy} onClick={runAnalysis}>{busy ? "Analysing scenario…" : "Run energy intelligence analysis"}</button>
      </div>
    </section>

    {result && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Estimated grid energy" value={result.balance.total_grid_energy_kwh.toFixed(2)} unit="kWh" />
        <MetricCard label="Estimated charging cost" value={result.economics.estimated_cost.toFixed(2)} detail="Configured tariff assumptions" />
        <MetricCard label="Estimated emissions" value={result.economics.estimated_emissions_kg_co2e.toFixed(2)} unit="kg CO2e" />
        <MetricCard label="EV fairness index" value={result.fairness.jain_fairness_index.toFixed(3)} detail="Jain index; 1.0 indicates equal fulfilment" />
      </div>

      <section className="panel space-y-4 p-5 md:p-6">
        <h3 className="font-semibold text-white">Solar and battery energy balance</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <MetricCard label="Peak grid import" value={result.balance.peak_grid_import_kw.toFixed(2)} unit="kW" />
          <MetricCard label="Final battery state" value={result.balance.final_battery_soc_kwh.toFixed(2)} unit="kWh" />
          <MetricCard label="Site limit exceedances" value={result.twin.estimated_over_limit_slots} unit="slots" />
        </div>
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-white/10 text-slate-400"><th className="p-2">Slot</th><th className="p-2">Solar</th><th className="p-2">Battery charge</th><th className="p-2">Battery discharge</th><th className="p-2">Grid import</th><th className="p-2">Battery SOC</th></tr></thead><tbody>{result.balance.slots.map((row) => <tr key={row.slot} className="border-b border-white/5"><td className="p-2">{row.slot + 1}</td><td className="p-2">{row.solar_generation_kw.toFixed(2)} kW</td><td className="p-2">{row.battery_charge_kw.toFixed(2)} kW</td><td className="p-2">{row.battery_discharge_kw.toFixed(2)} kW</td><td className="p-2">{row.grid_import_kw.toFixed(2)} kW</td><td className="p-2">{row.battery_soc_kwh.toFixed(2)} kWh</td></tr>)}</tbody></table></div>
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <section className="panel space-y-3 p-5"><h3 className="font-semibold text-white">Charging fairness</h3><p className="muted text-sm">Mean fulfilment: {result.fairness.mean_fulfillment_percent.toFixed(1)}%</p><p className="muted text-sm">Fulfilment gap: {(result.fairness.fulfillment_gap * 100).toFixed(1)} percentage points</p>{Object.entries(result.fairness.fulfillment_by_ev).map(([id, ratio]) => <div key={id} className="flex justify-between text-sm"><span className="text-slate-400">{id}</span><strong>{(ratio * 100).toFixed(1)}%</strong></div>)}</section>
        <section className="panel space-y-3 p-5"><h3 className="font-semibold text-white">Research comparison</h3><p className="muted text-sm">Peak reduction: {result.research.peak_reduction_kw.toFixed(2)} kW ({result.research.peak_reduction_percent.toFixed(1)}%)</p><p className="muted text-sm">Candidate mean load: {result.research.candidate_mean_kw.toFixed(2)} kW</p><p className="muted text-sm">Recorded runtime: {result.research.runtime_seconds.toFixed(3)} seconds (illustrative UI value)</p><p className="text-xs text-slate-500">{result.research.comparison_note}</p></section>
      </div>
      <Notice>These outputs use configurable assumptions and synthetic scenario values. They are not utility bills, verified carbon accounting, a live digital twin, or a validated electrical operating plan.</Notice>
    </>}
  </div>;
}
