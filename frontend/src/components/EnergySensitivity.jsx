import { useState } from "react";
import { api } from "../services/api";
import Notice from "../components/Notice";
import { energySensitivityCsv, energySensitivityJson } from "../utils/energySensitivityExport";

const initial = {
  building: "28, 34, 31, 26",
  ev: "8, 12, 10, 6",
  solar: "0, 8, 14, 4",
  tariff: "6.5, 6.5, 9, 7",
  carbon: "0.72, 0.70, 0.66, 0.71",
  solarFactors: "0, 0.5, 1, 1.5",
  tariffFactors: "0.8, 1, 1.2",
  carbonFactors: "0.8, 1, 1.2",
  slotMinutes: "60",
};

function numbers(value, label) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(label + " is required.");
  }
  const parts = value.split(",");
  if (parts.some((part) => !part.trim())) throw new Error(label + " contains an empty value.");
  const parsed = parts.map((part) => Number(part.trim()));
  if (!parsed.length || parsed.some((item) => !Number.isFinite(item) || item < 0)) {
    throw new Error(label + " must contain finite, non-negative comma-separated numbers.");
  }
  return parsed;
}

function factors(value, label) {
  const parsed = numbers(value, label);
  if (parsed.length > 4) throw new Error(label + " can contain at most four values.");
  if (new Set(parsed).size !== parsed.length) throw new Error(label + " must contain unique values.");
  return parsed;
}

function download(content, mime, filename) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function Field({ label, value, onChange, hint }) {
  return <label className="field-label block">{label}
    <input className="field-input mt-2 w-full" value={value} onChange={(event) => onChange(event.target.value)} />
    {hint && <span className="mt-1 block text-xs font-normal text-slate-500">{hint}</span>}
  </label>;
}

