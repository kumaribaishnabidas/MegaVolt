import { useCallback, useEffect, useState } from "react";
import { api, openTelemetryStream } from "../services/api";
import Notice from "../components/Notice";
import MetricCard from "../components/MetricCard";

const number = (value) => value === null || value === undefined ? "—" : Number(value).toFixed(2);

function mergeReadings(current, incoming) {
  const byId = new Map();
  for (const reading of [...current, ...incoming]) byId.set(Number(reading.id), reading);
  return [...byId.values()]
    .sort((a, b) => Number(b.stream_sequence || 0) - Number(a.stream_sequence || 0) || Number(b.id) - Number(a.id))
    .slice(0, 100);
}

function receivedAtMs(device) {
  const timestamp = Date.parse(device?.last_received_at || "");
  return Number.isFinite(timestamp) ? timestamp : 0;
}

function mergeDeviceHealth(current, snapshot) {
  const byId = new Map(snapshot.map((device) => [device.device_id, device]));
  for (const device of current) {
    const incoming = byId.get(device.device_id);
    if (!incoming || receivedAtMs(device) > receivedAtMs(incoming) || (
      receivedAtMs(device) === receivedAtMs(incoming) &&
      Number(device.latest_stream_sequence || 0) > Number(incoming.latest_stream_sequence || 0)
    )) byId.set(device.device_id, device);
  }
  return [...byId.values()].sort((a, b) => a.device_id.localeCompare(b.device_id));
}

