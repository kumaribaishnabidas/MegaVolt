import { useCallback, useEffect, useMemo, useState } from "react";
import { api, setAuthToken } from "../services/api";
import BrandLogo from "../components/BrandLogo";
import AIAssistant from "../components/AIAssistant";
import FeaturePager from "../components/FeaturePager";
import LoadChart from "../components/LoadChart";
import ThemeToggle from "../components/ThemeToggle";

const pages = [
  { id: "overview", label: "Dashboard", hint: "Start here" },
  { id: "organization", label: "Organization & sites", hint: "Choose a demo site" },
  { id: "fleet", label: "Vehicle fleet", hint: "Vehicles and chargers" },
  { id: "requests", label: "Charging requests", hint: "Arrival, energy, priority" },
  { id: "coordination", label: "Smart coordination", hint: "Explore sample scenarios" },
  { id: "simulation", label: "Interactive simulation", hint: "Run a demo scenario" },
  { id: "analytics", label: "Load analytics", hint: "Compare demand curves" },
  { id: "history", label: "History & comparison", hint: "Review saved runs" },
  { id: "assistant", label: "AI assistant", hint: "Ask about demo results" },
  { id: "communications", label: "Notifications", hint: "Demo messages" },
  { id: "stations", label: "Find EV Stations", hint: "Availability status" },
  { id: "energy-insights", label: "Energy insights", hint: "Illustrative solar, cost, carbon and fairness scenarios" },
];
const questions = [
  "Explain the latest demo simulation.",
  "Which EVs received less energy?",
  "When did the site reach its configured capacity?",
  "Compare the baseline and coordinated demand.",
  "Explain the benefits of charging coordination.",
];
const fmt = (value, digits = 1) => Number.isFinite(Number(value)) ? Number(value).toFixed(digits) : "—";
const hourLabels = Array.from({ length: 24 }, (_, hour) => `${String(hour).padStart(2, "0")}:00`);
const canOperate = (role) => ["platform_admin", "organization_admin", "facility_manager", "charging_operator"].includes(role);
const canManageSite = (role) => ["platform_admin", "organization_admin", "facility_manager"].includes(role);
const roleDescriptions = {
  platform_admin: "Run demo schedules and update demo site settings. Platform-wide settings stay locked.",
  organization_admin: "Run schedules and update settings for the selected demo site.",
  facility_manager: "Manage the selected demo site's scheduling limit and run scenarios.",
  charging_operator: "Run charging scenarios and review results. Site settings stay read-only.",
  ev_owner: "Read-only view of vehicles, requests and saved demo results.",
};

function Panel({ title, children, note }) {
  return <section className="panel demo-panel"><div className="demo-panel-heading"><h3>{title}</h3>{note && <p>{note}</p>}</div>{children}</section>;
}

function SimpleTable({ columns, rows, empty = "No records to show." }) {
  if (!rows?.length) return <p className="empty-state">{empty}</p>;
  return <div className="overflow-x-auto"><table className="data-table w-full text-sm"><thead><tr>{columns.map((column) => <th key={column.key}>{column.label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={row.id}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key] ?? "—"}</td>)}</tr>)}</tbody></table></div>;
}

