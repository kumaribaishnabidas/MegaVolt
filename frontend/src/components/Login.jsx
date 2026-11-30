import { useState } from "react";

export default function Login({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await onLogin(username, password);
    } catch (err) {
      setError(err.message || "Unable to sign in.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="app-shell flex min-h-screen items-center justify-center px-4 py-10">
      <section className="panel w-full max-w-md p-7 sm:p-9">
        <div className="mb-7 flex items-center gap-3">
          <div className="brand-mark">ϟ</div>
          <div>
            <p className="text-[10px] font-bold tracking-[0.25em] text-cyan-300">SMART GRID / EV INFRASTRUCTURE</p>
            <h1 className="text-2xl font-bold text-white">Mega<span className="text-cyan-300">Volt</span></h1>
          </div>
        </div>
        <p className="eyebrow">SECURE OPERATOR ACCESS</p>
        <h2 className="section-title mb-2">Sign in to MegaVolt</h2>
        <p className="muted mb-6">Use the account credentials supplied by your system administrator.</p>
        <form onSubmit={submit} className="space-y-4">
          <label className="field-label">Username
            <input className="field-input" autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} required maxLength={120} />
          </label>
          <label className="field-label">Password
            <input className="field-input" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required maxLength={256} />
          </label>
          {error && <p role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 p-3 text-sm text-rose-200">{error}</p>}
          <button className="primary-button w-full" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
        <p className="mt-6 text-xs leading-relaxed text-slate-500">Access is controlled by your assigned role. Viewer accounts are read-only; operators can modify site data; administrators have operator access.</p>
      </section>
    </main>
  );
}
