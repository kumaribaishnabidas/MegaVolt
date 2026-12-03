import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";
import Notice from "../components/Notice";
import MetricCard from "../components/MetricCard";

function timestamp(value) {
  return value ? new Date(value).toLocaleString() : "—";
}

export default function OperationsCenter() {
  const [notifications, setNotifications] = useState(null);
  const [events, setEvents] = useState([]);
  const [devices, setDevices] = useState([]);
  const [auditEvents, setAuditEvents] = useState([]);
  const [systemHealth, setSystemHealth] = useState(null);
  const [auditError, setAuditError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [status, history, health, components] = await Promise.all([
        api.get("/api/notifications/status"),
        api.get("/api/notifications/history?limit=100"),
        api.get("/api/telemetry/devices"),
        api.get("/api/operations/health"),
      ]);
      setNotifications(status);
      setEvents(history);
      setDevices(health);
      setSystemHealth(components);
      try {
        setAuditEvents(await api.get("/api/audit/events?limit=100"));
        setAuditError("");
      } catch (auditErr) {
        setAuditEvents([]);
        setAuditError(auditErr.message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const stale = devices.filter((device) => device.freshness === "stale").length;
  const delivered = events.filter((event) => event.status === "delivered").length;
  const failed = events.filter((event) => event.status === "delivery_failed").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">SYSTEM OPERATIONS</p>
          <h2 className="section-title">Operations center</h2>
          <p className="muted mt-1">Operational visibility for telemetry reporting and notification delivery.</p>
        </div>
        <button type="button" className="secondary-button" onClick={refresh} disabled={busy}>{busy ? "Refreshing…" : "↻ Refresh operations"}</button>
      </div>
      {error && <Notice type="error">{error}</Notice>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Reporting devices" value={devices.length} unit="devices" detail="Devices with at least one stored reading" />
        <MetricCard label="Stale devices" value={stale} unit="devices" detail="Beyond configured receive-time threshold" tone={stale ? "amber" : "green"} />
        <MetricCard label="Email notifications" value={notifications?.configured ? "Configured" : "Not configured"} detail="Resend backend configuration" tone={notifications?.configured ? "green" : "amber"} />
        <MetricCard label="Delivery attempts" value={events.length} unit="events" detail={`${delivered} delivered · ${failed} failed`} />
      </div>


      <section className="panel space-y-4 p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-semibold text-[var(--text-primary)]">System component health</h3>
            <p className="muted mt-1">Application health checked at {timestamp(systemHealth?.checked_at)}.</p>
          </div>
          <span className={systemHealth?.overall === "operational" ? "rounded-full bg-emerald-400/10 px-3 py-1 text-xs font-bold text-emerald-200" : "rounded-full bg-amber-400/10 px-3 py-1 text-xs font-bold text-amber-200"}>{systemHealth?.overall || "Checking"}</span>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(systemHealth?.components || {}).map(([name, status]) => (
            <div key={name} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/30 px-3 py-3">
              <span className="text-sm capitalize text-slate-300">{name.replaceAll("_", " ")}</span>
              <span className={["healthy", "connected", "configured"].includes(status) ? "text-xs font-semibold text-emerald-300" : status === "disabled" || status === "not_configured" ? "text-xs font-semibold text-slate-400" : "text-xs font-semibold text-amber-300"}>{status.replaceAll("_", " ")}</span>
            </div>
          ))}
        </div>
        <p className="text-xs leading-5 text-slate-500">Optional integrations marked not configured are not failures. MQTT marked disconnected is a warning only when MQTT has been enabled. This is application-level monitoring, not infrastructure or electrical safety monitoring.</p>
      </section>
      <section className="panel space-y-4 p-5 md:p-6">
        <div>
          <h3 className="font-semibold text-[var(--text-primary)]">Notification service</h3>
          <p className="muted mt-1">Email delivery is optional. A missing provider configuration does not affect the charging optimizer or telemetry ingestion.</p>
        </div>
        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-slate-500">Provider</dt><dd className="mt-1 text-slate-200">{notifications?.provider || "—"}</dd></div>
          <div><dt className="text-xs text-slate-500">Configured</dt><dd className="mt-1 text-slate-200">{notifications ? (notifications.configured ? "Yes" : "No") : "Loading…"}</dd></div>
          <div><dt className="text-xs text-slate-500">Delivery monitor</dt><dd className="mt-1 text-slate-200">{notifications?.enabled ? "Enabled" : "Disabled"}</dd></div>
        </dl>
        {!notifications?.configured && <Notice>Configure RESEND_API_KEY, RESEND_FROM_EMAIL and ALERT_RECIPIENT_EMAIL on the backend to enable outbound email. Never place the API key in frontend environment variables.</Notice>}
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-white/10 p-5">
          <h3 className="font-semibold text-[var(--text-primary)]">Device health snapshot</h3>
          <p className="muted mt-1">Freshness is based on server receipt time. It is a reporting indicator, not a sensor diagnostic or electrical safety assessment.</p>
        </div>
        {devices.length === 0 ? <div className="empty-state">No devices have reported telemetry yet.</div> : (
          <div className="overflow-x-auto"><table className="data-table w-full text-sm">
            <thead><tr><th>Device</th><th>Type</th><th>Reporting</th><th>Last received</th><th>Age</th></tr></thead>
            <tbody>{devices.map((device) => <tr key={device.device_id}>
              <td>{device.device_id}</td><td>{device.device_type}</td>
              <td><span className={device.freshness === "fresh" ? "text-emerald-300" : "text-amber-300"}>{device.freshness === "fresh" ? "Fresh" : "Stale"}</span></td>
              <td>{timestamp(device.last_received_at)}</td><td>{device.age_seconds}s</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-white/10 p-5">
          <h3 className="font-semibold text-[var(--text-primary)]">Operational notification history</h3>
          <p className="muted mt-1">Persistent records of stale-telemetry notification attempts, including failed delivery attempts.</p>
        </div>
        {events.length === 0 ? <div className="empty-state">No notification attempts have been recorded. This is expected until an enabled alert monitor detects a stale device.</div> : (
          <div className="overflow-x-auto"><table className="data-table w-full text-sm">
            <thead><tr><th>Time</th><th>Event</th><th>Severity</th><th>Delivery</th><th>Subject</th></tr></thead>
            <tbody>{events.map((event) => <tr key={event.id}>
              <td>{timestamp(event.created_at)}</td><td>{event.event_type.replaceAll("_", " ")}</td><td>{event.severity}</td>
              <td><span className={event.status === "delivered" ? "text-emerald-300" : "text-amber-300"}>{event.status.replaceAll("_", " ")}</span></td><td>{event.subject}</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-white/10 p-5">
          <h3 className="font-semibold text-[var(--text-primary)]">Administrative audit trail</h3>
          <p className="muted mt-1">Successful EV, site configuration, load-profile and simulation API mutations. Request payloads are not retained.</p>
        </div>
        {auditError ? <div className="p-5"><Notice>{auditError.includes("Administrator role required") ? "Audit events are restricted to administrators when authentication is enabled." : auditError}</Notice></div> : auditEvents.length === 0 ? <div className="empty-state">No audited administrative actions have been recorded yet.</div> : (
          <div className="overflow-x-auto"><table className="data-table w-full text-sm">
            <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Result</th></tr></thead>
            <tbody>{auditEvents.map((event) => <tr key={event.id}>
              <td>{timestamp(event.created_at)}</td><td>{event.actor}</td><td>{event.subject}</td><td>{event.status}</td>
            </tr>)}</tbody>
          </table></div>
        )}
      </section>
      <Notice>Notification history covers stale-telemetry attempts. The audit trail records successful API mutations only; it does not yet record read-only access, failed requests or every user-interface event.  Email delivery status reflects the provider request response; it does not prove that a recipient read the message.</Notice>
    </div>
  );
}
