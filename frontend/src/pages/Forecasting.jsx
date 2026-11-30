import { useEffect, useState } from "react";
import { api } from "../services/api";
import MetricCard from "../components/MetricCard";
import LoadChart from "../components/LoadChart";
import Notice from "../components/Notice";

export default function Forecasting() {
  const [data, setData] = useState(null);
  const [horizon, setHorizon] = useState(4);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function refresh(nextHorizon = horizon) {
    setBusy(true);
    setError("");
    try {
      const result = await api.get(`/api/analytics/load-forecast?horizon=${nextHorizon}`);
      setData(result);
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => { refresh(4); }, []);

  const backtest = data?.backtest;
  const labels = [
    ...(backtest?.actual_kw || []).map((_, i) => `Holdout ${i + 1}`),
    ...(data?.forecast_kw || []).map((_, i) => `Future +${i + 1}`),
  ];
  const chartSeries = data ? [
    { label: "Actual holdout", data: [...backtest.actual_kw, ...Array(data.forecast_horizon_slots).fill(null)], color: "#38bdf8" },
    { label: "Trend estimate / forecast", data: [...(backtest ? Array(backtest.holdout_slots).fill(null) : []), ...data.forecast_kw], color: "#a78bfa" },
    { label: "Persistence baseline (holdout)", data: [...(backtest?.actual_kw.map(() => data.training_summary.observed_peak_kw * 0 + (backtest.actual_kw.length ? backtest.actual_kw[0] * 0 + 0 : 0)) || []), ...data.persistence_baseline_forecast_kw], color: "#f59e0b" },
  ] : [];

  return <div className="space-y-6">
    <div>
      <p className="eyebrow">PREDICTIVE ENERGY MANAGEMENT</p>
      <h2 className="section-title">Building load forecast</h2>
      <p className="muted">Chronological trend baseline with a persistence comparator and held-out profile evaluation.</p>
    </div>
    <Notice type="info">Experimental baseline only: this uses the currently saved ordered load profile, not timestamped multi-day site history. Forecasts are advisory and are not connected to the charging optimizer.</Notice>
    {error && <Notice type="error">{error}</Notice>}
    <section className="panel flex flex-wrap items-end justify-between gap-4 p-5">
      <label className="field-label min-w-48">Forecast horizon
        <select className="field-input" value={horizon} onChange={(e) => setHorizon(Number(e.target.value))}>
          {[1,2,4,6,8,12,24].map((n) => <option key={n} value={n}>{n} future slots</option>)}
        </select>
      </label>
      <button type="button" className="primary-button" disabled={busy} onClick={() => refresh(horizon)}>{busy ? "Calculating…" : "Generate forecast"}</button>
    </section>
    {data && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Observed slots" value={data.training_summary.observed_slots} unit="slots" />
        <MetricCard label="Forecast peak" value={Math.max(...data.forecast_kw).toFixed(1)} unit="kW" tone="cyan" />
        <MetricCard label="Trend backtest MAE" value={backtest.linear_trend.mae_kw.toFixed(2)} unit="kW" />
        <MetricCard label="Trend backtest RMSE" value={backtest.linear_trend.rmse_kw.toFixed(2)} unit="kW" tone="amber" />
      </div>
      <section className="panel space-y-4 p-5 md:p-6">
        <div><h3 className="font-semibold">Chronological holdout evaluation</h3><p className="muted mt-1">The final 20% of the saved profile is held out; the trend is fitted only on earlier slots.</p></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4"><p className="text-xs text-slate-400">Linear trend</p><p className="mt-2 text-xl font-bold text-cyan-200">{backtest.linear_trend.mae_kw.toFixed(2)} kW MAE</p><p className="text-xs text-slate-500">{backtest.linear_trend.rmse_kw.toFixed(2)} kW RMSE</p></div>
          <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4"><p className="text-xs text-slate-400">Last-value persistence</p><p className="mt-2 text-xl font-bold text-amber-200">{backtest.persistence_baseline.mae_kw.toFixed(2)} kW MAE</p><p className="text-xs text-slate-500">{backtest.persistence_baseline.rmse_kw.toFixed(2)} kW RMSE</p></div>
        </div>
        <p className="text-xs text-slate-500">Lower MAE/RMSE indicates lower error on this holdout only. This single profile backtest is not an estimate of generalization to future days.</p>
        <h4 className="font-semibold text-white">Forecast values</h4>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {data.forecast_kw.map((value, index) => <div key={index} className="rounded-xl border border-white/10 p-3"><p className="text-xs text-slate-500">Future slot {index + 1}</p><p className="mt-1 text-lg font-bold text-cyan-100">{value.toFixed(2)} kW</p></div>)}
        </div>
      </section>
      <section className="panel p-5 md:p-6">
        <h3 className="mb-2 font-semibold">Forecast model limitations</h3>
        <ul className="list-disc space-y-2 pl-5 text-sm leading-6 text-slate-400">{data.limitations.map((item) => <li key={item}>{item}</li>)}</ul>
      </section>
    </>}
  </div>;
}
