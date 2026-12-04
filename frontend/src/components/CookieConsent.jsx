import { useEffect, useState } from "react";

const STORAGE_KEY = "megavolt-cookie-consent";

function readStoredConsent() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return value && value.essential === true ? value : null;
  } catch {
    return null;
  }
}

export default function CookieConsent() {
  const [consent, setConsent] = useState(readStoredConsent);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [analytics, setAnalytics] = useState(() => Boolean(readStoredConsent()?.analytics));
  const [diagnostics, setDiagnostics] = useState(() => Boolean(readStoredConsent()?.diagnostics));

  useEffect(() => {
    const open = () => setSettingsOpen(true);
    window.addEventListener("megavolt:open-cookie-settings", open);
    return () => window.removeEventListener("megavolt:open-cookie-settings", open);
  }, []);

  useEffect(() => {
    if (!settingsOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") setSettingsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen]);

  function save(next) {
    const value = { essential: true, analytics: Boolean(next.analytics), diagnostics: Boolean(next.diagnostics), updatedAt: new Date().toISOString() };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(value)); } catch { /* Preferences remain active for this visit. */ }
    setConsent(value);
    setAnalytics(value.analytics);
    setDiagnostics(value.diagnostics);
    setSettingsOpen(false);
    window.dispatchEvent(new Event("megavolt:consent-changed"));
  }

  return (
    <>
      {!consent && !settingsOpen && (
        <aside className="cookie-consent-banner" aria-label="Privacy preferences">
          <div>
            <p className="cookie-consent-title">Your privacy choices</p>
            <p className="cookie-consent-copy">Essential browser storage keeps MegaVolt working. Optional analytics and error diagnostics stay off unless you allow them. You can change your choice later.</p>
          </div>
          <div className="cookie-consent-actions">
            <button type="button" className="cookie-button cookie-button-muted" onClick={() => save({ analytics: false, diagnostics: false })}>Reject optional</button>
            <button type="button" className="cookie-button cookie-button-muted" onClick={() => setSettingsOpen(true)}>Customize</button>
            <button type="button" className="cookie-button cookie-button-primary" onClick={() => save({ analytics: true, diagnostics: true })}>Allow optional</button>
          </div>
        </aside>
      )}
      {consent && (
        <button type="button" className="cookie-settings-launcher" onClick={() => setSettingsOpen(true)}>Cookie preferences</button>
      )}
      {settingsOpen && (
        <div className="cookie-settings-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setSettingsOpen(false); }}>
          <section className="cookie-settings-dialog" role="dialog" aria-modal="true" aria-labelledby="cookie-settings-title">
            <p className="landing-kicker">PRIVACY CONTROLS</p>
            <h2 id="cookie-settings-title">Cookie and storage preferences</h2>
            <p>Choose whether MegaVolt may load optional analytics and diagnostics providers. Your choice is stored in this browser.</p>
            <div className="cookie-setting-row">
              <div><strong>Essential storage</strong><small>Required for theme, session and preference functionality.</small></div>
              <input type="checkbox" checked disabled aria-label="Essential storage is always enabled" />
            </div>
            <label className="cookie-setting-row">
              <span><strong>Website analytics</strong><small>Allows Umami to collect aggregate site usage when configured.</small></span>
              <input type="checkbox" checked={analytics} onChange={(event) => setAnalytics(event.target.checked)} />
            </label>
            <label className="cookie-setting-row">
              <span><strong>Error diagnostics</strong><small>Allows Sentry to receive technical error reports when configured.</small></span>
              <input type="checkbox" checked={diagnostics} onChange={(event) => setDiagnostics(event.target.checked)} />
            </label>
            <div className="cookie-consent-actions">
              <button type="button" className="cookie-button cookie-button-muted" onClick={() => save({ analytics: false, diagnostics: false })}>Reject optional</button>
              <button type="button" className="cookie-button cookie-button-muted" onClick={() => save({ analytics, diagnostics })}>Save choices</button>
              <button type="button" className="cookie-button cookie-button-primary" onClick={() => save({ analytics: true, diagnostics: true })}>Allow all optional</button>
            </div>
            <a href="/privacy">Read the Privacy Policy</a>
          </section>
        </div>
      )}
    </>
  );
}
