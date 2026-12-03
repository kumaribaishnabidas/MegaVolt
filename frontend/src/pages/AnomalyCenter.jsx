import { useCallback, useEffect, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import Notice from "../components/Notice";

export default function AnomalyCenter() {
  const [findings, setFindings] = useState([]);
  const [checkedAt, setCheckedAt] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const result = await api.get("/api/anomalies/telemetry?limit=200");
      setFindings(result.findings || []);
      setCheckedAt(result.checked_at || "");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  const high = findings.filter((item) => item.severity === "high").length;
  const medium = findings.filter((item) => item.severity === "medium").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">EXPLAINABLE TELEMETRY CHECKS</p>
          <h2 className="section-title">Anomaly review</h2>
          <p className="muted mt-1">Deterministic checks over recent received telemetry, with a reason and suggested next step for every finding.</p>
        </div>
        <button type="button" className="secondary-button" onClick={refresh} disabled={busy}>{busy ? "Checking…" : "↻ Run checks"}</button>
      </div>
      {error && <Notice type="error">{error}</Notice>}
      <div className="grid gap-4 sm:grid-cols-3">
        <MetricCard label="Findings" value={findings.length} detail="Current telemetry snapshot" />
        <MetricCard label="High severity" value={high} detail="Configured site-limit breaches" tone={high ? "amber" : "green"} />
        <MetricCard label="Medium severity" value={medium} detail="Charger-state or power-pattern checks" tone={medium ? "amber" : "cyan"} />
      </div>
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 p-5">
          <div><h3 className="font-semibold text-[var(--text-primary)]">Review findings</h3><p className="muted mt-1">Last checked: {checkedAt ? new Date(checkedAt).toLocaleString() : "—"}</p></div>
          <span className="text-xs text-slate-500">Read-only · No charger commands</span>
        </div>
        {findings.length === 0 ? <div className="empty-state">No anomalies detected in the available telemetry snapshot. This is not a safety certification or proof that equipment is fault-free.</div> : (
          <div className="divide-y divide-white/5">
            {findings.map((item, index) => (
              <article key={item.rule_id + item.device_id + item.reading_id + index} className="space-y-2 p-5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className={item.severity === "high" ? "rounded-full bg-amber-400/10 px-2 py-1 text-xs font-semibold text-amber-200" : "rounded-full bg-cyan-400/10 px-2 py-1 text-xs font-semibold text-cyan-200"}>{item.severity}</span>
                  <span className="font-mono text-xs text-slate-500">{item.rule_id}</span>
                  <span className="ml-auto text-xs text-slate-500">{item.device_id}</span>
                </div>
                <h4 className="font-semibold text-[var(--text-primary)]">{item.title}</h4>
                <p className="text-sm text-slate-300">{item.explanation}</p>
                <p className="text-sm text-cyan-100/80">Suggested review: {item.suggested_action}</p>
              </article>
            ))}
          </div>
        )}
      </section>
      <Notice>These are software screening signals based on received data and configured thresholds. They do not establish a confirmed electrical fault, replace calibrated instrumentation or protection systems, or automatically change an EV schedule.</Notice>
    </div>
  );
}
