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
        { label: "Unmanaged load", data: simulation.uncontrolled_total_load_kw, color: "#fb7185" },
        { label: "Coordinated load", data: simulation.coordinated_total_load_kw, color: "#34d399" },
        { label: "Site limit", data: simulation.building_load_kw.map(() => simulation.site_limit_kw), color: "#fbbf24", dash: [6, 6] },
      ]
    : [{ label: "Building load", data: profile.map((point) => point.building_load_kw), color: "#38bdf8", fill: "rgba(56,189,248,.08)" }];

  const capacityTone = profileStats.utilization !== null && profileStats.utilization >= 100
    ? "rose" : profileStats.utilization !== null && profileStats.utilization >= 80 ? "amber" : "green";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">OPERATIONS OVERVIEW</p>
          <h2 className="section-title">Dashboard Overview</h2>
          <p className="muted mt-1">A consolidated view of building demand, EV requests and charging coordination.</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-2 text-xs font-semibold ${health === "ready" ? "border-emerald-400/25 bg-emerald-400/10 text-emerald-300" : health === "checking" ? "border-amber-400/25 bg-amber-400/10 text-amber-200" : "border-rose-400/25 bg-rose-400/10 text-rose-300"}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${health === "ready" ? "bg-emerald-400" : health === "checking" ? "bg-amber-300" : "bg-rose-400"}`} />
            API / DB {health}
          </span>
          <button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={refresh} disabled={loading}>
            {loading ? "Refreshing…" : "↻ Refresh"}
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
            <h3 className="font-semibold text-white">Site capacity snapshot</h3>
            <p className="muted mt-1">Building-only peak compared with the configured scheduling ceiling.</p>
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
            <h3 className="font-semibold text-white">{simulation ? "Latest simulation comparison" : "Saved building demand"}</h3>
            <p className="muted mt-1">Power profile across the configured time slots.</p>
          </div>
          {chartLabels.length
            ? <LoadChart labels={chartLabels} series={chartSeries} title="" />
            : <div className="empty-state">No load profile saved. Add building demand to begin.</div>}
        </section>
        <section className="panel p-5 md:p-6">
          <p className="eyebrow">QUICK ACTIONS</p>
          <h3 className="mt-2 font-semibold text-white">Manage your site</h3>
          <p className="muted mt-1">Jump directly to the next task.</p>
          <div className="mt-5 grid gap-3">
            <button type="button" className="quick-action" onClick={() => onNavigate("evs")}><span className="quick-action-icon">▣</span><span><strong>Manage EV fleet</strong><small>Register or update charging requests</small></span><span className="ml-auto text-slate-500">→</span></button>
            <button type="button" className="quick-action" onClick={() => onNavigate("load")}><span className="quick-action-icon">LOAD</span><span><strong>Update load profile</strong><small>Set demand values and site capacity</small></span><span className="ml-auto text-slate-500">→</span></button>
            <button type="button" className="quick-action" onClick={() => onNavigate("simulation")}><span className="quick-action-icon">RUN</span><span><strong>Run coordination</strong><small>Compare unmanaged and optimized load</small></span><span className="ml-auto text-slate-500">→</span></button>
          </div>
          <p className="mt-5 text-[11px] text-slate-500">{lastUpdated ? `Last refreshed at ${lastUpdated.toLocaleTimeString()}` : "Waiting for backend data"}</p>
        </section>
      </div>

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
