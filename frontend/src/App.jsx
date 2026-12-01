import { useState, useRef, useMemo, useEffect, useCallback } from "react";
import AIAssistant from "./components/AIAssistant";
import BrandLogo from "./components/BrandLogo";
import Dashboard from "./pages/Dashboard";
import EVManagement from "./pages/EVManagement";
import LoadProfile from "./pages/LoadProfile";
import Simulation from "./pages/Simulation";
import SimulationHistory from "./pages/SimulationHistory";
import ScenarioLab from "./pages/ScenarioLab";
import BenchmarkAnalysis from "./pages/BenchmarkAnalysis";
import Telemetry from "./pages/Telemetry";
import OperationsCenter from "./pages/OperationsCenter";\nimport LiveCoordination from "./pages/LiveCoordination";
import FeaturePager from "./components/FeaturePager";
import ThemeToggle from "./components/ThemeToggle";

const navigation = [
  { id: "dashboard", label: "Homepage", icon: "◫", hint: "How the site is doing", features: ["Site-wide charging overview","Energy and demand KPIs","Recent optimization activity"] },
  { id: "evs", label: "Vehicle requests", icon: "▣", hint: "Who needs a charge", features: ["Vehicle request management","Charging requirements","Request status overview"] },
  { id: "load", label: "Building demand", icon: "⌁", hint: "Energy use through the day", features: ["Building load profiles","Demand patterns","Load data visualization"] },
  { id: "simulation", label: "Charging plan", icon: "⏵", hint: "Build a coordinated schedule", features: ["Coordinated charging schedules","Optimization constraints","Schedule results"] },
  { id: "history", label: "Saved runs", icon: "◷", hint: "Results from earlier plans", features: ["Saved optimization runs","Result review","Run-to-run comparison"] },
  { id: "scenario-lab", label: "Compare scenarios", icon: "⌘", hint: "See how assumptions change things", features: ["Scenario assumptions","Side-by-side comparisons","Sensitivity exploration"] },
  { id: "benchmark", label: "Benchmarks", icon: "▤", hint: "Compare research methods", features: ["Method comparisons","Performance metrics","Benchmark summaries"] },
  { id: "telemetry", label: "Device readings", icon: "⌁", hint: "Recent meter and device data", features: ["Device and meter readings","Data freshness","Telemetry status"] },
  { id: "operations", label: "System status", icon: "◉", hint: "Connections and service health", features: ["Service health","Connectivity overview","System diagnostics"] },\n  { id: "live-demo", label: "Live coordination", icon: "↻", hint: "Replay an evening coordination scenario", features: ["Weather snapshot","Time-stepped scenario replay","EV arrival visualization"] },
];

function IndiaClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const timer = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(timer); }, []);
  const time = now.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", weekday: "short", day: "2-digit", month: "short" });
  return <span className="header-chip" title="India Standard Time"><span className="font-semibold text-slate-200">{time}</span><span className="text-slate-500">IST · {date}</span></span>;
}

