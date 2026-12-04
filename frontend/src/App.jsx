import { useState, useRef, useMemo, useEffect, useCallback, lazy, Suspense } from "react";
import AIAssistant from "./components/AIAssistant";
import BrandLogo from "./components/BrandLogo";










import FeaturePager from "./components/FeaturePager";
import ThemeToggle from "./components/ThemeToggle";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const EVManagement = lazy(() => import("./pages/EVManagement"));
const LoadProfile = lazy(() => import("./pages/LoadProfile"));
const Simulation = lazy(() => import("./pages/Simulation"));
const SimulationHistory = lazy(() => import("./pages/SimulationHistory"));
const ScenarioLab = lazy(() => import("./pages/ScenarioLab"));
const BenchmarkAnalysis = lazy(() => import("./pages/BenchmarkAnalysis"));
const Telemetry = lazy(() => import("./pages/Telemetry"));
const OperationsCenter = lazy(() => import("./pages/OperationsCenter"));
const LiveCoordination = lazy(() => import("./pages/LiveCoordination"));

const navigation = [
  { id: "dashboard", label: "Homepage", icon: "01", hint: "How the site is doing", features: ["Site-wide charging overview","Energy and demand KPIs","Recent optimization activity"] },
  { id: "evs", label: "Vehicle requests", icon: "02", hint: "Who needs a charge", features: ["Vehicle request management","Charging requirements","Request status overview"] },
  { id: "load", label: "Building demand", icon: "03", hint: "Energy use through the day", features: ["Building load profiles","Demand patterns","Load data visualization"] },
  { id: "simulation", label: "Charging plan", icon: "04", hint: "Build a coordinated schedule", features: ["Coordinated charging schedules","Optimization constraints","Schedule results"] },
  { id: "history", label: "Saved runs", icon: "05", hint: "Results from earlier plans", features: ["Saved optimization runs","Result review","Run-to-run comparison"] },
  { id: "scenario-lab", label: "Compare scenarios", icon: "06", hint: "See how assumptions change things", features: ["Scenario assumptions","Side-by-side comparisons","Sensitivity exploration"] },
  { id: "benchmark", label: "Benchmarks", icon: "07", hint: "Compare research methods", features: ["Method comparisons","Performance metrics","Benchmark summaries"] },
  { id: "telemetry", label: "Device readings", icon: "08", hint: "Recent meter and device data", features: ["Device and meter readings","Data freshness","Telemetry status"] },
  { id: "operations", label: "System status", icon: "09", hint: "Connections and service health", features: ["Service health","Connectivity overview","System diagnostics"] },
  { id: "live-demo", label: "Live coordination", icon: "10", hint: "Replay an evening coordination scenario", features: ["Weather snapshot","Time-stepped scenario replay","EV arrival visualization"] },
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
    try {
      const consent = JSON.parse(localStorage.getItem("megavolt-cookie-consent") || "null");
      const doNotTrack = navigator.doNotTrack === "1" || navigator.doNotTrack === "yes" || navigator.globalPrivacyControl === true;
      if (consent?.analytics && !doNotTrack && typeof window.umami?.track === "function") window.umami.track("dashboard_tab", { tab: active });
    } catch { /* Analytics remains disabled if preferences cannot be read. */ }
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
      <div className="ev-background-motion" aria-hidden="true"><span className="ev-bg-car ev-bg-car-one"><svg className="ev-bg-car-illustration" viewBox="0 0 360 150" role="presentation" focusable="false"><path d="M44 91 62 58c5-10 14-16 26-18l42-7 34-27c8-6 18-9 29-9h47c15 0 28 7 37 19l27 36 20 8c12 4 20 15 20 28v18H34V99c0-4 4-8 10-8Z" fill="currentColor" opacity=".92"/><path d="m139 43 29-23c7-5 15-8 24-8h45c11 0 20 5 27 14l23 31H127Z" fill="var(--bg-surface)" opacity=".76"/><path d="M35 93h288v24H35z" fill="currentColor"/><circle cx="99" cy="119" r="22" fill="var(--bg-surface)"/><circle cx="99" cy="119" r="10" fill="var(--accent-secondary)"/><circle cx="276" cy="119" r="22" fill="var(--bg-surface)"/><circle cx="276" cy="119" r="10" fill="var(--accent-secondary)"/><path d="M48 91h25m245 0h14" stroke="var(--accent-secondary)" strokeWidth="7" strokeLinecap="round"/></svg></span><span className="ev-bg-road" /></div>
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
            <button type="button" onClick={() => setPaletteOpen(true)} className="secondary-button !px-3 !py-2 text-xs" >⌘K <span className="hidden sm:inline">Quick navigation</span></button>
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
              <span aria-hidden="true" className="mobile-nav-index">{mobileNavOpen ? "CLOSE" : "MENU"}</span>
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
          <Suspense fallback={<div className="panel p-6" role="status" aria-live="polite"><span className="skeleton-bar mb-3 h-3 w-36" /><span className="skeleton-bar mb-5 h-7 w-64" /><span className="muted">Loading this section…</span></div>}>
          <div className="page-content">
          {active === "dashboard" && <Dashboard simulation={latestSimulation} onNavigate={setActive} />}
          {active === "evs" && <EVManagement />}
          {active === "load" && <LoadProfile />}
                    {active === "simulation" && <Simulation onResult={setLatestSimulation} />}
          {active === "history" && <SimulationHistory />}
          {active === "scenario-lab" && <ScenarioLab />}
          {active === "benchmark" && <BenchmarkAnalysis />}
          {active === "telemetry" && <Telemetry />}
                    {active === "operations" && <OperationsCenter />}
                    {active === "live-demo" && <LiveCoordination />}
          </div>

          </Suspense>

          <FeaturePager items={navigation} activeIndex={Math.max(0, navigation.findIndex((item) => item.id === active))} onNavigate={selectPage} />

        <AIAssistant memoryKey="site-wide" />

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



import { api, getRememberedSession, setAuthToken } from "./services/api";
import Login from "./components/Login";
import PublicLanding from "./components/PublicLanding";
import LegalDocument from "./components/LegalDocument";
import NotFoundPage from "./components/NotFoundPage";
import CookieConsent from "./components/CookieConsent";
import DemoWorkspace from "./pages/DemoWorkspace";
import { LogoutPage, ProfilePage } from "./pages/AccountPages";
const VIEW_PATHS = { landing: "/", login: "/login", signup: "/register", app: "/app", profile: "/profile", logout: "/logout", privacy: "/privacy", terms: "/terms" };
function viewFromLocation() { const rawPath = window.location.pathname; const path = (rawPath.endsWith("/") && rawPath.length > 1 ? rawPath.slice(0, -1) : rawPath) || "/"; return Object.entries(VIEW_PATHS).find(([, route]) => route === path)?.[0] || "notFound"; }
function AuthenticatedApp() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem("megavolt-theme") === "light" ? "light" : "dark"; }
    catch { return "dark"; }
  });
  const [checking, setChecking] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [googleAuth, setGoogleAuth] = useState({ enabled: false, clientId: null });
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [user, setUser] = useState(null);
  const [configError, setConfigError] = useState("");
  const [demoError, setDemoError] = useState("");
  const [entryView, setEntryView] = useState(viewFromLocation);
  const [connectionAttempt, setConnectionAttempt] = useState(0);

  const navigateView = useCallback((view, replace = false) => {
    const path = VIEW_PATHS[view] || VIEW_PATHS.landing;
    if (window.location.pathname !== path) window.history[replace ? "replaceState" : "pushState"]({ view }, "", path);
    setEntryView(view);
  }, []);

  useEffect(() => {
    const handlePopState = () => setEntryView(viewFromLocation());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try { localStorage.setItem("megavolt-theme", theme); } catch { /* Theme still works for this page. */ }
  }, [theme]);

  const toggleTheme = useCallback(() => setTheme((current) => current === "dark" ? "light" : "dark"), []);

  useEffect(() => {
    const pages = {
      landing: ["MegaVolt | EV Charging Coordination", "Explore software-based EV charging coordination, load optimization and simulation with MegaVolt."],
      privacy: ["Privacy Policy | MegaVolt", "Learn what information MegaVolt's academic software prototype handles and how optional analytics preferences work."],
      terms: ["Terms of Service | MegaVolt", "Read the terms and limitations for using the MegaVolt EV charging coordination software prototype."],
      app: ["Workspace | MegaVolt", "Explore EV charging coordination, simulation and site demand analytics."],
      login: ["Sign in | MegaVolt", "Sign in to the MegaVolt EV charging coordination prototype."],
      signup: ["Register | MegaVolt", "Registration for the MegaVolt EV charging coordination prototype."],
      profile: ["Account | MegaVolt", "Manage your MegaVolt prototype account."],
      logout: ["Sign out | MegaVolt", "Sign out of your MegaVolt prototype session."],
    };
    const privatePages = ["app", "login", "signup", "profile", "logout", "notFound"];
    const [title, description] = pages[entryView] || ["Page not found | MegaVolt", "The requested MegaVolt page could not be found."];
    document.title = title;
    const setMeta = (selector, attributes) => {
      let element = document.head.querySelector(selector);
      if (!element) {
        element = document.createElement("meta");
        document.head.appendChild(element);
      }
      Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value));
    };
    setMeta('meta[name="description"]', { name: "description", content: description });
    setMeta('meta[name="robots"]', { name: "robots", content: privatePages.includes(entryView) ? "noindex, nofollow" : "index, follow" });
    setMeta('meta[property="og:title"]', { property: "og:title", content: title });
    setMeta('meta[property="og:description"]', { property: "og:description", content: description });
    setMeta('meta[property="og:url"]', { property: "og:url", content: `https://megavolt-web.onrender.com${VIEW_PATHS[entryView] || window.location.pathname}` });
    setMeta('meta[name="twitter:title"]', { name: "twitter:title", content: title });
    setMeta('meta[name="twitter:description"]', { name: "twitter:description", content: description });
    let canonical = document.head.querySelector('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = `https://megavolt-web.onrender.com${VIEW_PATHS[entryView] || window.location.pathname}`;
  }, [entryView]);

  useEffect(() => {
    let active = true;
    const rememberedSession = getRememberedSession();
    setChecking(true);
    setConfigError("");
    api.get("/api/auth/config").then(async (config) => {
      if (!active) return;
      setAuthRequired(Boolean(config.enabled));
      setGoogleAuth({ enabled: Boolean(config.google_enabled), clientId: config.google_client_id || null });
      setRegistrationEnabled(Boolean(config.registration_enabled));
      setDemoEnabled(Boolean(config.demo_enabled));
      if (!config.enabled) {
        setAuthToken(null);
        return;
      }
      if (!rememberedSession) return;
      try {
        const session = await api.get("/api/auth/me");
        if (!active) return;
        if (session.user) {
          setUser(session.user);
          if (["/", "/login", "/register"].includes(window.location.pathname)) navigateView("app", true);
        } else {
          setAuthToken(null);
        }
      } catch {
        if (active) setAuthToken(null);
      }
    }).catch((error) => {
      if (!active) return;
      setConfigError(error.message);
    }).finally(() => {
      if (active) setChecking(false);
    });
    return () => { active = false; };
  }, [connectionAttempt, navigateView]);

  async function signIn(username, password, rememberMe) {
    const result = await api.post("/api/auth/login", { username, password });
    if (!result?.access_token || !result.user) {
      throw new Error("Authentication is not enabled or the server did not issue a session.");
    }
    setAuthToken(result.access_token, {
      remember: rememberMe,
      user: result.user,
      expiresIn: result.expires_in,
    });
    setUser(result.user);
    navigateView("app");
  }

  async function signInWithGoogle(credential, rememberMe) {
    const result = await api.post("/api/auth/google", { credential });
    if (!result?.access_token || !result.user) {
      throw new Error("Google sign-in couldn’t finish. Please try again.");
    }
    setAuthToken(result.access_token, {
      remember: rememberMe,
      user: result.user,
      expiresIn: result.expires_in,
    });
    setUser(result.user);
    navigateView("app");
  }

  async function registerAccount(username, password) {
    const result = await api.post("/api/auth/register", { username, password });
    if (!result?.access_token || !result.user) {
      throw new Error("MegaVolt couldn’t create your account. Please try again.");
    }
    setAuthToken(result.access_token, {
      remember: false,
      user: result.user,
      expiresIn: result.expires_in,
    });
    setUser(result.user);
    navigateView("app");
  }

  async function signInAsDemo() {
    setDemoError("");
    try {
      const result = await api.post("/api/auth/demo", {});
      if (!result?.access_token || !result.user) {
        throw new Error("The demo session could not start. Please try again.");
      }
      setAuthToken(result.access_token, {
        remember: false,
        user: result.user,
        expiresIn: result.expires_in,
      });
      setUser(result.user);
      navigateView("app");
    } catch (error) {
      setDemoError(error.message || "The demo session could not start. Please try again.");
    }
  }

    function signOut() {
    setAuthToken(null);
    setUser(null);
    navigateView("login");
  }

  if (checking && !["landing", "privacy", "terms", "notFound"].includes(entryView)) return <main className="flex min-h-screen items-center justify-center px-6 text-sm text-slate-500"><div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"><span className="skeleton-bar mb-4 h-3 w-28" /><p className="font-semibold text-slate-800">Reconnecting to your workspace</p><p className="mt-2 text-slate-500">Your public homepage stays available while the service wakes up.</p></div></main>;
  if (configError && !["landing", "privacy", "terms", "notFound"].includes(entryView)) return <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-sm text-rose-700"><p role="alert">{configError}</p><button type="button" className="secondary-button" onClick={() => setConnectionAttempt((attempt) => attempt + 1)}>Retry connection</button></main>;
  const showAuth = ["login", "signup"].includes(entryView) || (authRequired && !user && ["app", "profile", "logout"].includes(entryView));
  if (showAuth) return <Login key={entryView} initialMode={entryView === "signup" ? "register" : "login"} onModeChange={(mode) => navigateView(mode === "register" ? "signup" : "login")} onLogin={signIn} onRegister={registerAccount} onDemoLogin={signInAsDemo} demoEnabled={demoEnabled} registrationEnabled={registrationEnabled} googleAuth={googleAuth} onGoogleLogin={signInWithGoogle} onBack={() => navigateView("landing")} theme={theme} onToggleTheme={toggleTheme} />;
  if (entryView === "privacy" || entryView === "terms") return <LegalDocument page={entryView} onBack={() => navigateView("landing")} theme={theme} onToggleTheme={toggleTheme} />;
  if (entryView === "notFound") return <NotFoundPage onHome={() => navigateView("landing")} theme={theme} onToggleTheme={toggleTheme} />;
  if (entryView === "profile" && user) return <ProfilePage user={user} theme={theme} onToggleTheme={toggleTheme} onBack={() => navigateView("app")} onSignOut={() => navigateView("logout")} />;
  if (entryView === "logout" && user) return <LogoutPage theme={theme} onToggleTheme={toggleTheme} onCancel={() => navigateView("app")} onConfirm={signOut} />;
  if (!user && entryView === "landing") return <><PublicLanding onLogin={() => navigateView("login")} onSignUp={() => navigateView("signup")} onExplore={signInAsDemo} onNavigate={navigateView} demoError={demoError} theme={theme} onToggleTheme={toggleTheme} /><AIAssistant memoryKey="site-wide" /></>;
  if (user?.demo_mode) return <DemoWorkspace user={user} onUserChange={setUser} onProfile={() => navigateView("profile")} onLogout={() => navigateView("logout")} theme={theme} onToggleTheme={toggleTheme} />;
  return <DashboardApp user={authRequired ? user : null} theme={theme} onToggleTheme={toggleTheme} onProfile={() => navigateView("profile")} onLogoutRoute={() => navigateView("logout")} />;
}




function MegaVoltApp() {
  return <><AuthenticatedApp /><CookieConsent /></>;
}

export default MegaVoltApp;
