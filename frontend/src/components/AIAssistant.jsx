import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";

const starterPrompts = [
  "Explain how MegaVolt optimizes EV charging.",
  "What does the latest simulation tell us?",
  "Explain telemetry freshness and device health.",
];

export default function AIAssistant({ requiresAuth = false, onSignIn }) {
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Checking AI assistant configuration…");
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    if (requiresAuth) return undefined;
    api.get("/api/assistant/status").then((status) => {
      setAvailable(Boolean(status.available));
      setStatusMessage(status.message || "AI assistant status loaded.");
    }).catch((err) => setStatusMessage(err.message));
  }, [requiresAuth]);

  useEffect(() => {
    if (open && scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open, busy]);

  async function sendMessage(text = draft) {
    const message = text.trim();
    if (!message || busy || !available) return;
    const previous = messages;
    setMessages((items) => [...items, { role: "user", content: message }]);
    setDraft("");
    setBusy(true);
    setError("");
    try {
      const result = await api.post("/api/assistant/chat", {
        message,
        history: previous.slice(-12).map(({ role, content }) => ({ role, content })),
      });
      setMessages((items) => [...items, { role: "assistant", content: result.reply }]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    sendMessage();
  }

  return (
    <div className="ai-assistant-root">
      {open && (
        <section className="ai-assistant-panel" role="dialog" aria-modal="false" aria-label="MegaVolt AI assistant">
          <header className="ai-assistant-header">
            <div>
              <p className="text-sm font-bold text-white">MegaVolt Assistant</p>
              <p className="mt-1 text-xs text-cyan-100/70">Project-aware technical support</p>
            </div>
            <button type="button" className="ai-assistant-close" onClick={() => setOpen(false)} aria-label="Close assistant">×</button>
          </header>
          <div className="ai-assistant-messages" ref={scrollRef} aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="ai-message ai-message-assistant">
                  I can explain MegaVolt's architecture, charging optimizer, simulation results, telemetry and operations. I can answer questions using a read-only snapshot of the current project data.
                </div>
                {requiresAuth ? <div className="rounded-xl border border-cyan-300/20 bg-cyan-300/5 p-3 text-sm leading-6 text-cyan-50"><p>Sign in to use project-aware AI support.</p><button type="button" className="ai-prompt mt-3" onClick={onSignIn}>Sign in to chat</button></div> : available ? <div className="space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Try asking</p>
                  {starterPrompts.map((prompt) => <button key={prompt} type="button" className="ai-prompt" onClick={() => sendMessage(prompt)}>{prompt}</button>)}
                </div> : <div className="rounded-xl border border-amber-300/20 bg-amber-300/5 p-3 text-xs leading-5 text-amber-100">{statusMessage}</div>}
              </div>
            )}
            {messages.map((item, index) => (
              <div key={index} className={item.role === "user" ? "ai-message-row ai-message-row-user" : "ai-message-row"}>
                <div className={item.role === "user" ? "ai-message ai-message-user" : "ai-message ai-message-assistant"}>{item.content}</div>
              </div>
            ))}
            {busy && <div className="ai-message ai-message-assistant">Thinking…</div>}
            {error && <div className="rounded-lg border border-rose-300/20 bg-rose-300/5 p-3 text-xs text-rose-200">{error}</div>}
          </div>
          <form className="ai-assistant-composer" onSubmit={submit}>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={available ? "Ask about MegaVolt…" : "AI assistant is not configured"}
              rows={2}
              maxLength={2000}
              disabled={!available || busy}
              aria-label="Message MegaVolt Assistant"
            />
            <button type="submit" disabled={!available || busy || !draft.trim()} aria-label="Send message">Send</button>
          </form>
          <p className="px-4 pb-3 text-[10px] leading-4 text-slate-500">AI can make mistakes. Responses are advisory; no schedules or hardware controls are changed. Do not enter passwords or confidential personal data.</p>
        </section>
      )}
      <button type="button" className="ai-assistant-launcher" onClick={() => setOpen((value) => !value)} aria-expanded={open} aria-label={open ? "Close MegaVolt AI assistant" : "Open MegaVolt AI assistant"}>
        <span aria-hidden="true">✦</span><span>{open ? "Close" : "Ask AI"}</span>
      </button>
    </div>
  );
}
