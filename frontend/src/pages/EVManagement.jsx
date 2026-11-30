import { useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import Notice from "../components/Notice";
import MetricCard from "../components/MetricCard";
import LoadingSkeleton from "../components/LoadingSkeleton";

const emptyForm = {
  name: "", battery_capacity_kwh: "60", max_power_kw: "7.2",
  arrival_slot: "17", departure_slot: "24", required_energy_kwh: "10", priority: "1",
};

export default function EVManagement() {
  const [evs, setEvs] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [search, setSearch] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("all");

  async function refresh() {
    setLoading(true);
    try { setEvs(await api.get("/api/evs")); setLoadError(""); }
    catch (err) { setLoadError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { refresh(); }, []);

  const filteredEvs = useMemo(() => evs
    .filter((ev) => ev.name.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((ev) => priorityFilter === "all" || (priorityFilter === "high" ? Number(ev.priority) >= 2 : Number(ev.priority) < 2))
    .sort((a, b) => Number(b.priority) - Number(a.priority) || a.name.localeCompare(b.name)),
  [evs, search, priorityFilter]);
  const totalRequested = evs.reduce((sum, ev) => sum + Number(ev.required_energy_kwh || 0), 0);
  const highPriorityCount = evs.filter((ev) => Number(ev.priority) >= 2).length;

  async function submit(event) {
    event.preventDefault();
    const arrival = Number(form.arrival_slot);
    const departure = Number(form.departure_slot);
    const battery = Number(form.battery_capacity_kwh);
    const requested = Number(form.required_energy_kwh);
    if (!Number.isFinite(arrival) || !Number.isFinite(departure) || arrival < 0 || departure <= arrival) {
      setError("Departure must be later than arrival. The departure slot is exclusive.");
      setMessage("");
      return;
    }
    if (!Number.isFinite(battery) || !Number.isFinite(requested) || battery <= 0 || requested <= 0 || requested > battery) {
      setError("Requested energy must be positive and cannot exceed the EV battery capacity.");
      setMessage("");
      return;
    }
    setBusy(true); setMessage(""); setError("");
    try {
      const payload = {
        name: form.name.trim(),
        battery_capacity_kwh: Number(form.battery_capacity_kwh),
        max_power_kw: Number(form.max_power_kw),
        arrival_slot: Number(form.arrival_slot),
        departure_slot: Number(form.departure_slot),
        required_energy_kwh: Number(form.required_energy_kwh),
        priority: Number(form.priority),
      };
      if (editingId === null) {
        await api.post("/api/evs", payload);
        setMessage("EV registered successfully.");
      } else {
        await api.put(`/api/evs/${editingId}`, payload);
        setMessage("EV charging request updated successfully.");
      }
      setForm(emptyForm); setEditingId(null); await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function edit(ev) {
    setEditingId(ev.id);
    setForm({
      name: ev.name,
      battery_capacity_kwh: String(ev.battery_capacity_kwh),
      max_power_kw: String(ev.max_power_kw),
      arrival_slot: String(ev.arrival_slot),
      departure_slot: String(ev.departure_slot),
      required_energy_kwh: String(ev.required_energy_kwh),
      priority: String(ev.priority),
    });
    setMessage("");
    setError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function cancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setError("");
  }
  async function remove(id) {
    if (!window.confirm("Remove this EV from the registered list?")) return;
    setError(""); setMessage("");
    try {
      await api.delete(`/api/evs/${id}`);
      if (editingId === id) {
        setEditingId(null);
        setForm(emptyForm);
      }
      setMessage("EV removed.");
      await refresh();
    } catch (err) { setError(err.message); }
  }

  return <div className="space-y-6">
    <div><p className="eyebrow">FLEET</p><h2 className="section-title">EV management</h2><p className="muted">Register vehicles and maintain their charger capability details.</p></div>
    {loadError && <div className="space-y-2"><Notice type="error">{loadError}</Notice><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={refresh} disabled={loading}>{loading ? "Retrying…" : "Retry loading EV records"}</button></div>}
    {error && <Notice type="error">{error}</Notice>}
    {message && <Notice type="success">{message}</Notice>}
    <div className="grid gap-4 sm:grid-cols-3">
      <MetricCard label="Registered vehicles" value={evs.length} unit="EVs" tone="cyan" />
      <MetricCard label="Requested energy" value={totalRequested.toFixed(1)} unit="kWh" tone="green" detail="Sum of registered requests" />
      <MetricCard label="High-priority requests" value={highPriorityCount} unit="EVs" tone="amber" detail="Priority weight ≥ 2.0" />
    </div>
    <section className="panel p-5 md:p-6">
      <h3 className="mb-1 font-semibold">{editingId === null ? "Register a vehicle and charging request" : `Edit EV request #${editingId}`}</h3>
      <p className="muted mb-4">Slots are zero-based and use the time-slot duration selected in Load Profile. Departure slot is exclusive.</p>
      <form onSubmit={submit} className="grid gap-4 md:grid-cols-4">
        <label className="field-label md:col-span-2">EV name / ID<input className="field-input" required maxLength="80" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="APT-07" /></label>
        <label className="field-label">Battery capacity (kWh)<input className="field-input" type="number" min="0.1" step="0.1" required value={form.battery_capacity_kwh} onChange={(e) => setForm({ ...form, battery_capacity_kwh: e.target.value })} /></label>
        <label className="field-label">Max charger power (kW)<input className="field-input" type="number" min="0.1" max="350" step="0.1" required value={form.max_power_kw} onChange={(e) => setForm({ ...form, max_power_kw: e.target.value })} /></label>
        <label className="field-label">Arrival slot<input className="field-input" type="number" min="0" step="1" required value={form.arrival_slot} onChange={(e) => setForm({ ...form, arrival_slot: e.target.value })} /></label>
        <label className="field-label">Departure slot (exclusive)<input className="field-input" type="number" min="1" step="1" required value={form.departure_slot} onChange={(e) => setForm({ ...form, departure_slot: e.target.value })} /></label>
        <label className="field-label">Energy required (kWh)<input className="field-input" type="number" min="0.1" step="0.1" max={form.battery_capacity_kwh || undefined} required value={form.required_energy_kwh} onChange={(e) => setForm({ ...form, required_energy_kwh: e.target.value })} /></label>
        <label className="field-label">Scheduling priority<input className="field-input" type="number" min="0.1" max="100" step="0.1" required value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} /></label>
        <div className="md:col-span-4 flex flex-wrap gap-3"><button className="primary-button" disabled={busy}>{busy ? "Saving…" : editingId === null ? "Add EV request" : "Save changes"}</button>{editingId !== null && <button type="button" className="secondary-button" onClick={cancelEdit} disabled={busy}>Cancel edit</button>}</div>
      </form>
    </section>
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 p-5">
        <div><h3 className="font-semibold">Registered vehicles</h3><p className="muted mt-1">{evs.length} vehicle(s) stored in PostgreSQL · sorted by priority</p></div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          <input className="field-input sm:w-56" aria-label="Search EVs" placeholder="Search vehicle name…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <select className="field-input sm:w-44" aria-label="Filter by priority" value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
            <option value="all">All priorities</option><option value="high">High priority (≥ 2)</option><option value="standard">Standard priority (&lt; 2)</option>
          </select>
        </div>
      </div>
      {loading ? <LoadingSkeleton variant="table" rows={5} /> : loadError ? <div className="empty-state">EV records are unavailable until the API connection is restored.</div> : evs.length === 0 ? <div className="empty-state">No EVs registered. Add a vehicle using the form above.</div> : filteredEvs.length === 0 ? <div className="empty-state">No vehicles match the current search or priority filter.</div> :
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-white/[0.03] text-xs uppercase tracking-wider text-slate-400"><tr><th className="px-5 py-3">EV</th><th className="px-5 py-3">Battery</th><th className="px-5 py-3">Max power</th><th className="px-5 py-3">Energy request</th><th className="px-5 py-3">Availability</th><th className="px-5 py-3">Priority</th><th className="px-5 py-3 text-right">Actions</th></tr></thead><tbody>{filteredEvs.map((ev) => <tr key={ev.id} className="table-row-hover border-t border-white/[0.07]"><td className="px-5 py-4 font-medium text-white">{ev.name}</td><td className="px-5 py-4 text-slate-300">{ev.battery_capacity_kwh} kWh</td><td className="px-5 py-4 text-slate-300">{ev.max_power_kw} kW</td><td className="px-5 py-4 text-slate-300">{ev.required_energy_kwh} kWh</td><td className="px-5 py-4 text-slate-300">{ev.arrival_slot}–{ev.departure_slot}</td><td className="px-5 py-4"><span className={"rounded-lg px-2 py-1 text-xs font-bold " + (Number(ev.priority) >= 2 ? "bg-amber-400/10 text-amber-200" : "bg-slate-700/60 text-slate-300")}>{Number(ev.priority).toFixed(1)}×</span></td><td className="px-5 py-4 text-right"><div className="flex justify-end gap-3"><button onClick={() => edit(ev)} className="text-cyan-300 hover:text-cyan-200">Edit</button><button onClick={() => remove(ev.id)} className="text-rose-300 hover:text-rose-200">Remove</button></div></td></tr>)}</tbody></table></div>}
    </section>
  </div>;
}
