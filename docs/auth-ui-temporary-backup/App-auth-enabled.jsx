import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, getRememberedSession, setAuthToken } from "./services/api";
import Login from "./components/Login";
import PublicLanding from "./components/PublicLanding";
import BrandLogo from "./components/BrandLogo";
import Dashboard from "./pages/Dashboard";
import EVManagement from "./pages/EVManagement";
import LoadProfile from "./pages/LoadProfile";
import Simulation from "./pages/Simulation";
import SimulationHistory from "./pages/SimulationHistory";
import ScenarioLab from "./pages/ScenarioLab";
import BenchmarkAnalysis from "./pages/BenchmarkAnalysis";
import Telemetry from "./pages/Telemetry";
import OperationsCenter from "./pages/OperationsCenter";
import AIAssistant from "./components/AIAssistant";
import Forecasting from "./pages/Forecasting";
import AnomalyCenter from "./pages/AnomalyCenter";
import DemoWorkspace from "./pages/DemoWorkspace";
import FeaturePager from "./components/FeaturePager";
import ThemeToggle from "./components/ThemeToggle";
import { LogoutPage, ProfilePage } from "./pages/AccountPages";

const VIEW_PATHS = { landing: "/", login: "/login", signup: "/register", app: "/app", profile: "/profile", logout: "/logout" };

function viewFromLocation() {
  const rawPath = window.location.pathname;
  const path = (rawPath.endsWith("/") && rawPath.length > 1 ? rawPath.slice(0, -1) : rawPath) || "/";
  return Object.entries(VIEW_PATHS).find(([, route]) => route === path)?.[0] || "landing";
}

const navigation = [
  { id: "dashboard", label: "Overview", icon: "◫", hint: "How the site is doing" },
  { id: "evs", label: "Vehicle requests", icon: "▣", hint: "Who needs a charge" },
  { id: "load", label: "Building demand", icon: "⌁", hint: "Energy use through the day" },
  { id: "forecast", label: "Load forecast", icon: "↗", hint: "What demand may look like" },
  { id: "simulation", label: "Charging plan", icon: "⏵", hint: "Build a coordinated schedule" },
  { id: "history", label: "Saved runs", icon: "◷", hint: "Results from earlier plans" },
  { id: "scenario-lab", label: "Compare scenarios", icon: "⌘", hint: "See how assumptions change things" },
  { id: "benchmark", label: "Benchmarks", icon: "▤", hint: "Compare research methods" },
  { id: "telemetry", label: "Device readings", icon: "⌁", hint: "Recent meter and device data" },
  { id: "anomalies", label: "Anomaly review", icon: "⚑", hint: "Readings that may need a look" },
  { id: "operations", label: "System status", icon: "◉", hint: "Connections and service health" },
];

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
            <ThemeToggle theme={theme} onToggle={onToggleTheme} />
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
          <nav aria-label="Main navigation" className="nav-shell hidden lg:grid">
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
          {active === "forecast" && <Forecasting />}
          {active === "simulation" && <Simulation onResult={setLatestSimulation} />}
          {active === "history" && <SimulationHistory />}
          {active === "scenario-lab" && <ScenarioLab />}
          {active === "benchmark" && <BenchmarkAnalysis />}
          {active === "telemetry" && <Telemetry />}
          {active === "anomalies" && <AnomalyCenter />}
          {active === "operations" && <OperationsCenter />}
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
  const [checking, setChecking] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [googleAuth, setGoogleAuth] = useState({ enabled: false, clientId: null });
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [demoEnabled, setDemoEnabled] = useState(false);
  const [user, setUser] = useState(null);
  const [configError, setConfigError] = useState("");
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
          navigateView("app", true);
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
    const result = await api.post("/api/auth/demo", {});
    if (!result?.access_token || !result.user) {
      throw new Error("The demo session couldn’t start. Please try again.");
    }
    setAuthToken(result.access_token, {
      remember: false,
      user: result.user,
      expiresIn: result.expires_in,
    });
    setUser(result.user);
    navigateView("app");
  }

  function signOut() {
    setAuthToken(null);
    setUser(null);
    navigateView("login");
  }

  if (checking) return <main className="flex min-h-screen items-center justify-center text-sm text-slate-400">Connecting to MegaVolt…</main>;
  if (configError) return <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center text-sm text-rose-200"><p role="alert">{configError}</p><button type="button" className="secondary-button" onClick={() => setConnectionAttempt((attempt) => attempt + 1)}>Retry connection</button></main>;
  const showAuth = ["login", "signup"].includes(entryView) || (authRequired && !user && ["app", "profile", "logout"].includes(entryView));
  if (showAuth) return <Login key={entryView} initialMode={entryView === "signup" ? "register" : "login"} onModeChange={(mode) => navigateView(mode === "register" ? "signup" : "login")} onLogin={signIn} onRegister={registerAccount} onDemoLogin={signInAsDemo} demoEnabled={demoEnabled} registrationEnabled={registrationEnabled} googleAuth={googleAuth} onGoogleLogin={signInWithGoogle} onBack={() => navigateView("landing")} theme={theme} onToggleTheme={toggleTheme} />;
  if (entryView === "profile" && user) return <ProfilePage user={user} theme={theme} onToggleTheme={toggleTheme} onBack={() => navigateView("app")} onSignOut={() => navigateView("logout")} />;
  if (entryView === "logout" && user) return <LogoutPage theme={theme} onToggleTheme={toggleTheme} onCancel={() => navigateView("app")} onConfirm={signOut} />;
  if (!user && entryView === "landing") return <><PublicLanding onLogin={() => navigateView("login")} onSignUp={() => navigateView("signup")} onExplore={() => navigateView(authRequired ? "login" : "app")} theme={theme} onToggleTheme={toggleTheme} /><AIAssistant requiresAuth={authRequired} onSignIn={() => navigateView("login")} /></>;
  if (user?.demo_mode) return <DemoWorkspace user={user} onUserChange={setUser} onProfile={() => navigateView("profile")} onLogout={() => navigateView("logout")} theme={theme} onToggleTheme={toggleTheme} />;
  return <DashboardApp user={authRequired ? user : null} theme={theme} onToggleTheme={toggleTheme} onProfile={() => navigateView("profile")} onLogoutRoute={() => navigateView("logout")} />;
}