export default function Telemetry() {
  const [status, setStatus] = useState(null);
  const [readings, setReadings] = useState([]);
  const [devices, setDevices] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [streamError, setStreamError] = useState("");
  const [streamState, setStreamState] = useState("connecting");

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [connection, records, deviceHealth] = await Promise.all([
        api.get("/api/telemetry/status"),
        api.get("/api/telemetry/readings?limit=100"),
        api.get("/api/telemetry/devices"),
      ]);
      setStatus(connection);
      setReadings((current) => mergeReadings(current, records));
      setDevices((current) => mergeDeviceHealth(current, deviceHealth));
      return {
        cursor: records.reduce((latest, reading) => Math.max(latest, Number(reading.stream_sequence) || 0), 0),
        knownIds: records.map((reading) => Number(reading.id)).filter(Number.isSafeInteger),
      };
    } catch (err) {
      setError(err.message);
      return { cursor: 0, knownIds: [] };
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    let stopStream = () => {};
    const start = async () => {
      const snapshot = await refresh();
      if (!mounted) return;
      stopStream = openTelemetryStream(snapshot.cursor, {
        initialSeenIds: snapshot.knownIds,
        onState: (nextState) => {
          setStreamState(nextState);
          if (nextState === "connected") setStreamError("");
        },
        onError: (streamError) => {
          if (streamError.status === 401 || streamError.status === 403) {
            setStreamError("Sign in again to receive live device updates.");
          }
        },
        onReading: (reading) => {
          setReadings((current) => mergeReadings(current, [reading]));
          setDevices((current) => {
            const previous = current.find((device) => device.device_id === reading.device_id);
            const existingSequence = Number(previous?.latest_stream_sequence || 0);
            const readingSequence = Number(reading.stream_sequence || 0);
            const readingTime = Date.parse(reading.received_at || "");
            const existingTime = receivedAtMs(previous);
            if (previous && (existingSequence > readingSequence || existingTime > readingTime)) return current;

            const existing = current.filter((device) => device.device_id !== reading.device_id);
            const staleAfter = Number(previous?.stale_after_seconds) || 120;
            const ageSeconds = Number.isFinite(readingTime) ? Math.max(0, Math.floor((Date.now() - readingTime) / 1000)) : 0;
            return [{
              device_id: reading.device_id,
              device_type: reading.device_type,
              last_received_at: reading.received_at,
              age_seconds: ageSeconds,
              freshness: ageSeconds <= staleAfter ? "fresh" : "stale",
              latest_reading_id: reading.id,
              latest_stream_sequence: reading.stream_sequence,
              boot_id: reading.boot_id,
              sequence: reading.sequence,
              stale_after_seconds: staleAfter,
            }, ...existing].sort((a, b) => a.device_id.localeCompare(b.device_id));
          });
        },
      });
    };
    void start();
    return () => {
      mounted = false;
      stopStream();
    };
  }, [refresh]);

  useEffect(() => {
    const timer = setInterval(() => {
      setDevices((current) => current.map((device) => {
        const ageSeconds = Math.max(0, Math.floor((Date.now() - receivedAtMs(device)) / 1000));
        const freshness = ageSeconds <= device.stale_after_seconds ? "fresh" : "stale";
        return ageSeconds === device.age_seconds && freshness === device.freshness
          ? device
          : { ...device, age_seconds: ageSeconds, freshness };
      }));
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const latestPower = readings.find((reading) => reading.device_type === "site_meter" && reading.power_kw !== null);
  const streamLabel = {
    connected: "Live updates connected",
    reconnecting: "Reconnecting to live updates…",
    unavailable: "Waiting for a valid sign-in to reconnect",
    connecting: "Connecting to live updates…",
  }[streamState] || "Connecting to live updates…";

  return (
    <div className="dashboard-experience space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">DEVICE ACTIVITY</p>
          <h2 className="section-title">Device readings</h2>
          <p className="muted mt-1">Check the latest information received from your connected meters and charging devices.</p>
          <p className="muted mt-1" role="status" aria-live="polite">{streamLabel}</p>
        </div>
        <button type="button" className="secondary-button" onClick={refresh} disabled={busy}>{busy ? "Updating…" : "Refresh readings"}</button>
      </div>
      {error && <Notice type="error">{error}</Notice>}
      {streamError && <Notice type="error">{streamError}</Notice>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Device data connection" value={status?.enabled ? "Enabled" : "Disabled"} detail={status?.enabled ? "Device data collection is switched on" : "Device data collection is switched off"} tone={status?.enabled ? "cyan" : "amber"} />
        <MetricCard label="Connection status" value={status?.connected ? "Connected" : "Not connected"} detail={status?.connected ? "Your data service is reachable" : "A data service is not connected"} tone={status?.connected ? "green" : "amber"} />
        <MetricCard label="Recent updates" value={readings.length} unit="updates" detail="Most recent device messages" />
        <MetricCard label="Latest building power" value={number(latestPower?.power_kw)} unit="kW" detail={latestPower ? latestPower.device_id : "No site-meter reading"} />
      </div>

      {status?.last_error && <Notice type="error">{status.last_error}</Notice>}
      <section className="panel space-y-3 p-5 md:p-6">
        <h3 className="font-semibold text-white">Connection configuration</h3>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-xs text-slate-500">Topic subscription</dt><dd className="mt-1 break-all text-slate-200">{status?.topic || "—"}</dd></div>
          <div><dt className="text-xs text-slate-500">Last message received</dt><dd className="mt-1 text-slate-200">{status?.last_message_at ? new Date(status.last_message_at).toLocaleString() : "No message received"}</dd></div>
        </dl>
        {!status?.enabled && <Notice>MQTT is disabled by default. Configure the broker environment variables and set MQTT_ENABLED=true to start the subscriber. No live device data is available in the default software-only setup.</Notice>}
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-white/10 p-5"><h3 className="font-semibold text-white">Device reporting health</h3><p className="muted mt-1">Freshness uses server receipt time, not the device-supplied measurement timestamp. Stale means no new message arrived within the configured threshold.</p></div>
        {devices.length === 0 ? <div className="empty-state">No devices have reported telemetry yet.</div> : <div className="overflow-x-auto"><table className="data-table w-full text-sm"><thead><tr><th>Device</th><th>Type</th><th>Freshness</th><th>Last received</th><th>Age</th><th>Boot session</th><th>Sequence</th></tr></thead><tbody>{devices.map((device) => <tr key={device.device_id}><td>{device.device_id}</td><td>{device.device_type}</td><td><span className={device.freshness === "fresh" ? "text-emerald-300" : "text-amber-300"}>{device.freshness === "fresh" ? "Fresh" : "Stale"}</span></td><td>{new Date(device.last_received_at).toLocaleString()}</td><td>{device.age_seconds}s / {device.stale_after_seconds}s</td><td className="font-mono text-xs">{device.boot_id || "—"}</td><td>{device.sequence ?? "—"}</td></tr>)}</tbody></table></div>}
      </section>

      <section className="panel overflow-hidden">
        <div className="border-b border-white/10 p-5"><h3 className="font-semibold text-white">Recent device updates</h3><p className="muted mt-1">New readings are added automatically as they arrive through the telemetry ingestion pipeline.</p></div>
        {readings.length === 0 ? <div className="empty-state">No telemetry readings have been stored. This is expected while MQTT is disabled or no valid device messages have arrived.</div> : (
          <div className="overflow-x-auto">
            <table className="data-table w-full text-sm">
              <thead><tr><th>Measured at</th><th>Received at</th><th>Device</th><th>Type</th><th>Power (kW)</th><th>Energy (kWh)</th><th>Voltage (V)</th><th>Current (A)</th><th>Charger state</th><th>Boot session</th><th>Sequence</th></tr></thead>
              <tbody>{readings.map((reading) => <tr key={reading.id}>
                <td>{new Date(reading.measured_at).toLocaleString()}</td><td>{new Date(reading.received_at).toLocaleString()}</td><td>{reading.device_id}</td><td>{reading.device_type}</td>
                <td>{number(reading.power_kw)}</td><td>{number(reading.energy_kwh)}</td><td>{number(reading.voltage_v)}</td><td>{number(reading.current_a)}</td><td>{reading.charger_state || "—"}</td><td className="font-mono text-xs">{reading.boot_id || "—"}</td><td>{reading.sequence ?? "—"}</td>
              </tr>)}</tbody>
            </table>
          </div>
        )}
      </section>
      <Notice>Telemetry records are observations only. They are not used to command chargers or protection devices and are not automatically fed into the optimizer. Meter calibration, sensor isolation, broker security and hardware interoperability have not been validated.</Notice>
    </div>
  );
}