export default function EnergySensitivity() {
  const [values, setValues] = useState(initial);
  const [result, setResult] = useState(null);
  const [lastPayload, setLastPayload] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [experimentName, setExperimentName] = useState("Energy sensitivity study");
  const [provenance, setProvenance] = useState("Illustrative caller-supplied assumptions");
  const [savedExperiments, setSavedExperiments] = useState([]);
  const [saveBusy, setSaveBusy] = useState(false);
  const [selectedSaved, setSelectedSaved] = useState([]);
  const [savedMessage, setSavedMessage] = useState("");

  function update(key, value) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  async function refreshSaved() {
    try { const response = await api.get("/api/energy/sensitivity-experiments"); setSavedExperiments(response.items || []); }
    catch (err) { setError(err.message || "Saved experiments could not be loaded."); }
  }

  async function saveExperiment() {
    if (!lastPayload || !result) return;
    setSaveBusy(true); setSavedMessage(""); setError("");
    try {
      await api.post("/api/energy/sensitivity-experiments", { name: experimentName, provenance, input: lastPayload });
      setSavedMessage("Experiment saved to research history."); await refreshSaved();
    } catch (err) { setError(err.message || "Experiment could not be saved."); }
    finally { setSaveBusy(false); }
  }

  async function run() {
    setBusy(true);
    setError("");
    setResult(null);
    try {
      const building = numbers(values.building, "Building load");
      const ev = numbers(values.ev, "EV charging power");
      const solar = numbers(values.solar, "Solar generation");
      const tariff = numbers(values.tariff, "Tariff");
      const carbon = numbers(values.carbon, "Carbon intensity");
      if (![ev, solar, tariff, carbon].every((series) => series.length === building.length)) {
        throw new Error("Building, EV, solar, tariff and carbon series must have the same slot count.");
      }
      const payload = {
        building_load_kw: building,
        ev_charge_kw: ev,
        solar_generation_kw: solar,
        slot_minutes: Number(values.slotMinutes),
        tariff_per_kwh: tariff,
        carbon_intensity_kg_per_kwh: carbon,
        solar_factors: factors(values.solarFactors, "Solar factors"),
        tariff_factors: factors(values.tariffFactors, "Tariff factors"),
        carbon_factors: factors(values.carbonFactors, "Carbon factors"),
      };
      const count = payload.solar_factors.length * payload.tariff_factors.length * payload.carbon_factors.length;
      if (count > 64) throw new Error("The sensitivity matrix is limited to 64 combinations.");
      const response = await api.post("/api/energy/scenario-sensitivity", payload);
      setLastPayload(payload);
      setResult(response);
    } catch (err) {
      setError(err.message || "Energy sensitivity analysis could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return <section className="panel space-y-4 p-5 md:p-6">
    <div>
      <p className="eyebrow">RESEARCH WORKSPACE</p>
      <h3 className="font-semibold text-white">Solar, tariff and carbon sensitivity</h3>
      <p className="muted mt-1">Compare independent energy-balance assumptions without changing the optimizer schedule or saved simulation history.</p>
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {savedMessage && <Notice>{savedMessage}</Notice>}
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Field label="Building load (kW)" value={values.building} onChange={(v) => update("building", v)} />
      <Field label="EV charging power (kW)" value={values.ev} onChange={(v) => update("ev", v)} />
      <Field label="Solar generation (kW)" value={values.solar} onChange={(v) => update("solar", v)} />
      <Field label="Tariff per kWh" value={values.tariff} onChange={(v) => update("tariff", v)} />
      <Field label="Carbon intensity (kg CO2e/kWh)" value={values.carbon} onChange={(v) => update("carbon", v)} />
      <label className="field-label">Slot duration
        <select className="field-input mt-2 w-full" value={values.slotMinutes} onChange={(event) => update("slotMinutes", event.target.value)}>
          <option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="60">60 minutes</option>
        </select>
      </label>
      <Field label="Solar multipliers" value={values.solarFactors} onChange={(v) => update("solarFactors", v)} hint="Up to 4 unique values; e.g. 0, 0.5, 1, 1.5" />
      <Field label="Tariff multipliers" value={values.tariffFactors} onChange={(v) => update("tariffFactors", v)} hint="Up to 4 unique values; e.g. 0.8, 1, 1.2" />
      <Field label="Carbon multipliers" value={values.carbonFactors} onChange={(v) => update("carbonFactors", v)} hint="Up to 4 unique values; e.g. 0.8, 1, 1.2" />
    </div>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-xs text-slate-500">The matrix runs at most 64 independent scenarios. Grid cost and emissions use estimated grid import.</p>
      <button type="button" className="primary-button" disabled={busy} onClick={run}>{busy ? "Evaluating scenarios…" : "Run sensitivity matrix"}</button>
    </div>
    {result && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-3 text-sm text-slate-300">
          <span>{result.combination_count} scenarios evaluated</span>
          <span>Optimizer schedule modified: {String(result.optimizer_schedule_modified)}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={() => download(energySensitivityCsv(lastPayload, result), "text/csv;charset=utf-8", "megavolt-energy-sensitivity.csv")}>Export CSV</button>
          <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={() => download(energySensitivityJson(lastPayload, result), "application/json;charset=utf-8", "megavolt-energy-sensitivity.json")}>Export JSON</button>\n          <button type="button" className="primary-button !px-3 !py-2 text-xs" disabled={saveBusy || !experimentName.trim()} onClick={saveExperiment}>{saveBusy ? "Saving…" : "Save experiment"}</button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-white/10 text-slate-400">
            <th className="p-2">Solar ×</th><th className="p-2">Tariff ×</th><th className="p-2">Carbon ×</th><th className="p-2">Grid energy</th><th className="p-2">Peak import</th><th className="p-2">Grid cost</th><th className="p-2">Grid emissions</th>
          </tr></thead>
          <tbody>{result.combinations.map((row, index) => <tr key={index} className="border-b border-white/5">
            <td className="p-2">{row.solar_factor.toFixed(2)}</td><td className="p-2">{row.tariff_factor.toFixed(2)}</td><td className="p-2">{row.carbon_factor.toFixed(2)}</td>
            <td className="p-2">{row.total_grid_energy_kwh.toFixed(2)} kWh</td><td className="p-2">{row.peak_grid_import_kw.toFixed(2)} kW</td>
            <td className="p-2">{row.estimated_grid_cost.toFixed(2)}</td><td className="p-2">{row.estimated_grid_emissions_kg_co2e.toFixed(2)} kg</td>
          </tr>)}</tbody>
        </table>
      </div>
      <Notice>{result.assumption_note}</Notice>
    </>}
    <div className="border-t border-white/10 pt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3"><h4 className="font-semibold text-white">Saved sensitivity experiments</h4><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={refreshSaved}>Refresh history</button></div>
      {savedExperiments.length === 0 ? <p className="muted text-sm">Refresh to view saved experiments.</p> : <div className="space-y-2">{savedExperiments.map((item) => <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={selectedSaved.includes(item.id)} onChange={(event) => setSelectedSaved((current) => event.target.checked ? [...current, item.id].slice(-50) : current.filter((id) => id !== item.id))} /><span>{item.name} <span className="text-xs text-slate-500"># {item.id}</span></span></label><button type="button" className="secondary-button !px-2 !py-1 text-xs" onClick={() => download(JSON.stringify(item, null, 2), "application/json;charset=utf-8", "megavolt-sensitivity-" + item.id + ".json")}>Export snapshot</button></div>)}</div>}
      {selectedSaved.length >= 2 && <div className="flex flex-wrap gap-2"><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={async () => { try { const comparison = await api.post("/api/energy/sensitivity-experiments/compare", {experiment_ids: selectedSaved}); download(JSON.stringify(comparison, null, 2), "application/json;charset=utf-8", "megavolt-sensitivity-comparison.json"); } catch (err) { setError(err.message || "Comparison failed."); } }}>Export selected comparison JSON</button><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={async () => { try { const comparison = await api.post("/api/energy/sensitivity-experiments/compare", {experiment_ids: selectedSaved}); const cell = (value) => { let s = String(value ?? ""); if (/^[\\s\\u0000-\\u001f]*[=+\\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }; const rows = [["experiment_id","name","provenance","solar_factor","tariff_factor","carbon_factor","total_grid_energy_kwh","peak_grid_import_kw","estimated_grid_cost","estimated_grid_emissions_kg_co2e"]]; for (const item of comparison.items) for (const row of item.result?.combinations || []) rows.push([item.id,item.name,item.provenance,row.solar_factor,row.tariff_factor,row.carbon_factor,row.total_grid_energy_kwh,row.peak_grid_import_kw,row.estimated_grid_cost,row.estimated_grid_emissions_kg_co2e]); download(rows.map((row) => row.map(cell).join(",")).join("\\r\\n"), "text/csv;charset=utf-8", "megavolt-sensitivity-comparison.csv"); } catch (err) { setError(err.message || "Comparison export failed."); } }}>Export selected comparison CSV</button></div>}
    </div>
  </section>;
}
