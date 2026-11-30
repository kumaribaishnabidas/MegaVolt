import React from "react";
import * as Sentry from "@sentry/react";
import {createRoot} from "react-dom/client";
import App from "./App.jsx";
import "./index.css";

const sentryDsn = import.meta.env.VITE_SENTRY_DSN;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0,
    sendDefaultPii: false,
  });
}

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
