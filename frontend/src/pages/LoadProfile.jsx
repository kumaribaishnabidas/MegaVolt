import { useEffect, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import Notice from "../components/Notice";

export default function LoadProfile() {
  const [values, setValues] = useState([]);
  const [input, setInput] = useState("");
  const [summary, setSummary] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [profile, stats] = await Promise.all([api.get("/api/load-profile"), api.get("/api/analytics/load-profile")]);
      const next = profile.map((point) => point.building_load_kw);
      setValues(next); setInput(next.join(", ")); setSummary(stats); setError("");
    } catch (err) { setError(err.message); }
  }
  useEffect(() => { load(); }, []);

  async function save(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    const parsed = input.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (!parsed.length || parsed.some((v) => !Number.isFinite(v) || v < 0)) {
      setError("Enter one or more finite, non-negative load values separated by commas or spaces."); setBusy(false); return;
    }
    try {
      const response = await api.post("/api/load-profile", { building_load_kw: parsed });
      setValues(parsed); setSummary(response.summary); setMessage(`Saved ${response.saved_slots} load slots to PostgreSQL.`);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  const labels = values.map((_, i) => `Slot ${i}`);
  return <div className="space-y-6">
    <div><p className="eyebrow">SITE DEMAND</p><h2 className="section-title">Building load profile</h2><p className="muted">Manage non-EV demand values used as the baseline for charging coordination.</p></div>
    {error && <Notice type="error">{error}</Notice>}
    {message && <Notice type="success">{message}</Notice>}
    <section className="panel p-5 md:p-6">
      <form onSubmit={save} className="space-y-4">
        <label className="field-label">Building load values (kW)<textarea className="field-input min-h-28 resize-y" value={input} onChange={(e) => setInput(e.target.value)} placeholder="38, 35, 33, 32, 32, 35…" /></label>
        <p className="text-xs text-slate-500">Enter one value per time slot. Separate values with commas or spaces. The current prototype uses slot indices rather than calendar timestamps.</p>
        <button className="primary-button" disabled={busy}>{busy ? "Saving…" : "Save load profile"}</button>
      </form>
    </section>
    {summary && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Time slots" value={summary.slot_count} unit="slots" />
      <MetricCard label="Peak demand" value={summary.peak_kw.toFixed(1)} unit="kW" tone="cyan" />
      <MetricCard label="Average demand" value={summary.average_kw.toFixed(1)} unit="kW" />
      <MetricCard label="95th percentile" value={summary.p95_kw.toFixed(1)} unit="kW" tone="amber" />
    </div>}
    <section className="panel p-5 md:p-6"><h3 className="mb-5 font-semibold">Saved load curve</h3>{values.length ? <LoadChart labels={labels} series={[{ label: "Building load", data: values, color: "#38bdf8" }]} title="" /> : <div className="empty-state">No load profile saved yet.</div>}</section>
  </div>;
}
