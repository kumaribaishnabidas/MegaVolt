import { useEffect, useRef, useState } from "react";
import { api } from "../services/api";

const starterPrompts = [
  "How did this charging plan come together?",
  "What should I notice in the latest run?",
  "What do these device readings mean?",
];

function loadConversation(key) {
  if (typeof window === "undefined") return [];
  try {
    const stored = JSON.parse(window.localStorage.getItem(key) || "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter((item) =>
      item && ["user", "assistant"].includes(item.role) && typeof item.content === "string"
    ).slice(-12);
  } catch {
    return [];
  }
}

export default function AIAssistant({ memoryKey = "public" }) {
  const conversationKey = `megavolt.assistant.chat.${encodeURIComponent(memoryKey)}`;
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(false);
  const [statusMessage, setStatusMessage] = useState("Checking whether the assistant is ready...");
  const [messages, setMessages] = useState(() => loadConversation(conversationKey));
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef(null);

  useEffect(() => {
    try {
      if (messages.length) window.localStorage.setItem(conversationKey, JSON.stringify(messages.slice(-12)));
      else window.localStorage.removeItem(conversationKey);
    } catch {
      // Chat still works if browser storage is unavailable.
    }
  }, [conversationKey, messages]);

  useEffect(() => {
    let active = true;

    async function checkAvailability() {
      try {
        const status = await api.get("/api/assistant/public/status");
        if (!active) return;
        setAvailable(Boolean(status.available));
        setStatusMessage(status.message || "AI assistant status loaded.");
      } catch (err) {
        if (!active) return;
        setAvailable(false);
        setStatusMessage(err.message || "The assistant could not connect. Please try again.");
      }
    }

    checkAvailability();
    // A sleeping backend may take a moment to wake. Retry while the assistant
    // is open so users do not need to reload the page after a cold start.
    const retryTimer = open && !available
      ? window.setInterval(checkAvailability, 15000)
      : null;

    return () => {
      active = false;
      if (retryTimer !== null) window.clearInterval(retryTimer);
    };
  }, [open, available]);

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
      const result = await api.post("/api/assistant/public/chat", {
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
              <p className="mt-1 text-xs text-cyan-100/70">A hand with plans and results</p>
            </div>
            {messages.length > 0 && <button type="button" className="ai-assistant-clear" onClick={() => setMessages([])}>Clear chat</button>}
            <button type="button" className="ai-assistant-close" onClick={() => setOpen(false)} aria-label="Close assistant">×</button>
          </header>
          <div className="ai-assistant-messages" ref={scrollRef} aria-live="polite">
            {messages.length === 0 && (
              <div className="space-y-3">
                <div className="ai-message ai-message-assistant">
                  Ask about MegaVolt, EV charging coordination, optimization, solar-aware planning, cost concepts, fairness, research or the demo. I cannot access private site records or operate equipment.
                </div>
                {available ? <div className="space-y-2">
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
            {busy && <div className="ai-message ai-message-assistant">I’m preparing an explanation...</div>}
            {error && <div className="rounded-lg border border-rose-300/20 bg-rose-300/5 p-3 text-xs text-rose-200">{error}</div>}
          </div>
          <form className="ai-assistant-composer" onSubmit={submit}>
            <textarea
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder={available ? "Ask a question about the project..." : "The assistant isn’t available right now"}
              rows={2}
              maxLength={2000}
              disabled={!available || busy}
              aria-label="Message MegaVolt Assistant"
            />
            <button type="submit" disabled={!available || busy || !draft.trim()} aria-label="Send message">Send</button>
          </form>
          <p className="px-4 pb-3 text-[10px] leading-4 text-slate-500">Your recent chat is saved in this browser on this device. Clear it any time. The assistant cannot access private site records or operate equipment. Don’t enter passwords or private details.</p>
        </section>
      )}
      <button type="button" className="ai-assistant-launcher" onClick={() => setOpen((value) => !value)} aria-expanded={open} >
        <span>{open ? "Close assistant" : "Ask MegaVolt"}</span>
      </button>
    </div>
  );
}
