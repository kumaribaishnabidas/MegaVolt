import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import Notice from "../components/Notice";

function formatSlotLabel(index, slotMinutes = 60) {
  const totalMinutes = index * slotMinutes;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

export default function Dashboard({ simulation, onNavigate }) {
  const [health, setHealth] = useState("checking");
  const [siteLimit, setSiteLimit] = useState(100);
  const [slotMinutes, setSlotMinutes] = useState(60);
  const [evCount, setEvCount] = useState(0);
  const [profile, setProfile] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [seeding, setSeeding] = useState(false);
  const [seedMessage, setSeedMessage] = useState("");
  const [seedError, setSeedError] = useState("");

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [ready, config, evs, load] = await Promise.all([
        api.get("/health/ready"),
        api.get("/api/site-config"),
        api.get("/api/evs"),
        api.get("/api/load-profile"),
      ]);
      setHealth(ready.status);
      setSiteLimit(config.site_limit_kw);
      setSlotMinutes(config.slot_minutes ?? 60);
      setEvCount(evs.length);
      setProfile(load);
      setLastUpdated(new Date());
    } catch (err) {
      setHealth("offline");
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);
  async function loadSampleSite() {
    setSeeding(true); setSeedError(""); setSeedMessage("");
    try {
      const loaded = await api.post("/api/site/sample", {});
      setSeedMessage(`Sample site loaded: ${loaded.evs} EV requests and a ${loaded.slots}-slot building profile.`);
      await refresh();
    } catch (err) { setSeedError(err.message); }
    finally { setSeeding(false); }
  }
  const needsSetup = !loading && health === "ready" && (evCount === 0 || profile.length === 0);


  const metrics = simulation?.metrics;
  const profileStats = useMemo(() => {
    const values = profile.map((point) => Number(point.building_load_kw)).filter(Number.isFinite);
    if (!values.length) return { peak: null, average: null, headroom: null, utilization: null };
    const peak = Math.max(...values);
    return {
      peak,
      average: values.reduce((sum, value) => sum + value, 0) / values.length,
      headroom: siteLimit - peak,
      utilization: siteLimit > 0 ? (peak / siteLimit) * 100 : null,
    };
  }, [profile, siteLimit]);

  const chartLabels = simulation
    ? simulation.building_load_kw.map((_, i) => formatSlotLabel(i, simulation.slot_minutes ?? slotMinutes))
    : profile.map((point) => formatSlotLabel(point.slot, slotMinutes));
  const chartSeries = simulation
    ? [
        { label: "Unmanaged load", data: simulation.uncontrolled_total_load_kw, color: "var(--status-error)" },
        { label: "Coordinated load", data: simulation.coordinated_total_load_kw, color: "var(--status-success)" },
        { label: "Site limit", data: simulation.building_load_kw.map(() => simulation.site_limit_kw), color: "var(--status-warning)", dash: [6, 6] },
      ]
    : [{ label: "Building load", data: profile.map((point) => point.building_load_kw), color: "var(--accent-secondary)", fill: "color-mix(in srgb,var(--accent-secondary) 8%,transparent)" }];

  const daypartUsage = useMemo(() => {
    if (!profile.length) return [];
    const labels = ["12 AM–4 AM", "4 AM–8 AM", "8 AM–12 PM", "12 PM–4 PM", "4 PM–8 PM", "8 PM–12 AM"];
    return labels.map((label, index) => {
      const start = Math.floor((profile.length * index) / 6);
      const end = Math.max(start + 1, Math.floor((profile.length * (index + 1)) / 6));
      const values = profile.slice(start, end).map((point) => Number(point.building_load_kw)).filter(Number.isFinite);
      return { label, average: values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0 };
    });
  }, [profile]);

  const capacityTone = profileStats.utilization !== null && profileStats.utilization >= 100
    ? "rose" : profileStats.utilization !== null && profileStats.utilization >= 80 ? "amber" : "green";

  return (
    <div className="dashboard-experience space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">YOUR ENERGY AT A GLANCE</p>
          <h2 className="section-title">Your charging overview</h2>
          <p className="muted mt-1">See how your building is using power and what needs your attention today.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold ${health === "ready" ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300" : health === "checking" ? "border-amber-400/25 bg-amber-400/10 text-amber-200" : "border-rose-400/25 bg-rose-400/10 text-rose-300"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${health === "ready" ? "bg-emerald-400" : health === "checking" ? "bg-amber-300" : "bg-rose-400"}`} />
            {health === "ready" ? "All systems ready" : health === "checking" ? "Checking connection" : "Connection unavailable"}
          </span>
          <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={refresh} disabled={loading}>
            {loading ? "Updating…" : "Refresh data"}
          </button>
        </div>
      </div>


      {needsSetup && <section className="panel getting-started p-5 md:p-6">
        <p className="eyebrow">GETTING STARTED</p><h3 className="mt-2 text-lg font-semibold">Your site has no data yet</h3>
        <p className="muted mt-1">Load a synthetic sample (6 EV requests and a 24-hour profile) or add your own data.</p>
        <ol className="setup-steps mt-4"><li><span>1</span>Register EV requests</li><li><span>2</span>Save building load</li><li><span>3</span>Run the charging plan</li></ol>
        <div className="mt-4 flex flex-wrap gap-3"><button type="button" className="primary-button" disabled={seeding} onClick={loadSampleSite}>{seeding ? "Loading sample…" : "Load sample site"}</button><button type="button" className="secondary-button" onClick={() => onNavigate(evCount === 0 ? "evs" : "load")}>Add my own data</button></div>
      </section>}
      {seedMessage && <Notice type="success">{seedMessage}</Notice>}
      {seedError && <Notice type="error">{seedError}</Notice>}
      {error && <Notice type="error">Dashboard refresh failed: {error}. Check the backend connection and retry.</Notice>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Configured site limit" value={siteLimit} unit="kW" tone="cyan" detail="Operator-configured scheduling ceiling" />
        <MetricCard label="Registered EV requests" value={evCount} unit="vehicles" detail="Saved in PostgreSQL" />
        <MetricCard label="Building peak" value={profileStats.peak === null ? "—" : profileStats.peak.toFixed(1)} unit="kW" tone="amber" detail="Highest saved non-EV demand slot" />
        <MetricCard label="Remaining headroom" value={profileStats.headroom === null ? "—" : profileStats.headroom.toFixed(1)} unit="kW" tone={capacityTone} detail="Site limit minus building peak" />
      </div>

      <section className="panel p-5 md:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-[var(--text-primary)]">Your available power</h3>
            <p className="muted mt-1">A simple view of how close your building is to its configured power limit.</p>
          </div>
          {profileStats.utilization !== null && <span className={`rounded-lg px-3 py-1.5 text-xs font-bold ${capacityTone === "rose" ? "bg-rose-400/10 text-rose-300" : capacityTone === "amber" ? "bg-amber-400/10 text-amber-200" : "bg-emerald-400/10 text-emerald-300"}`}>{profileStats.utilization.toFixed(1)}% used</span>}
        </div>
        {profileStats.utilization === null ? (
          <div className="empty-state">Save a building load profile to calculate capacity headroom.</div>
        ) : (
          <>
            <div className="h-3 overflow-hidden rounded-full bg-slate-800">
              <div className={`h-full rounded-full transition-all ${capacityTone === "rose" ? "bg-rose-400" : capacityTone === "amber" ? "bg-amber-300" : "bg-cyan-300"}`} style={{ width: `${Math.min(profileStats.utilization, 100)}%` }} />
            </div>
            <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-400">
              <span>Peak {profileStats.peak.toFixed(2)} kW · Average {profileStats.average.toFixed(2)} kW</span>
              <span>Configured ceiling {Number(siteLimit).toFixed(2)} kW</span>
            </div>
            {profileStats.headroom < 0 && <p className="mt-3 text-xs font-medium text-rose-300">Building demand alone exceeds the configured ceiling by {Math.abs(profileStats.headroom).toFixed(2)} kW in its peak slot. EV charging coordination cannot resolve this building-only overload.</p>}
          </>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-[1.6fr_1fr]">
        <section className="panel p-5 md:p-6">
          <div className="mb-5">
            <h3 className="font-semibold text-[var(--text-primary)]">{simulation ? "Your latest charging plan" : "Power use through the day"}</h3>
            <p className="muted mt-1">Follow your building demand across the day. Run a charging plan to compare coordinated and unmanaged demand.</p>
          </div>
          {chartLabels.length
            ? <LoadChart labels={chartLabels} series={chartSeries} title="" />
            : <div className="empty-state">No load profile saved. Add building demand to begin.</div>}
        </section>
        <section className="panel p-5 md:p-6">
          <p className="eyebrow">YOUR NEXT STEPS</p>
          <h3 className="mt-2 font-semibold text-[var(--text-primary)]">What would you like to do?</h3>
          <p className="muted mt-1">Choose a task to get started. You can come back here anytime.</p>
          <div className="mt-5 grid gap-3">
            <button type="button" className="quick-action" onClick={() => onNavigate("evs")}><span className="quick-action-icon">▣</span><span><strong>Manage EV fleet</strong><small>Register or update charging requests</small></span><span className="ml-auto text-slate-500">→</span></button>
            <button type="button" className="quick-action" onClick={() => onNavigate("load")}><span className="quick-action-icon">⌁</span><span><strong>Update load profile</strong><small>Set demand values and site capacity</small></span><span className="ml-auto text-slate-500">→</span></button>
            <button type="button" className="quick-action" onClick={() => onNavigate("simulation")}><span className="quick-action-icon">⏵</span><span><strong>Run coordination</strong><small>Compare unmanaged and optimized load</small></span><span className="ml-auto text-slate-500">→</span></button>
          </div>
          <p className="mt-5 text-[11px] text-slate-500">{lastUpdated ? `Last refreshed at ${lastUpdated.toLocaleTimeString()}` : "Waiting for backend data"}</p>
        </section>
      </div>

      {daypartUsage.length > 0 && <section className="panel p-5 md:p-6">
        <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="font-semibold text-[var(--text-primary)]">When does your building use the most power?</h3><p className="muted mt-1">Average building demand grouped into six parts of the day.</p></div>
          <span className="rounded-full bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700">Based on saved data</span>
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6" role="img" aria-label="Average building demand by time of day">
          {daypartUsage.map((item) => {
            const max = Math.max(...daypartUsage.map((part) => part.average), 1);
            const height = Math.max(6, (item.average / max) * 100);
            return <div key={item.label} className="daypart-card">
              <div className="daypart-track"><div className="daypart-fill" style={{ height: `${height}%` }} /></div>
              <strong>{item.average.toFixed(1)} kW</strong><span>{item.label}</span>
            </div>;
          })}
        </div>
        <p className="mt-4 text-xs text-slate-500">This view summarizes the building load profile only. It does not include EV charging unless shown in a simulation comparison.</p>
      </section>}

      {metrics && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Coordinated peak" value={metrics.coordinated_peak_kw.toFixed(1)} unit="kW" tone="green" detail="Latest simulation" />
        <MetricCard label="Peak reduction" value={metrics.peak_reduction_percent.toFixed(1)} unit="%" tone="cyan" detail="Compared with unmanaged baseline" />
        <MetricCard label="Energy delivered" value={metrics.total_energy_delivered_kwh.toFixed(1)} unit="kWh" tone="green" />
        <MetricCard label="Energy unmet" value={metrics.total_energy_unmet_kwh.toFixed(2)} unit="kWh" tone="amber" />
      </div>}

      <Notice>Demo profiles and example EV requests are synthetic. The site limit is an operator-configured scheduling ceiling, not a verified transformer rating or DISCOM-approved capacity. MegaVolt does not provide electrical protection or physical charger control.</Notice>
    </div>
  );
}