function DashboardApp({ user, theme, onToggleTheme, onProfile, onLogoutRoute }) {
  const [active, setActive] = useState("dashboard");
  const [latestSimulation, setLatestSimulation] = useState(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileNavTriggerRef = useRef(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [paletteIndex, setPaletteIndex] = useState(0);
  const paletteInputRef = useRef(null);
  const filteredNavigation = useMemo(() => navigation.filter((item) =>
    `${item.label} ${item.hint}`.toLowerCase().includes(paletteQuery.trim().toLowerCase())
  ), [paletteQuery]);

  useEffect(() => {
    if (paletteOpen) paletteInputRef.current?.focus();
    else {
      setPaletteQuery("");
      setPaletteIndex(0);
    }
  }, [paletteOpen]);

  useEffect(() => {
    function handleShortcut(event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
        return;
      }
      if (!paletteOpen) return;
      if (event.key === "Escape") {
        event.preventDefault();
        setPaletteOpen(false);
      } else if (event.key === "ArrowDown" && filteredNavigation.length) {
        event.preventDefault();
        setPaletteIndex((current) => (current + 1) % filteredNavigation.length);
      } else if (event.key === "ArrowUp" && filteredNavigation.length) {
        event.preventDefault();
        setPaletteIndex((current) => (current - 1 + filteredNavigation.length) % filteredNavigation.length);
      } else if (event.key === "Enter" && filteredNavigation[paletteIndex]) {
        event.preventDefault();
        selectPage(filteredNavigation[paletteIndex].id);
      }
    }
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [paletteOpen, filteredNavigation, paletteIndex]);

  useEffect(() => {
    if (typeof window.umami?.track === "function") {
      window.umami.track("dashboard_tab", { tab: active });
    }
  }, [active]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
        mobileNavTriggerRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileNavOpen]);

  function selectPage(id, fromMobile = false) {
    setActive(id);
    setMobileNavOpen(false);
    setPaletteOpen(false);
    if (fromMobile) mobileNavTriggerRef.current?.focus();
  }

  const activeNav = navigation.find((item) => item.id === active) || navigation[0];

  return (
    <main className="app-shell min-h-screen">
      <div className="ev-background-motion" aria-hidden="true"><span className="ev-bg-car ev-bg-car-one">🚙</span><span className="ev-bg-car ev-bg-car-two">🚗</span><span className="ev-bg-car ev-bg-car-three">🚘</span><span className="ev-bg-road" /></div>
      <header className="app-header">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-5 px-4 py-5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <BrandLogo className="h-16 w-auto sm:h-20" />
            <span className="brand-wordmark">MegaVolt</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold text-slate-200">EV charging, planned around the whole site</p>
              <p className="mt-1 text-xs text-slate-500">TX-ELE-03 · Electrical Engineering project</p>
            </div>
            <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-slate-300"><span>{user?.username || "Demo access"}</span>{user && <span className="rounded-full bg-cyan-400/10 px-2 py-1 font-bold uppercase tracking-wide text-cyan-200">{user.role}</span>}</div>
            <IndiaClock />
            <div className="ml-auto flex items-center justify-end"><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>
            
            {user && <><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={onProfile}>My profile</button><button type="button" className="secondary-button !px-3 !py-2 text-xs" onClick={onLogoutRoute}>Sign out</button></>}
            <button type="button" onClick={() => setPaletteOpen(true)} className="secondary-button !px-3 !py-2 text-xs" aria-label="Open command palette">⌘K <span className="hidden sm:inline">Quick navigation</span></button>
            <span className="environment-pill"><span className="status-dot" /> Project prototype</span>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1600px] px-4 pb-8 pt-6 sm:px-6 lg:px-8">
        {paletteOpen && <div className="fixed inset-0 z-[70] flex items-start justify-center bg-slate-950/80 px-4 pt-[12vh] backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setPaletteOpen(false); }}>
          <section role="dialog" aria-modal="true" aria-labelledby="command-palette-title" className="w-full max-w-xl overflow-hidden rounded-2xl border border-cyan-300/20 bg-slate-900 shadow-2xl shadow-black/50">
            <div className="border-b border-white/10 p-4">
              <h2 id="command-palette-title" className="mb-3 text-sm font-semibold text-white">Go to a MegaVolt page</h2>
              <input ref={paletteInputRef} autoComplete="off" className="field-input" placeholder="Search pages and tools…" value={paletteQuery} onChange={(event) => { setPaletteQuery(event.target.value); setPaletteIndex(0); }} aria-label="Search navigation" />
              <p className="mt-2 text-[11px] text-slate-500">Use ↑ ↓ to move · Enter to open · Esc to close</p>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {filteredNavigation.length ? filteredNavigation.map((item, index) => <button key={item.id} type="button" onClick={() => selectPage(item.id)} onMouseEnter={() => setPaletteIndex(index)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left ${paletteIndex === index ? "bg-cyan-300/10 text-cyan-100" : "text-slate-300 hover:bg-white/5"}`} aria-selected={paletteIndex === index}>
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/5 text-lg">{item.icon}</span>
                <span className="min-w-0 flex-1"><span className="block text-sm font-semibold">{item.label}</span><span className="block text-xs text-slate-500">{item.hint}</span></span>
                {active === item.id && <span className="text-[10px] font-bold uppercase tracking-wider text-cyan-300">Current</span>}
              </button>) : <p className="px-4 py-8 text-center text-sm text-slate-500">No pages match “{paletteQuery}”.</p>}
            </div>
          </section>
        </div>}
        {user?.role === "viewer" && <div className="mb-5 rounded-xl border border-amber-300/20 bg-amber-300/5 px-4 py-3 text-sm text-amber-100">Read-only access: you can inspect project data, but changes and simulation submissions are restricted.</div>}

        <div className="mb-7 lg:hidden">
          <button
            ref={mobileNavTriggerRef}
            type="button"
            className="mobile-nav-trigger"
            aria-label={`Navigation menu. Current page: ${activeNav.label}`}
            aria-expanded={mobileNavOpen}
            aria-controls="mobile-navigation"
            onClick={() => setMobileNavOpen((open) => !open)}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span aria-hidden="true">{mobileNavOpen ? "▾" : "☰"}</span>
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Menu</span>
            </span>
            <span className="min-w-0 truncate text-sm font-semibold text-cyan-100">{activeNav.label}</span>
            <span aria-hidden="true" className="text-xs text-slate-500">{mobileNavOpen ? "Close" : "Open"}</span>
          </button>
          {mobileNavOpen && (
            <nav id="mobile-navigation" aria-label="Main navigation" className="mobile-nav-grid">
              {navigation.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-label={item.label}
                  aria-current={active === item.id ? "page" : undefined}
                  onClick={() => selectPage(item.id, true)}
                  className={`mobile-nav-item ${active === item.id ? "mobile-nav-item-active" : ""}`}
                >
                  <span className="nav-icon !h-8 !w-8 text-base" aria-hidden="true">{item.icon}</span>
                  <span className="min-w-0 truncate text-sm font-semibold">{item.label}</span>
                </button>
              ))}
            </nav>
          )}
        </div>

        <div className="workspace-layout">
          <nav aria-label="Main navigation" className="nav-shell hidden lg:grid"><div className="px-3 pb-2 pt-1"><p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cyan-300">Workspace</p><p className="mt-1 text-xs text-slate-500">Navigate MegaVolt features</p></div>
            {navigation.map((item) => (
              <button key={item.id} type="button" aria-label={item.label} aria-current={active === item.id ? "page" : undefined} onClick={() => selectPage(item.id)} className={`nav-item ${active === item.id ? "nav-item-active" : ""}`}>
                <span className="nav-icon" aria-hidden="true">{item.icon}</span>
                <span className="min-w-0 text-left"><span className="block truncate text-sm font-semibold">{item.label}</span><span className="mt-0.5 hidden truncate text-[11px] font-normal opacity-65 xl:block">{item.hint}</span></span>
              </button>
            ))}
          </nav>

          <div className="workspace-main">
          <FeaturePager items={navigation} activeIndex={Math.max(0, navigation.findIndex((item) => item.id === active))} label="Quick feature pagination" onNavigate={(id) => selectPage(id)} />
          <div className="page-content">
          {active === "dashboard" && <Dashboard simulation={latestSimulation} onNavigate={setActive} />}
          {active === "evs" && <EVManagement />}
          {active === "load" && <LoadProfile />}
                    {active === "simulation" && <Simulation onResult={setLatestSimulation} />}
          {active === "history" && <SimulationHistory />}
          {active === "scenario-lab" && <ScenarioLab />}
          {active === "benchmark" && <BenchmarkAnalysis />}
          {active === "telemetry" && <Telemetry />}
                    {active === "operations" && <OperationsCenter />}\n                    {active === "live-demo" && <LiveCoordination />}
          </div>

          <FeaturePager items={navigation} activeIndex={Math.max(0, navigation.findIndex((item) => item.id === active))} onNavigate={selectPage} />

        <AIAssistant memoryKey={user?.username || "demo"} />

        <footer className="mt-12 border-t border-white/10 py-6">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>Made to explore EV charging and building demand.</span>
            <span>Schedules are for planning; they don’t operate chargers.</span>
          </div>
        </footer>
          </div>
        </div>
      </div>
    </main>
  );
}


export default function App() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("megavolt-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem("megavolt-theme", theme); } catch { /* Theme still works for this page. */ }
  }, [theme]);
  const toggleTheme = useCallback(() => setTheme((current) => current === "dark" ? "light" : "dark"), []);
  return <DashboardApp user={null} theme={theme} onToggleTheme={toggleTheme} onProfile={() => {}} onLogoutRoute={() => {}} />;
}
