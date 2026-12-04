import React from "react";
import * as Sentry from "@sentry/react";
import {createRoot} from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
const umamiScriptUrl = import.meta.env.VITE_UMAMI_SCRIPT_URL;
const umamiWebsiteId = import.meta.env.VITE_UMAMI_WEBSITE_ID;
const CONSENT_KEY = "megavolt-cookie-consent";
const privacySignal = navigator.doNotTrack === "1" || navigator.doNotTrack === "yes" || window.doNotTrack === "1" || navigator.globalPrivacyControl === true;
let sentryStarted = false;

function readConsent() {
  try {
    const value = JSON.parse(localStorage.getItem(CONSENT_KEY) || "null");
    return value && value.essential === true ? value : null;
  } catch {
    return null;
  }
}

function syncOptionalServices() {
  const consent = readConsent();
  if (!consent || privacySignal) {
    if (sentryStarted) {
      Sentry.close(0);
      sentryStarted = false;
    }
    return;
  }
  if (consent.analytics && umamiScriptUrl && umamiWebsiteId) {
    try {
      const parsedUrl = new URL(umamiScriptUrl);
      if (parsedUrl.protocol === "https:" && !document.querySelector('script[data-megavolt-umami="true"]')) {
        const script = document.createElement("script");
        script.defer = true;
        script.src = parsedUrl.toString();
        script.dataset.websiteId = umamiWebsiteId;
        script.dataset.autoTrack = "false";
        script.dataset.doNotTrack = "true";
        script.dataset.megavoltUmami = "true";
        document.head.appendChild(script);
      }
    } catch {
      // Invalid or non-HTTPS analytics URLs are ignored; analytics never block the app.
    }
  }
  if (consent.diagnostics && sentryDsn && !sentryStarted) {
    Sentry.init({ dsn: sentryDsn, environment: import.meta.env.MODE, tracesSampleRate: 0, sendDefaultPii: false });
    sentryStarted = true;
  } else if (!consent.diagnostics && sentryStarted) {
    Sentry.close(0);
    sentryStarted = false;
  }
}

window.addEventListener("megavolt:consent-changed", syncOptionalServices);
window.addEventListener("storage", (event) => {
  if (event.key === CONSENT_KEY) syncOptionalServices();
});
syncOptionalServices();

function ErrorFallback({ resetError }) {
  return (
    <main role="alert" className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-6 text-center text-slate-100">
      <h1 className="text-2xl font-bold">MegaVolt encountered an unexpected error</h1>
      <p className="text-sm text-slate-400">The error has been reported when monitoring is configured. You can try loading the application again.</p>
      <button className="primary-button" onClick={resetError}>Reload application view</button>
    </main>
  );
}

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary fallback={ErrorFallback}>
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>,
);
