export default function MetricCard({ label, value, unit, tone = "default", detail }) {
  const tones = {
    default: "text-white",
    cyan: "text-cyan-300",
    green: "text-emerald-300",
    rose: "text-rose-300",
    amber: "text-amber-300",
  };
  return (
    <article className="panel metric-accent p-5">
      <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">{label}</p>
      <p className={`mt-3 text-3xl font-semibold tracking-tight ${tones[tone] || tones.default}`}>
        {value}<span className="ml-1 text-sm font-normal text-slate-400">{unit}</span>
      </p>
      {detail && <p className="mt-2 text-xs text-slate-500">{detail}</p>}
    </article>
  );
}
