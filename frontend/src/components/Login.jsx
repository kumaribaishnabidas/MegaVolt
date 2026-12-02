import { useState } from "react";
import BrandLogo from "./BrandLogo";
import GoogleSignInButton from "./GoogleSignInButton";
import PasswordField from "./PasswordField";
import ThemeToggle from "./ThemeToggle";
import EVAnimation from "./EVAnimation";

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
      <EVAnimation />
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

