import { useState } from "react";
import BrandLogo from "./BrandLogo";
import PasswordField from "./PasswordField";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    if (busy) return;

    const cleanUsername = username.trim();
    if (!cleanUsername && !password) {
      setError("Enter your username and password to sign in.");
      return;
    }
    if (!cleanUsername) {
      setError("Enter your username to sign in.");
      return;
    }
    if (!password) {
      setError("Enter your password to sign in.");
      return;
    }

    setError("");
    setBusy(true);
    try {
      await onLogin(cleanUsername, password);
    } catch (err) {
      setError(err.message || "Unable to sign in. Check that the API is running and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell flex min-h-screen items-center justify-center px-4 py-10">
      <section className="panel w-full max-w-md p-7 sm:p-9">
        <div className="mb-7 flex items-center justify-center">
          <BrandLogo className="h-28 w-auto sm:h-32" />
        </div>
        <p className="eyebrow">SECURE OPERATOR ACCESS</p>
        <h2 className="section-title mb-2">Sign in to MegaVolt</h2>
        <p className="muted mb-6">Use the account credentials supplied by your system administrator.</p>
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <label className="field-label" htmlFor="megavolt-username">
            Username
            <input
              id="megavolt-username"
              name="username"
              className="field-input"
              autoComplete="username"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                if (error) setError("");
              }}
              required
              maxLength={120}
              autoFocus
              disabled={busy}
            />
          </label>
          <PasswordField
            label="Password"
            value={password}
            name="password"
            autoComplete="current-password"
            disabled={busy}
            describedBy={error ? "megavolt-login-error" : undefined}
            onChange={(event) => {
              setPassword(event.target.value);
              if (error) setError("");
            }}
          />
          {error && (
            <p
              id="megavolt-login-error"
              role="alert"
              aria-live="assertive"
              className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-200"
            >
              {error}
            </p>
          )}
          <button className="primary-button w-full" type="submit" disabled={busy}>
            {busy ? "Signing in…" : "Sign in"}
          </button>
        </form>
        <p className="mt-6 text-xs leading-relaxed text-slate-500">Access is controlled by your assigned role. Viewer accounts are read-only; operators can modify site data; administrators have operator access.</p>
      </section>
    </main>
  );
}