export default function DemoWorkspace({ user, onUserChange, onProfile, onLogout, theme = "dark", onToggleTheme }) {
  const [page, setPage] = useState(0);
  const [context, setContext] = useState(null);
  const [fleet, setFleet] = useState({ vehicles: [], chargers: [], owner_count: 0 });
  const [scenarios, setScenarios] = useState([]);
  const [history, setHistory] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [communications, setCommunications] = useState({ notifications: [], announcements: [] });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [scenarioId, setScenarioId] = useState("");
  const [siteLimit, setSiteLimit] = useState("");
  const [latestRun, setLatestRun] = useState(null);
  const [compareIds, setCompareIds] = useState([]);
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [solarShare, setSolarShare] = useState(20);
  const [tariff, setTariff] = useState(8.5);
  const [carbonIntensity, setCarbonIntensity] = useState(0.7);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [nextContext, nextFleet, nextScenarios, nextHistory, nextAnalytics, nextCommunications] = await Promise.all([
        api.get("/api/demo/context"), api.get("/api/demo/fleet"), api.get("/api/demo/scenarios"),
        api.get("/api/demo/history"), api.get("/api/demo/analytics"), api.get("/api/demo/communications"),
      ]);
      setContext(nextContext);
      setFleet(nextFleet);
      setScenarios(nextScenarios);
      setHistory(nextHistory);
      setAnalytics(nextAnalytics);
      setCommunications(nextCommunications);
      setScenarioId((current) => nextScenarios.some((item) => item.id === current) ? current : nextScenarios[0]?.id || "");
      setSiteLimit(String(nextContext.active_site.site_limit_kw));
      setCompareIds((current) => current.filter((id) => nextHistory.some((run) => run.id === id)).slice(0, 2));
    } catch (err) {
      setError(err.message || "The demo workspace could not load. Try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh, user?.username, user?.site_id]);

  useEffect(() => {
    const heartbeat = window.setInterval(() => {
      api.get("/api/demo/context").catch(() => {});
    }, 60_000);
    return () => window.clearInterval(heartbeat);
  }, []);

  const activePage = pages[page];
  const latestMetrics = analytics?.latest?.metrics || history[0]?.metrics || {};
  const comparisonRuns = useMemo(() => compareIds.map((id) => history.find((run) => run.id === id)).filter(Boolean), [compareIds, history]);
  const labels = analytics?.profile?.map((_, index) => hourLabels[index] || `Slot ${index + 1}`) || hourLabels;
  const deliveredKwh = Number(latestMetrics.total_energy_delivered_kwh) || 0;
  const estimatedSolarKwh = deliveredKwh * solarShare / 100;
  const estimatedGridKwh = Math.max(0, deliveredKwh - estimatedSolarKwh);
  const estimatedCost = estimatedGridKwh * tariff;
  const estimatedCarbon = estimatedGridKwh * carbonIntensity;
  const deliveredByEv = analytics?.latest?.ev_energy_delivered_kwh || {};
  const fairnessRows = fleet.vehicles
    .filter((vehicle) => Object.prototype.hasOwnProperty.call(deliveredByEv, vehicle.id))
    .map((vehicle) => {
      const requested = Number(vehicle.required_energy_kwh) || 0;
      const delivered = Number(deliveredByEv[vehicle.id]) || 0;
      return { ...vehicle, requested, delivered, fulfilment: requested > 0 ? Math.min(1, delivered / requested) : 0 };
    })
    // Match the backend fairness definition: zero-request EVs are not eligible.
    .filter((vehicle) => vehicle.requested > 0);
  const fairnessTotal = fairnessRows.reduce((sum, row) => sum + row.fulfilment, 0);
  const fairnessSquares = fairnessRows.reduce((sum, row) => sum + row.fulfilment ** 2, 0);
  const fairnessMean = fairnessRows.length ? fairnessTotal / fairnessRows.length : 0;
  // Jain's index is conventionally reported as 1 for an empty/all-zero eligible set here,
  // matching evaluate_charging_fairness; the UI separately shows no eligible rows.
  const fairnessIndex = fairnessSquares > 0 ? (fairnessTotal ** 2) / (fairnessRows.length * fairnessSquares) : 1;

  function saveDemoSession(result) {
    setAuthToken(result.access_token, { remember: false, user: result.user, expiresIn: result.expires_in });
    onUserChange(result.user);
  }

  async function changeSite(siteId) {
    setBusy(true); setError("");
    try { saveDemoSession(await api.post("/api/demo/site", { site_id: siteId })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function changeRole(username) {
    setBusy(true); setError("");
    try { saveDemoSession(await api.post("/api/demo/role", { username })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function saveSiteCapacity() {
    setBusy(true); setError("");
    try {
      await api.put("/api/demo/site-config", { site_limit_kw: Number(siteLimit) });
      await refresh();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function runScenario(id = scenarioId) {
    if (!id || busy) return;
    setBusy(true); setError(""); setLatestRun(null);
    try {
      const result = await api.post("/api/demo/simulations", { scenario_id: id, site_limit_kw: Number(siteLimit) });
      setLatestRun(result);
      const rows = await api.get("/api/demo/history");
      setHistory(rows);
      setCompareIds((current) => [result.id, ...current.filter((item) => item !== result.id)].slice(0, 2));
      setPage(5);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function askAssistant(text = question) {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setBusy(true); setError(""); setQuestion(prompt);
    try {
      const result = await api.post("/api/demo/assistant", { message: prompt });
      setAnswer(result.reply);
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  function toggleCompare(id) {
    setCompareIds((current) => current.includes(id)
      ? current.filter((item) => item !== id)
      : current.length < 2 ? [...current, id] : [current[1], id]);
  }

  const vehicleColumns = [
    { key: "name", label: "Vehicle" }, { key: "vehicle_type", label: "Type" },
    { key: "owner", label: "Demo owner" }, { key: "battery_capacity_kwh", label: "Battery", render: (row) => `${fmt(row.battery_capacity_kwh)} kWh` },
    { key: "max_power_kw", label: "Charger limit", render: (row) => `${fmt(row.max_power_kw)} kW` },
  ];

  if (loading && !context) return <main className="demo-loading">Preparing the synthetic demo workspace…</main>;

  return (
    <main className="demo-shell min-h-screen">
      <div className="demo-banner"><strong>DEMO ENVIRONMENT</strong><span>All sites, people, vehicles, profiles and results are synthetic.</span></div>
      <header className="demo-header">
        <div className="demo-brand"><BrandLogo className="h-14 w-auto" /><span>MegaVolt</span></div>
        <div className="demo-header-controls">
          <label>Site<select className="field-input" value={context?.active_site.id || ""} disabled={busy} onChange={(event) => changeSite(event.target.value)}>{context?.sites.map((site) => <option key={site.id} value={site.id}>{site.name}</option>)}</select></label>
          <label>Explore as<select className="field-input" aria-label="Explore as a seeded demo role" value={user?.username || ""} disabled={busy} onChange={(event) => changeRole(event.target.value)}>{context?.available_demo_identities.map((identity) => <option key={identity.username} value={identity.username}>{identity.display_name} — {identity.role.replaceAll("_", " ")}</option>)}</select></label>
          <div className="demo-role-chip"><span>{user?.display_name || user?.username}</span><strong>{(user?.role || "demo").replaceAll("_", " ")}</strong></div>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <button type="button" className="secondary-button" onClick={onProfile}>My profile</button>
          <button type="button" className="secondary-button" onClick={() => setPage(0)}>Dashboard</button>
          <button type="button" className="secondary-button" onClick={onLogout}>Sign out</button>
        </div>
      </header>

      <section className="demo-intro">
        <p className="eyebrow">JUDGE WALKTHROUGH · TX-ELE-03</p>
        <h1>{context?.organization.name}</h1>
        <p>{context?.active_site.name} · {context?.active_site.location} <span className="demo-synthetic-tag">SYNTHETIC DATA</span></p>
      </section>

      <nav className="demo-nav" aria-label="Demo feature navigation">
        {pages.map((item, index) => <button type="button" key={item.id} aria-current={page === index ? "page" : undefined} className={page === index ? "demo-nav-active" : ""} onClick={() => setPage(index)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item.label}</strong></button>)}
      </nav>

      <div className="demo-content">
        <div className="demo-page-heading"><div><p className="eyebrow">FEATURE {String(page + 1).padStart(2, "0")} / {pages.length}</p><h2>{activePage.label}</h2><p>{activePage.hint} · {context?.data_label}</p></div><button type="button" className="secondary-button" onClick={refresh} disabled={loading}>{loading ? "Refreshing…" : "Refresh demo data"}</button></div>
        {error && <div className="demo-error" role="alert">{error}<button type="button" onClick={() => setError("")}>Dismiss</button></div>}
        <FeaturePager items={pages} activeIndex={page} label="Quick demo feature pagination" onNavigate={(id) => setPage(pages.findIndex((item) => item.id === id))} />

        {page === 0 && <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Demo sites</p><p className="mt-3 text-3xl font-semibold text-cyan-200">{context?.sites.length || 0}</p></article>
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">EVs at this site</p><p className="mt-3 text-3xl font-semibold text-cyan-200">{fleet.vehicles.length}</p></article>
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Saved demo runs</p><p className="mt-3 text-3xl font-semibold text-emerald-200">{history.length}</p></article>
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Site headroom</p><p className="mt-3 text-3xl font-semibold text-amber-200">{fmt(analytics?.capacity_headroom_kw)}<span className="ml-1 text-sm text-slate-400">kW</span></p></article>
          </div>
          <Panel title="Your guided path" note="Move through the features in order, or choose any stop from the navigation above.">
            <ol className="demo-guided-path">{pages.map((item, index) => <li key={item.id}><button type="button" onClick={() => setPage(index)}><span>{String(index + 1).padStart(2, "0")}</span><strong>{item.label}</strong><small>{item.hint}</small></button></li>)}</ol>
          </Panel>
          <Panel title="Explore the demo roles" note="Switching changes the seeded demo identity only. Every role stays inside this synthetic organization.">
            <div className="demo-role-options">
              {context?.available_demo_identities.map((identity, index) => {
                const isCurrent = identity.username === user?.username;
                return <button type="button" key={identity.username} className={`demo-role-option${isCurrent ? " demo-role-option-active" : ""}`} aria-pressed={isCurrent} disabled={busy || isCurrent} onClick={() => changeRole(identity.username)}>
                  <span className="demo-role-option-top"><span>ROLE {String(index + 1).padStart(2, "0")}</span>{isCurrent && <strong>CURRENT ROLE</strong>}</span>
                  <strong className="demo-role-option-name">{identity.display_name}</strong>
                  <span className="demo-role-option-description">{roleDescriptions[identity.role] || "Explore the features available to this seeded demo identity."}</span>
                  <span className="demo-role-option-action">{isCurrent ? "You are exploring this role" : busy ? "Switching role…" : "Explore as this role →"}</span>
                </button>;
              })}
            </div>
          </Panel>
          <Panel title="Latest saved result" note="The charts and figures shown here are synthetic simulation outputs.">
            {analytics?.latest ? <div className="grid gap-5 lg:grid-cols-2"><div className="grid gap-3 sm:grid-cols-2"><p>Baseline peak <strong>{fmt(latestMetrics.uncontrolled_peak_kw)} kW</strong></p><p>Coordinated peak <strong>{fmt(latestMetrics.coordinated_peak_kw)} kW</strong></p><p>Energy delivered <strong>{fmt(latestMetrics.total_energy_delivered_kwh)} kWh</strong></p><p>Energy unmet <strong>{fmt(latestMetrics.total_energy_unmet_kwh)} kWh</strong></p></div><button type="button" className="primary-button self-center" onClick={() => setPage(7)}>Compare saved runs →</button></div> : <p className="muted">Run a sample scenario to create a result.</p>}
          </Panel>
        </div>}

        {page === 1 && <div className="grid gap-5 lg:grid-cols-2">
          <Panel title="Demo organization" note="This tenant is isolated from production records."><p className="text-xl font-semibold text-white">{context?.organization.name}</p><p className="muted mt-2">All seeded profiles, EV requests, simulated runs and site announcements belong to this demonstration organization.</p><p className="demo-synthetic-tag mt-4 inline-flex">SYNTHETIC DEMONSTRATION DATA</p></Panel>
          <Panel title="Choose a site" note="Each site has its own capacity, load profile, fleet, scenarios and history."><div className="grid gap-3">{context?.sites.map((site) => <button type="button" key={site.id} className={`demo-site-card ${site.id === context.active_site.id ? "demo-site-active" : ""}`} onClick={() => changeSite(site.id)} disabled={busy}><span><strong>{site.name}</strong><small>{site.location}</small></span><span>{site.site_limit_kw} kW ceiling</span></button>)}</div>{canManageSite(user?.role) ? <div className="demo-site-config"><label className="field-label">Update this demo site's scheduling ceiling (kW)<input className="field-input mt-2" type="number" min="10" max="100000" step="1" value={siteLimit} onChange={(event) => setSiteLimit(event.target.value)} /></label><button type="button" className="primary-button mt-3" onClick={saveSiteCapacity} disabled={busy}>Save demo site setting</button><p className="muted mt-2">This setting only changes the selected synthetic demo site.</p></div> : <p className="demo-info-note mt-4">Site settings are editable in the Organization Administrator and Facility Manager views.</p>}</Panel>
        </div>}

        {page === 2 && <div className="space-y-5"><Panel title={`Vehicle fleet · ${fleet.owner_count} synthetic owners`} note="Eight demo owner profiles and twelve electric vehicles are seeded across both sites."><SimpleTable columns={vehicleColumns} rows={fleet.vehicles} empty="No vehicles at this demo site." /></Panel><Panel title="Illustrative charging points" note="These are software records, not confirmed or available physical stations."><SimpleTable columns={[{ key: "name", label: "Charging point" }, { key: "connector", label: "Connector" }, { key: "rated_power_kw", label: "Illustrative power", render: (row) => `${fmt(row.rated_power_kw)} kW` }, { key: "data_label", label: "Record type" }]} rows={fleet.chargers} /></Panel></div>}

        {page === 3 && <Panel title="Charging requests at this site" note="Arrival and departure use 24 hourly slots; evening slots 18–22 correspond to 6–10 PM."><SimpleTable columns={[{ key: "name", label: "EV" }, { key: "vehicle_type", label: "Vehicle class" }, { key: "arrival_slot", label: "Arrival", render: (row) => hourLabels[row.arrival_slot] || `Slot ${row.arrival_slot}` }, { key: "departure_slot", label: "Departure", render: (row) => hourLabels[row.departure_slot] || `${row.departure_slot}:00` }, { key: "required_energy_kwh", label: "Energy", render: (row) => `${fmt(row.required_energy_kwh)} kWh` }, { key: "priority", label: "Priority" }, { key: "max_power_kw", label: "Power limit", render: (row) => `${fmt(row.max_power_kw)} kW` }]} rows={fleet.vehicles} /></Panel>}

        {page === 4 && <div className="space-y-5"><Panel title="Try a coordination scenario" note="Scenarios include a baseline and a capacity-aware schedule. No charger is controlled."><div className="grid gap-3 md:grid-cols-2">{scenarios.map((scenario) => <article className="demo-scenario-card" key={scenario.id}><p className="eyebrow">{scenario.request_count} REQUESTS · EVENING PEAK</p><h3>{scenario.name}</h3><p>{scenario.description}</p><button type="button" className="primary-button" disabled={!canOperate(user?.role) || busy} onClick={() => runScenario(scenario.id)}>{busy ? "Running…" : "Run this scenario →"}</button></article>)}</div></Panel><p className="demo-info-note">The optimizer considers each vehicle’s time window, power limit, energy request and priority. Results are synthetic and do not establish real site capacity.</p></div>}

        {page === 5 && <div className="grid gap-5 lg:grid-cols-[.8fr_1.2fr]"><Panel title="Run a scenario" note="This action saves a new run only inside the demo tenant."><label className="field-label">Sample scenario<select className="field-input mt-2" value={scenarioId} onChange={(event) => setScenarioId(event.target.value)}>{scenarios.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label className="field-label mt-4 block">Site capacity input (kW)<input type="number" className="field-input mt-2" min="10" max="100000" step="1" value={siteLimit} onChange={(event) => setSiteLimit(event.target.value)} /></label><p className="muted mt-3">The configured ceiling is an input to the scheduling model, not a verified equipment rating.</p><button type="button" className="primary-button mt-4 w-full" onClick={() => runScenario()} disabled={!canOperate(user?.role) || busy || !scenarioId}>{busy ? "Building the schedule…" : "Run coordinated schedule →"}</button>{!canOperate(user?.role) && <p className="demo-info-note mt-3">EV Owner view is read-only. Switch to a seeded operator role to run a scenario.</p>}</Panel><Panel title="Latest run output" note="Baseline and coordinated profiles come from the actual optimizer result.">{latestRun ? <div className="grid gap-3 sm:grid-cols-2"><p>Status <strong>{latestRun.result.status}</strong></p><p>Baseline peak <strong>{fmt(latestRun.metrics.uncontrolled_peak_kw)} kW</strong></p><p>Coordinated peak <strong>{fmt(latestRun.metrics.coordinated_peak_kw)} kW</strong></p><p>Energy delivered <strong>{fmt(latestRun.metrics.total_energy_delivered_kwh)} kWh</strong></p><p>Energy unmet <strong>{fmt(latestRun.metrics.total_energy_unmet_kwh)} kWh</strong></p><p className="demo-synthetic-tag sm:col-span-2">{latestRun.data_label}</p></div> : <p className="muted">Choose a scenario and run it to see the optimizer’s result here.</p>}</Panel></div>}

        {page === 6 && <div className="space-y-5"><div className="grid gap-4 sm:grid-cols-3"><article className="panel p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Building peak</p><p className="mt-2 text-2xl font-semibold text-white">{fmt(analytics?.building_peak_kw)} kW</p></article><article className="panel p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Configured ceiling</p><p className="mt-2 text-2xl font-semibold text-amber-200">{fmt(analytics?.site.site_limit_kw)} kW</p></article><article className="panel p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Headroom</p><p className="mt-2 text-2xl font-semibold text-cyan-200">{fmt(analytics?.capacity_headroom_kw)} kW</p></article></div><Panel title="Daily building demand" note="Synthetic hourly demand with an illustrative evening peak from 6 PM to 10 PM."><LoadChart labels={labels} title="Illustrative building demand (kW)" series={[{ label: "Building demand", data: analytics?.profile || [], color: "var(--accent-secondary)", fill: "color-mix(in srgb,var(--accent-secondary) 8%,transparent)" }, { label: "Configured site ceiling", data: (analytics?.profile || []).map(() => analytics?.site.site_limit_kw || 0), color: "var(--status-warning)", dash: [6, 6] }]} /></Panel><Panel title="Baseline vs coordinated demand" note="Uses the latest saved optimizer run for this site.">{analytics?.latest ? <LoadChart labels={labels} title="Demand before and after coordination (kW)" series={[{ label: "Uncoordinated baseline", data: analytics.latest.uncontrolled_total_load_kw, color: "var(--status-error)" }, { label: "Coordinated", data: analytics.latest.coordinated_total_load_kw, color: "var(--status-success)" }]} /> : <p className="muted">Run a scenario to make the comparison chart.</p>}</Panel></div>}

        {page === 7 && <div className="space-y-5"><Panel title="Saved simulations" note="Runs are stored only in the demo organization and selected site."><SimpleTable columns={[{ key: "id", label: "Run" }, { key: "scenario", label: "Scenario" }, { key: "created_at", label: "Saved" , render: (row) => new Date(row.created_at).toLocaleString() }, { key: "status", label: "Status" }, { key: "ev_count", label: "EVs" }, { key: "site_limit_kw", label: "Ceiling", render: (row) => `${fmt(row.site_limit_kw)} kW` }, { key: "total_energy_delivered_kwh", label: "Delivered", render: (row) => `${fmt(row.metrics?.total_energy_delivered_kwh)} kWh` }, { key: "total_energy_unmet_kwh", label: "Unmet", render: (row) => `${fmt(row.metrics?.total_energy_unmet_kwh)} kWh` }, { key: "compare", label: "Compare", render: (row) => <input aria-label={`Compare ${row.id}`} type="checkbox" checked={compareIds.includes(row.id)} onChange={() => toggleCompare(row.id)} /> }]} rows={history} empty="No saved demo runs." /></Panel>{comparisonRuns.length > 0 && <Panel title="Selected run comparison" note="Select up to two runs above."><div className="grid gap-4 sm:grid-cols-2">{comparisonRuns.map((run) => <div className="demo-compare-card" key={run.id}><strong>{run.scenario}</strong><p>Baseline peak: {fmt(run.metrics?.uncontrolled_peak_kw)} kW</p><p>Coordinated peak: {fmt(run.metrics?.coordinated_peak_kw)} kW</p><p>Delivered: {fmt(run.metrics?.total_energy_delivered_kwh)} kWh</p><p>Unmet: {fmt(run.metrics?.total_energy_unmet_kwh)} kWh</p></div>)}</div></Panel>}</div>}

        {page === 8 && <div className="grid gap-5 lg:grid-cols-[1fr_1fr]"><Panel title="Ask about these demo results" note="Answers are calculated from the selected site’s seeded and saved demo dataset."><div className="flex flex-wrap gap-2">{questions.map((item) => <button key={item} type="button" className="ai-prompt" onClick={() => { setQuestion(item); askAssistant(item); }} disabled={busy}>{item}</button>)}</div><form className="mt-4 flex flex-col gap-3" onSubmit={(event) => { event.preventDefault(); askAssistant(); }}><textarea className="field-input min-h-24" maxLength={2000} value={question} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about the latest synthetic simulation…" aria-label="Ask about demo results" /><button type="submit" className="primary-button self-start" disabled={busy || !question.trim()}>{busy ? "Checking the demo data…" : "Ask MegaVolt →"}</button></form></Panel><Panel title="MegaVolt demo guide" note="This guide uses the current demo site's actual saved simulation values."><p className="demo-assistant-answer">{answer || "Choose a sample question to explore what the model found. Every answer will identify the result as synthetic."}</p><p className="demo-info-note mt-4">No conversation or question is sent to an external AI provider from this demo panel.</p></Panel></div>}

        {page === 9 && <div className="grid gap-5 lg:grid-cols-2"><Panel title="Demo notifications" note="Synthetic in-app examples only; no emails or external messages are sent."><div className="demo-message-list">{communications.notifications.map((item) => <article key={item.id}><span>DEMO NOTICE</span><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}</small></article>)}</div></Panel><Panel title="Site announcements" note="These announcements are scoped to the selected demo site."><div className="demo-message-list">{communications.announcements.map((item) => <article key={item.id}><span>SITE ANNOUNCEMENT</span><strong>{item.title}</strong><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString()}</small></article>)}</div></Panel></div>}

        {page === 10 && <Panel title="Station discovery status" note="A real-time or verified station directory is not available in this prototype."><div className="demo-unavailable"><span aria-hidden="true">⌖</span><h3>EV station discovery is not connected yet.</h3><p>MegaVolt’s current demo focuses on site demand, charging requests and coordination. No external station listings or live availability are shown, so there’s no risk of mistaking an illustrative record for a confirmed public charger.</p></div></Panel>}

        {page === 11 && <div className="space-y-5">
          <Panel title="Scenario assumptions" note="These controls change estimates on this page only. They do not change the optimizer, saved runs or site configuration.">
            <div className="grid gap-4 md:grid-cols-3">
              <label className="field-label">Illustrative solar share: {solarShare}%<input className="field-input mt-2" type="range" min="0" max="80" step="5" value={solarShare} onChange={(event) => setSolarShare(Number(event.target.value))} /><span className="muted mt-1 block">Assumed share of delivered EV energy supplied by solar.</span></label>
              <label className="field-label">Illustrative grid tariff (₹/kWh)<input className="field-input mt-2" type="number" min="0" max="100" step="0.1" value={tariff} onChange={(event) => setTariff(Number(event.target.value))} /><span className="muted mt-1 block">Example rate only; not your electricity tariff.</span></label>
              <label className="field-label">Grid carbon intensity (kg CO₂/kWh)<input className="field-input mt-2" type="number" min="0" max="3" step="0.05" value={carbonIntensity} onChange={(event) => setCarbonIntensity(Number(event.target.value))} /><span className="muted mt-1 block">Assumption for this illustrative calculation.</span></label>
            </div>
          </Panel>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Energy delivered</p><p className="mt-3 text-2xl font-semibold text-cyan-200">{fmt(deliveredKwh)} kWh</p></article>
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Assumed solar contribution</p><p className="mt-3 text-2xl font-semibold text-emerald-200">{fmt(estimatedSolarKwh)} kWh</p></article>
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Estimated grid cost</p><p className="mt-3 text-2xl font-semibold text-amber-200">₹{fmt(estimatedCost, 2)}</p></article>
            <article className="panel metric-accent p-5"><p className="text-xs uppercase tracking-wider text-slate-400">Estimated grid emissions</p><p className="mt-3 text-2xl font-semibold text-cyan-200">{fmt(estimatedCarbon, 2)} kg CO₂</p></article>
          </div>
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title="Energy balance estimate" note="A proportional scenario calculation based on the latest synthetic delivered-energy total.">
              <div className="space-y-3"><div className="flex justify-between gap-3"><span className="muted">Assumed solar energy</span><strong>{fmt(estimatedSolarKwh)} kWh</strong></div><div className="h-3 overflow-hidden rounded-full bg-slate-700"><div className="h-full rounded-full bg-emerald-400" style={{ width: (deliveredKwh > 0 ? solarShare : 0) + "%" }} /></div><div className="flex justify-between gap-3"><span className="muted">Estimated grid energy</span><strong>{fmt(estimatedGridKwh)} kWh</strong></div><p className="demo-info-note">This is not a solar-generation forecast or an optimized battery dispatch. No solar or battery equipment is connected in this demo.</p></div>
            </Panel>
            <Panel title="EV charging fairness" note="Jain's fairness index is calculated from each vehicle's delivered-to-requested energy ratio when a saved run is available.">
              {analytics?.latest && fairnessRows.length ? <><div className="grid grid-cols-2 gap-3"><div><p className="muted">Jain fairness index</p><p className="mt-1 text-2xl font-semibold text-cyan-200">{fairnessIndex.toFixed(3)}</p></div><div><p className="muted">Average request fulfilment</p><p className="mt-1 text-2xl font-semibold text-emerald-200">{(fairnessMean * 100).toFixed(1)}%</p></div></div><SimpleTable columns={[{ key: "name", label: "EV" }, { key: "requested", label: "Requested", render: (row) => fmt(row.requested) + " kWh" }, { key: "delivered", label: "Delivered", render: (row) => fmt(row.delivered) + " kWh" }, { key: "fulfilment", label: "Fulfilled", render: (row) => (row.fulfilment * 100).toFixed(1) + "%" }]} rows={fairnessRows} /></> : <p className="muted">Run a demo scenario first to calculate fairness from saved synthetic results.</p>}
              <p className="demo-info-note mt-3">The index describes allocation equality, not whether every EV received enough energy. It is not a fairness guarantee.</p>
            </Panel>
          </div>
          <p className="demo-info-note">All values on this page are synthetic or assumption-based. Cost and emissions are estimates, not bills or measured emissions. These calculations do not alter schedules or control physical equipment.</p>
        </div>}

        <FeaturePager items={pages} activeIndex={page} label="Demo feature pagination" onNavigate={(id) => setPage(pages.findIndex((item) => item.id === id))} />
      </div>
      <footer className="demo-footer">MegaVolt is a scheduling and simulation prototype. Demo results are synthetic; they do not control chargers or establish electrical safety.</footer>
      <AIAssistant memoryKey="site-wide" />
    </main>
  );
}

