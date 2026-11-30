import { useEffect, useState } from "react";
import { api } from "../services/api";

export default function AuditLedger() {
  const [scope, setScope] = useState("__global__");
  const [items, setItems] = useState([]);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [verification, setVerification] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  async function load(nextOffset = 0) {
    setLoading(true); setError("");
    try { const result = await api.get(`/api/audit/ledger?scope_key=${encodeURIComponent(scope)}&limit=50&offset=${nextOffset}`); setItems(result.items || []); setOffset(nextOffset); setHasMore(result.has_more); }
    catch (e) { setError(e.message); } finally { setLoading(false); }
  }
  async function verify() { setLoading(true); setError(""); try { setVerification(await api.get(`/api/audit/verify?scope_key=${encodeURIComponent(scope)}`)); } catch(e) { setError(e.message); } finally { setLoading(false); } }
  useEffect(() => { load(0); setVerification(null); }, [scope]);
  return <section className="space-y-5"><header><h1 className="text-2xl font-bold text-slate-100">Audit ledger</h1><p className="mt-1 text-sm text-slate-400">Review hashed events and check chain consistency. Integrity verification does not prove protection against a complete database rewrite.</p></header>
    <div className="flex flex-wrap items-center gap-3"><label className="text-sm text-slate-300">Scope <input className="field-input mt-1 min-w-[220px]" value={scope} onChange={e=>setScope(e.target.value)} maxLength={120}/></label><button className="primary-button" onClick={()=>load(0)} disabled={loading}>Refresh</button><button className="secondary-button" onClick={verify} disabled={loading}>Verify full scope</button></div>
    {error && <p role="alert" className="rounded-lg border border-rose-300/20 px-3 py-2 text-sm text-rose-200">{error}</p>}
    {verification && <div className="rounded-xl border border-white/10 p-4"><p className={verification.valid ? "text-emerald-300" : "text-rose-300"}>{verification.valid ? "Chain internally consistent" : "Verification failed"}</p><p className="mt-1 text-sm text-slate-300">{verification.message}</p><p className="mt-2 text-xs text-slate-500">Records checked: {verification.checked_records} · {verification.verified_at}</p>{verification.first_invalid_sequence && <p className="text-sm text-rose-300">Invalid sequence: {verification.first_invalid_sequence}</p>}</div>}
    <div className="overflow-x-auto rounded-xl border border-white/10"><table className="min-w-full text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr>{["Seq","Time","Event","Actor","Entity","Hash"].map(x=><th key={x} className="p-3">{x}</th>)}</tr></thead><tbody>{items.map(row=><tr key={row.event_id} className="border-t border-white/5"><td className="p-3 text-slate-300">{row.sequence_number}</td><td className="p-3 text-slate-400">{row.occurred_at}</td><td className="p-3 text-slate-200">{row.event_type}</td><td className="p-3 text-slate-400">{row.actor_principal || "—"}</td><td className="p-3 text-slate-400">{[row.entity_type,row.entity_id].filter(Boolean).join(": ") || "—"}</td><td className="p-3 font-mono text-xs text-slate-500" title={row.current_hash}>{row.current_hash?.slice(0,16)}…</td></tr>)}</tbody></table>{!items.length && !loading && <p className="p-6 text-center text-sm text-slate-500">No ledger entries found.</p>}</div>
    <div className="flex items-center justify-between"><span className="text-xs text-slate-500">Page offset {offset}</span><div className="flex gap-2"><button className="secondary-button" disabled={loading || offset===0} onClick={()=>load(Math.max(0,offset-50))}>Previous</button><button className="secondary-button" disabled={loading||!hasMore} onClick={()=>load(offset+50)}>Next</button></div></div>
  </section>;
}
