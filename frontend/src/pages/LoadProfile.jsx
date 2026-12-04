import { useEffect, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import Notice from "../components/Notice";

export default function LoadProfile() {
  const [values, setValues] = useState([]);
  const [input, setInput] = useState("");
  const [summary, setSummary] = useState(null);
  const [slotMinutes, setSlotMinutes] = useState(60);
  const [siteLimit, setSiteLimit] = useState(100);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const [profile, stats, config] = await Promise.all([
        api.get("/api/load-profile"),
        api.get("/api/analytics/load-profile"),
        api.get("/api/site-config"),
      ]);
      const next = profile.map((point) => point.building_load_kw);
      setValues(next);
      setInput(next.join(", "));
      setSummary(stats);
      setSlotMinutes(config.slot_minutes ?? 60);
      setSiteLimit(config.site_limit_kw ?? 100);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }
  useEffect(() => { load(); }, []);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    const parsed = input.split(/[\s,;]+/).filter(Boolean).map(Number);
    if (!parsed.length || parsed.some((v) => !Number.isFinite(v) || v < 0)) {
      setError("Enter one or more finite, non-negative load values separated by commas or spaces.");
      setBusy(false);
      return;
    }
    const capacity = Number(siteLimit);
    if (!Number.isFinite(capacity) || capacity <= 0) {
      setError("Enter a finite site import limit greater than zero.");
      setBusy(false);
      return;
    }
    try {
      const response = await api.post("/api/load-profile", { building_load_kw: parsed });
      await api.put("/api/site-config", {
        site_limit_kw: capacity,
        slot_minutes: Number(slotMinutes),
      });
      setValues(parsed);
      setSummary(response.summary);
      setMessage(`Saved ${response.saved_slots} load slots at ${slotMinutes}-minute resolution to PostgreSQL.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const labels = values.map((_, i) => {
    const minutes = i * slotMinutes;
    return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
  });
  return <div className="space-y-6">
    <div>
      <p className="eyebrow">SITE DEMAND</p>
      <h2 className="section-title">Building load profile</h2>
      <p className="muted">Manage non-EV demand values used as the baseline for charging coordination.</p>
    </div>
    {error && <Notice type="error">{error}</Notice>}
    {message && <Notice type="success">{message}</Notice>}
    <section className="panel p-5 md:p-6">
      <form onSubmit={save} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field-label">Time-slot duration
            <select className="field-input" value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))}>
              <option value={15}>15 minutes</option>
              <option value={20}>20 minutes</option>
              <option value={30}>30 minutes</option>
              <option value={60}>60 minutes (1 hour)</option>
            </select>
          </label>
          <label className="field-label">Site import limit (kW)
            <input className="field-input" type="number" min="0.1" step="0.1" value={siteLimit} onChange={(e) => setSiteLimit(e.target.value)} required />
          </label>
        </div>
        <label className="field-label">Building load values (kW)
          <textarea className="field-input min-h-28 resize-y" value={input} onChange={(e) => setInput(e.target.value)} placeholder="38, 35, 33, 32, 32, 35…" />
        </label>
        <p className="text-xs text-slate-500">Enter one value per selected time slot. Separate values with commas or spaces. Slot indices start at zero; EV arrival/departure slots must fit within this profile.</p>
        <p className="text-xs text-amber-300">Changing the slot duration changes the time represented by every registered EV arrival/departure slot. Review your EV requests whenever you change this setting.</p>
        <button className="primary-button" disabled={busy}>{busy ? "Saving…" : "Save profile and site settings"}</button>
      </form>
    </section>
    {summary && Number(summary.peak_kw) > Number(siteLimit) && <Notice type="error">Building demand peak ({Number(summary.peak_kw).toFixed(2)} kW) exceeds the configured site scheduling ceiling ({Number(siteLimit).toFixed(2)} kW). This overload exists before any EV charging is added.</Notice>}
    {summary && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard label="Time slots" value={summary.slot_count} unit="slots" />
      <MetricCard label="Peak demand" value={summary.peak_kw.toFixed(1)} unit="kW" tone="cyan" />
      <MetricCard label="Average demand" value={summary.average_kw.toFixed(1)} unit="kW" />
      <MetricCard label="95th percentile" value={summary.p95_kw.toFixed(1)} unit="kW" tone="amber" />
    </div>}
    <section className="panel p-5 md:p-6">
      <h3 className="mb-2 font-semibold">Saved load curve</h3>
      <p className="muted mb-5">Each slot represents {slotMinutes} minutes.</p>
      {values.length ? <LoadChart labels={labels} series={[{ label: "Building load", data: values, color: "var(--accent-secondary)" }]} title="" /> : <div className="empty-state">No load profile saved yet.</div>}
    </section>
  </div>;
}
