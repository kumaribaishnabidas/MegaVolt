export default function Notice({ type = "info", children }) {
  const styles = {
    info: "border-cyan-400/20 bg-cyan-400/5 text-cyan-100",
    error: "border-rose-400/30 bg-rose-400/10 text-rose-200",
    success: "border-emerald-400/20 bg-emerald-400/5 text-emerald-100",
    warning: "border-amber-400/25 bg-amber-400/5 text-amber-100",
  };
  return <div className={`rounded-xl border px-4 py-3 text-sm ${styles[type] || styles.info}`}>{children}</div>;
}
