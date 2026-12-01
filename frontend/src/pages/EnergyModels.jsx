import { useState } from "react";
import { api } from "../services/api";

const card = "panel space-y-4 p-5 md:p-6";
const field = "field-input w-full";
const demoProfiles = "10, 12, 11, 14, 13, 10";
const demoEV = "3, 5, 8, 6, 2, 0";
const demoPV = "0, 1, 4, 7, 3, 0";
const demoStorage = "0, 0, -2, 1, 0, 0";

function parseProfile(value) {
  const parts = value.split(",").map((item) => item.trim());
  if (!parts.length || parts.some((item) => item === "")) throw new Error("Every profile slot must contain a number.");
  const result = parts.map(Number);
  if (result.some((item) => !Number.isFinite(item))) throw new Error("Enter comma-separated finite numbers.");
  return result;
}

function Result({ value }) {
  return value ? <pre className="max-h-[440px] overflow-auto rounded-xl border border-white/10 bg-slate-950/50 p-4 text-xs text-slate-300">{JSON.stringify(value, null, 2)}</pre> : null;
}

export default function EnergyModels() {
  const [tab, setTab] = useState("energy");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);
  const [limit, setLimit] = useState("100");
  const [slot, setSlot] = useState("60");
  const [building, setBuilding] = useState(demoProfiles);
  const [ev, setEv] = useState(demoEV);
  const [pv, setPv] = useState(demoPV);
  const [storage, setStorage] = useState(demoStorage);
  const [observations, setObservations] = useState(JSON.stringify([
    { device_id: "sample-meter-01", device_type: "sample_meter", observed_at: new Date().toISOString(), provenance: "synthetic_demo" },
    { device_id: "software-ev-group-01", device_type: "software_ev_group", observed_at: new Date().toISOString(), provenance: "synthetic_demo" }
  ], null, 2));
  const [staleSeconds, setStaleSeconds] = useState("120");
  const [nodes, setNodes] = useState(JSON.stringify([
    { node_id: "context", node_type: "context", parent_id: null, label: "Demo context" },
    { node_id: "site-a", node_type: "site", parent_id: "context", label: "Example site" },
    { node_id: "meter-group", node_type: "meter_group", parent_id: "site-a", label: "Sample meters" },
    { node_id: "load-group", node_type: "load_group", parent_id: "site-a", label: "Building and EV loads" },
    { node_id: "evs", node_type: "software_ev_group", parent_id: "load-group", label: "Software EV group" }
  ], null, 2));

  async function run(request) {
    setBusy(true); setError(""); setResult(null);
    try { setResult(await request()); }
    catch (err) { setError(err.message || "Request failed"); }
    finally { setBusy(false); }
  }
  function calculateEnergy() {
    let profiles;
    try { profiles = [parseProfile(building), parseProfile(ev), parseProfile(pv), parseProfile(storage)]; }
    catch (err) { setError(err.message); return; }
    if (profiles.some((profile) => profile.length !== profiles[0].length)) { setError("All four profiles must contain the same number of slots."); return; }
    if (!Number.isFinite(Number(limit)) || Number(limit) <= 0) { setError("Site limit must be a finite positive number."); return; }
    run(() => api.post("/api/energy/scenario", {
      site_limit_kw: Number(limit), slot_minutes: Number(slot),
      building_load_kw: profiles[0], ev_load_kw: profiles[1],
      pv_generation_kw: profiles[2], storage_net_kw: profiles[3],
      data_provenance: "synthetic_demo"
    }));
  }
  function calculateMonitoring() {
    let parsed;
    try { parsed = JSON.parse(observations); if (!Array.isArray(parsed)) throw new Error("Observations must be a JSON array."); }
    catch (err) { setError(err.message); return; }
    if (!Number.isFinite(Number(staleSeconds)) || Number(staleSeconds) < 1) { setError("Stale threshold must be at least one second."); return; }\n    run(() => api.post("/api/model/monitoring/summary", { stale_after_seconds: Number(staleSeconds), observations: parsed }));
  }
  function validateTopology() {
    let parsed;
    try { parsed = JSON.parse(nodes); if (!Array.isArray(parsed)) throw new Error("Nodes must be a JSON array."); }
    catch (err) { setError(err.message); return; }
    run(() => api.post("/api/model/topology/validate", { nodes: parsed }));
  }

  return <div className="space-y-6">
    <header><p className="eyebrow">SOFTWARE MODEL WORKSPACE</p><h2 className="section-title">Energy &amp; topology models</h2><p className="muted mt-1">Explore three request-driven software models. These tools do not connect to or control equipment and are not electrical engineering simulations.</p></header>
    <div className="flex flex-wrap gap-2">{[
      ["energy", "Energy profile balance"], ["monitoring", "Sample monitoring"], ["topology", "Topology validation"]
    ].map(([id, label]) => <button key={id} type="button" className={tab === id ? "primary-button" : "secondary-button"} onClick={() => { setTab(id); setResult(null); setError(""); }}>{label}</button>)}</div>
    {error && <div role="alert" className="rounded-xl border border-rose-300/20 px-4 py-3 text-sm text-rose-200">{error}</div>}
    {tab === "energy" && <section className={card}>
      <h3 className="text-lg font-semibold">Profile balance scenario</h3><p className="muted text-sm">All profiles use kW and must contain the same number of slots. Signed storage: positive offsets demand; negative adds modeled demand.</p>
      <div className="grid gap-4 md:grid-cols-2"><label className="text-sm text-slate-300">Site limit (kW)<input className={field} value={limit} onChange={e=>setLimit(e.target.value)} type="number" min="0.01"/></label><label className="text-sm text-slate-300">Slot duration<select className={field} value={slot} onChange={e=>setSlot(e.target.value)}><option value="15">15 minutes</option><option value="20">20 minutes</option><option value="30">30 minutes</option><option value="60">60 minutes</option></select></label></div>
      {[["Building load (kW)",building,setBuilding],["EV load (kW)",ev,setEv],["PV generation (kW)",pv,setPv],["Signed storage (kW)",storage,setStorage]].map(([label,value,set])=><label key={label} className="block text-sm text-slate-300">{label}<textarea className={field+" mt-1"} rows={2} value={value} onChange={e=>set(e.target.value)}/></label>)}
      <button className="primary-button" disabled={busy} onClick={calculateEnergy}>{busy ? "Calculating…" : "Calculate profile balance"}</button>
    </section>}
    {tab === "monitoring" && <section className={card}><h3 className="text-lg font-semibold">Timestamp freshness summary</h3><p className="muted text-sm">Summarizes supplied sample observations only; “recent” is not a device-health or safety finding.</p><label className="text-sm text-slate-300">Stale threshold (seconds)<input className={field} type="number" min="1" max="86400" value={staleSeconds} onChange={e=>setStaleSeconds(e.target.value)}/></label><label className="text-sm text-slate-300">Observations (JSON)<textarea className={field+" mt-1 font-mono"} rows={9} value={observations} onChange={e=>setObservations(e.target.value)}/></label><button className="primary-button" disabled={busy} onClick={calculateMonitoring}>{busy ? "Summarizing…" : "Summarize observations"}</button></section>}
    {tab === "topology" && <section className={card}><h3 className="text-lg font-semibold">Conceptual hierarchy validation</h3><p className="muted text-sm">Checks unique IDs, parent references and cycles; does not model electrical connectivity or power flow.</p><label className="text-sm text-slate-300">Nodes (JSON)<textarea className={field+" mt-1 font-mono"} rows={12} value={nodes} onChange={e=>setNodes(e.target.value)}/></label><button className="primary-button" disabled={busy} onClick={validateTopology}>{busy ? "Validating…" : "Validate topology"}</button></section>}
    {result && <section className={card}><h3 className="text-lg font-semibold">Result</h3>{result.metrics && <div className="grid gap-3 md:grid-cols-2">{Object.entries(result.metrics).filter(([key,value]) => typeof value === "number").map(([key,value]) => <div key={key} className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-400">{key.replaceAll("_", " ")}</p><p className="mt-1 text-lg font-semibold text-slate-100">{Number(value).toLocaleString()}</p></div>)}</div>{result.devices && <div className="space-y-2">{result.devices.map((device) => <div key={device.device_id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-white/10 px-3 py-2 text-sm"><span>{device.device_id} <span className="text-xs text-slate-500">{device.device_type}</span></span><span className={device.status === "stale" ? "text-amber-300" : "text-cyan-200"}>{device.status} · {device.age_seconds}s</span></div>)}</div>}<Result value={result}/></section>}
    <p className="text-xs text-slate-500">Software-only, advisory outputs. No physical devices, commissioning, power-flow, protection, or actuation are represented.</p>
  </div>;
}