/* Preserved Login component: frontend/src/components/Login.jsx */
import { useState } from "react";
import BrandLogo from "./BrandLogo";
import GoogleSignInButton from "./GoogleSignInButton";
import PasswordField from "./PasswordField";
import ThemeToggle from "./ThemeToggle";

function passwordIssues(password) {
  const issues = [];
  if (password.length < 8) issues.push("at least 8 characters");
  if (!/[A-Z]/.test(password)) issues.push("one uppercase letter");
  if (!/[a-z]/.test(password)) issues.push("one lowercase letter");
  if (!/\d/.test(password)) issues.push("one number");
  return issues;
}

export default function Login({ onLogin, onRegister, onDemoLogin, demoEnabled = false, registrationEnabled = false, googleAuth, onGoogleLogin, onBack, onModeChange, theme = "dark", onToggleTheme, initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const googleEnabled = Boolean(googleAuth?.enabled && googleAuth?.clientId);
  const canRegister = Boolean(registrationEnabled && !googleEnabled);
  const isRegistration = mode === "register";
  const authBusy = busy || googleBusy || demoBusy;

  function clearMessages() {
    setError("");
    setNotice("");
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    onModeChange?.(nextMode);
    setPassword("");
    setConfirmPassword("");
    clearMessages();
  }

  async function submitLogin(event) {
    event.preventDefault();
    if (authBusy) return;
    const clean = username.trim();
    if (!clean || !password) {
      setError(!clean && !password ? "Enter your username and password to sign in." : !clean ? "Enter your username to sign in." : "Enter your password to sign in.");
      return;
    }
    clearMessages();
    setBusy(true);
    try {
      await onLogin(clean, password, rememberMe);
    } catch (err) {
      setError(err.message || "Unable to sign in. Check your details and try again.");
    } finally {
      setBusy(false);
    }
  }

  async function submitGoogleCredential(credential) {
    if (authBusy) return;
    clearMessages();
    setGoogleBusy(true);
    try {
      await onGoogleLogin(credential, rememberMe);
    } catch (err) {
      setError(err.message || "Google sign-in couldn’t finish. Please try again.");
    } finally {
      setGoogleBusy(false);
    }
  }

  async function startDemoSession() {
    if (authBusy) return;
    clearMessages();
    setDemoBusy(true);
    try {
      await onDemoLogin();
    } catch (err) {
      setError(err.message || "The demo session couldn’t start. Please try again.");
    } finally {
      setDemoBusy(false);
    }
  }

  async function submitRegistration(event) {
    event.preventDefault();
    if (authBusy) return;
    const clean = username.trim();
    const issues = passwordIssues(password);
    if (!clean || !password || !confirmPassword) {
      setError("Add your email, password and password confirmation to continue.");
      return;
    }
    if (issues.length) {
      setError(`Password must include ${issues.join(", ")}.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Those passwords don’t match.");
      return;
    }
    clearMessages();
    setBusy(true);
    try {
      await onRegister(clean.toLowerCase(), password);
    } catch (err) {
      setError(err.message || "We couldn’t create your account. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-layout" aria-label="MegaVolt sign in">
        <aside className="auth-visual">
          <button className="auth-back" type="button" onClick={onBack} disabled={authBusy}>← Back to MegaVolt</button>
          <BrandLogo className="auth-logo" />
          <p className="landing-kicker">EV CHARGING, MADE CLEARER</p>
          <h1>{isRegistration ? "Make the next charging decision visible." : "See how the pieces fit together."}</h1>
          <p>Explore charging requests, building demand and coordinated schedules in one place.</p>
          <div className="auth-visual-stat"><span>TX-ELE-03</span><span>Electrical Engineering</span></div>
        </aside>
        <section className="auth-form-panel">
          <div className="auth-panel-tools"><ThemeToggle theme={theme} onToggle={onToggleTheme} /></div>
          {!googleEnabled && <div className="auth-mode-switch" role="tablist" aria-label="Sign-in options">
            <button type="button" role="tab" aria-selected={!isRegistration} className={!isRegistration ? "active" : ""} onClick={() => switchMode("login")} disabled={authBusy}>Sign in</button>
            {canRegister && <button type="button" role="tab" aria-selected={isRegistration} className={isRegistration ? "active" : ""} onClick={() => switchMode("register")} disabled={authBusy}>Create account</button>}
          </div>}
          <p className="landing-kicker">{isRegistration ? "PROJECT ACCESS" : "MEGAVOLT WORKSPACE"}</p>
          <h2>{isRegistration ? "Create your account." : "Welcome back."}</h2>
          <p className="auth-subtitle">{googleEnabled ? "Continue with your approved Google account." : isRegistration ? "Choose a username and password to create a view-only account." : "Sign in with the details shared by your project administrator."}</p>
          {isRegistration && !canRegister && <div role="status" className="auth-notice"><p>Account creation isn’t enabled on this deployment. If you already have access, sign in with your approved account.</p><button type="button" onClick={() => switchMode("login")}>Back to sign in</button></div>}
          {googleEnabled && !isRegistration && <div className="google-login-card" aria-busy={googleBusy}>
            <GoogleSignInButton clientId={googleAuth.clientId} onCredential={submitGoogleCredential} disabled={authBusy} />
            <label className="remember-me"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} disabled={authBusy} /><span><strong>Remember me on this device</strong><small>Keeps you signed in for up to 8 hours. MegaVolt saves a session token, not your Google password.</small></span></label>
          </div>}
          {(!isRegistration || canRegister) && <form onSubmit={isRegistration ? submitRegistration : submitLogin} className="auth-form" aria-busy={authBusy}>
            {!googleEnabled && <>
              <label className="field-label" htmlFor="megavolt-username">{isRegistration ? "Choose a username" : "Email or username"}<input id="megavolt-username" name="username" type="text" className="field-input" autoComplete="username" value={username} onChange={(event) => { setUsername(event.target.value); clearMessages(); }} required maxLength={120} autoFocus disabled={authBusy} /></label>
              <PasswordField label="Password" value={password} name="password" autoComplete={isRegistration ? "new-password" : "current-password"} disabled={authBusy} describedBy={error ? "megavolt-auth-error" : undefined} onChange={(event) => { setPassword(event.target.value); clearMessages(); }} />
              {!isRegistration && <label className="remember-me"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} disabled={authBusy} /><span><strong>Remember me on this device</strong><small>Keeps you signed in for up to 8 hours. MegaVolt saves a session token, not your password.</small></span></label>}
              {isRegistration && <PasswordField label="Confirm password" value={confirmPassword} name="confirm-password" autoComplete="new-password" disabled={authBusy} onChange={(event) => { setConfirmPassword(event.target.value); clearMessages(); }} />}
              {isRegistration && <p className="auth-password-hint">Use 8+ characters with uppercase, lowercase and a number.</p>}
            </>}
            {error && <p id="megavolt-auth-error" role="alert" aria-live="assertive" className="auth-error">{error}</p>}
            {notice && <p role="status" className="auth-notice">{notice}</p>}
            {!googleEnabled && <button className="landing-button auth-submit" type="submit" disabled={authBusy}>{isRegistration ? busy ? "Creating account…" : "Create account →" : busy ? "Signing in…" : "Sign in →"}</button>}
          </form>}
          {demoEnabled && !isRegistration && <section className="demo-login-card" aria-labelledby="demo-access-title" aria-busy={demoBusy}>
            <div className="demo-login-heading">
              <span className="demo-access-icon" aria-hidden="true">↗</span>
              <div><span className="demo-login-eyebrow">ISOLATED JUDGE DEMO</span><h3 id="demo-access-title">Explore the synthetic workspace</h3></div>
              <span className="demo-readonly-badge">SANDBOXED</span>
            </div>
            <p className="demo-login-description">Open a seeded practice workspace without a personal account. Demo sites and records are isolated from production data and do not control real equipment.</p>
            <ul className="demo-login-details">
              <li>Starts in the read-only EV Owner role; switch to one of five seeded roles from the dashboard</li>
              <li>Switch between apartment and IT park synthetic sites</li>
              <li>Session is kept only in this tab; a refresh signs you out</li>
            </ul>
            <button className="secondary-button auth-demo-submit" type="button" onClick={startDemoSession} disabled={authBusy}>{demoBusy ? "Opening demo…" : "Explore Demo →"}</button>
          </section>}
          {!googleEnabled && canRegister && <p className="auth-switch-copy">{isRegistration ? "Already have an account?" : "New to the project?"} <button type="button" onClick={() => switchMode(isRegistration ? "login" : "register")} disabled={authBusy}>{isRegistration ? "Back to sign in" : "Create an account"}</button></p>}
          <p className="auth-role-note">New accounts start with view-only access. Ask the project team if you need permission to change shared scenarios.</p>
        </section>
      </section>
    </main>
  );
}

