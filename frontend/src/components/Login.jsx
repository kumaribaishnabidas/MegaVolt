import { useState } from "react";
import BrandLogo from "./BrandLogo";
import PasswordField from "./PasswordField";

function passwordIssues(password) {
  const issues = [];
  if (password.length < 8) issues.push("at least 8 characters");
  if (!/[A-Z]/.test(password)) issues.push("one uppercase letter");
  if (!/[a-z]/.test(password)) issues.push("one lowercase letter");
  if (!/\d/.test(password)) issues.push("one number");
  return issues;
}

export default function Login({ onLogin, onBack }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const isRegistration = mode === "register";

  function clearMessages() {
    setError("");
    setNotice("");
  }

  function switchMode(nextMode) {
    setMode(nextMode);
    setPassword("");
    setConfirmPassword("");
    clearMessages();
  }

  async function submitLogin(event) {
    event.preventDefault();
    if (busy) return;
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
      setError(err.message || "Unable to sign in. Check your credentials and try again.");
    } finally {
      setBusy(false);
    }
  }

  function submitRegistration(event) {
    event.preventDefault();
    if (busy) return;
    const clean = username.trim();
    const issues = passwordIssues(password);
    if (!clean || !password || !confirmPassword) {
      setError("Complete your email, password and confirmation to continue.");
      return;
    }
    if (issues.length) {
      setError(`Password must include ${issues.join(", ")}.`);
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setError("");
    setNotice("Self-service registration is not enabled for this software prototype. Please request an account from the MegaVolt project administrator.");
  }

  return (
    <main className="auth-page">
      <section className="auth-layout" aria-label="MegaVolt authentication">
        <aside className="auth-visual">
          <button className="auth-back" type="button" onClick={onBack}>← Back to MegaVolt</button>
          <BrandLogo className="auth-logo" />
          <p className="landing-kicker">SMART GRID + EV INFRASTRUCTURE</p>
          <h1>{isRegistration ? "Make the next charging decision visible." : "Smarter coordination for a changing energy landscape."}</h1>
          <p>Explore the MegaVolt software prototype for capacity-aware EV charging coordination in residential apartments and IT Park campuses.</p>
          <div className="auth-visual-stat"><span>TX-ELE-03</span><span>Electrical Engineering</span></div>
        </aside>
        <section className="auth-form-panel">
          <div className="auth-mode-switch" role="tablist" aria-label="Authentication mode">
            <button type="button" role="tab" aria-selected={!isRegistration} className={!isRegistration ? "active" : ""} onClick={() => switchMode("login")}>Login</button>
            <button type="button" role="tab" aria-selected={isRegistration} className={isRegistration ? "active" : ""} onClick={() => switchMode("register")}>Sign up</button>
          </div>
          <p className="landing-kicker">{isRegistration ? "PROJECT ACCESS REQUEST" : "SECURE OPERATOR ACCESS"}</p>
          <h2>{isRegistration ? "Create an account." : "Welcome back."}</h2>
          <p className="auth-subtitle">{isRegistration ? "Request access to the MegaVolt simulation workspace." : "Sign in with credentials supplied by your system administrator."}</p>
          <form onSubmit={isRegistration ? submitRegistration : submitLogin} className="auth-form" aria-busy={busy}>
            <label className="field-label" htmlFor="megavolt-username">Email or username<input id="megavolt-username" name="username" className="field-input" autoComplete="username" value={username} onChange={(event) => { setUsername(event.target.value); clearMessages(); }} required maxLength={120} autoFocus disabled={busy} /></label>
            <PasswordField label="Password" value={password} name="password" autoComplete={isRegistration ? "new-password" : "current-password"} disabled={busy} describedBy={error ? "megavolt-auth-error" : undefined} onChange={(event) => { setPassword(event.target.value); clearMessages(); }} />
            {!isRegistration && <label className="remember-me"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} disabled={busy} /><span><strong>Remember me on this device</strong><small>Keeps you signed in for up to 8 hours. MegaVolt stores a sign-in token, not your password.</small></span></label>}
            {isRegistration && <PasswordField label="Confirm password" value={confirmPassword} name="confirm-password" autoComplete="new-password" disabled={busy} onChange={(event) => { setConfirmPassword(event.target.value); clearMessages(); }} />}
            {isRegistration && <p className="auth-password-hint">Use 8+ characters with uppercase, lowercase and a number.</p>}
            {error && <p id="megavolt-auth-error" role="alert" aria-live="assertive" className="auth-error">{error}</p>}
            {notice && <p role="status" className="auth-notice">{notice}</p>}
            <button className="landing-button auth-submit" type="submit" disabled={busy}>{isRegistration ? "Request account access →" : busy ? "Signing in…" : "Sign in securely →"}</button>
          </form>
          <p className="auth-switch-copy">{isRegistration ? "Already have access?" : "Need an account?"} <button type="button" onClick={() => switchMode(isRegistration ? "login" : "register")}>{isRegistration ? "Return to login" : "Open sign up"}</button></p>
          <p className="auth-role-note">Viewer accounts are read-only. Operator and administrator permissions are enforced by the backend.</p>
        </section>
      </section>
    </main>
  );
}
