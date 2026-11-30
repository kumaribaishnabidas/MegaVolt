import { useEffect, useState } from "react";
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

export default function Dashboard({ simulation }) {
  const [health, setHealth] = useState("checking");
  const [siteLimit, setSiteLimit] = useState(100);
  const [slotMinutes, setSlotMinutes] = useState(60);
  const [evCount, setEvCount] = useState(0);
  const [profile, setProfile] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      api.get("/health/ready"),
      api.get("/api/site-config"),
      api.get("/api/evs"),
      api.get("/api/load-profile"),
    ]).then(([ready, config, evs, load]) => {
      if (!active) return;
      setHealth(ready.status);
      setSiteLimit(config.site_limit_kw);
      setSlotMinutes(config.slot_minutes ?? 60);
      setEvCount(evs.length);
      setProfile(load);
    }).catch((err) => {
      if (!active) return;
      setHealth("offline");
      setError(err.message);
    });
    return () => { active = false; };
  }, []);

  const metrics = simulation?.metrics;
  const chartLabels = simulation
    ? simulation.building_load_kw.map((_, i) => formatSlotLabel(i, simulation.slot_minutes ?? slotMinutes))
    : profile.map((point) => formatSlotLabel(point.slot, slotMinutes));
  const chartSeries = simulation
    ? [
        { label: "Unmanaged load", data: simulation.uncontrolled_total_load_kw, color: "#fb7185" },
        { label: "Coordinated load", data: simulation.coordinated_total_load_kw, color: "#34d399" },
        { label: "Site limit", data: simulation.building_load_kw.map(() => simulation.site_limit_kw), color: "#fbbf24", dash: [6, 6] },
      ]
    : [{ label: "Building load", data: profile.map((point) => point.building_load_kw), color: "#38bdf8" }];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><p className="eyebrow">OVERVIEW</p><h2 className="section-title">Site dashboard</h2><p className="muted">Monitor site capacity and charging coordination performance.</p></div>
        <span className={`rounded-full border px-3 py-1.5 text-xs font-medium ${health === "ready" ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300" : "border-rose-400/30 bg-rose-400/10 text-rose-300"}`}>● API / PostgreSQL {health}</span>
      </div>
      {error && <Notice type="error">Backend connection failed: {error}. Start the application with Docker Compose.</Notice>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Configured site limit" value={siteLimit} unit="kW" tone="cyan" />
        <MetricCard label="Registered EVs" value={evCount} unit="vehicles" />
        <MetricCard label="Coordinated peak" value={metrics ? metrics.coordinated_peak_kw.toFixed(1) : "—"} unit="kW" tone="green" detail={metrics ? "Latest simulation" : "Run a simulation to populate"} />
        <MetricCard label="Peak reduction" value={metrics ? metrics.peak_reduction_percent.toFixed(1) : "—"} unit="%" tone="cyan" detail="Compared with unmanaged baseline" />
      </div>
      <section className="panel p-5 md:p-6">
        <div className="mb-5"><h3 className="font-semibold text-white">{simulation ? "Latest simulation load comparison" : "Saved building load profile"}</h3><p className="muted mt-1">Demand values are shown in kilowatts.</p></div>
        {chartLabels.length
          ? <LoadChart labels={chartLabels} series={chartSeries} title="" />
          : <div className="empty-state">No load profile is saved yet. Open Load Profile to add building demand data.</div>}
      </section>
      {metrics && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Energy delivered" value={metrics.total_energy_delivered_kwh.toFixed(1)} unit="kWh" tone="green" />
        <MetricCard label="Energy unmet" value={metrics.total_energy_unmet_kwh.toFixed(2)} unit="kWh" tone="amber" />
        <MetricCard label="Unmanaged overload" value={metrics.uncontrolled_overload_duration_hours.toFixed(1)} unit="hours" tone="rose" />
        <MetricCard label="Coordinated overload" value={metrics.coordinated_overload_duration_hours.toFixed(1)} unit="hours" tone="green" />
      </div>}
      <Notice>Demo profiles and example EV requests are synthetic. They are not live Bhubaneswar utility or building measurements.</Notice>
    </div>
  );
}
