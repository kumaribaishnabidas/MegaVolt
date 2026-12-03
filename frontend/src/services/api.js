const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/$/, "");
const REMEMBERED_SESSION_KEY = "megavolt.remembered-session";

function loadRememberedSession() {
  if (typeof window === "undefined") return null;
  try {
    const stored = JSON.parse(window.localStorage.getItem(REMEMBERED_SESSION_KEY) || "null");
    if (!stored?.token || !stored?.user || !Number.isFinite(stored.expiresAt) || stored.expiresAt <= Date.now()) {
      window.localStorage.removeItem(REMEMBERED_SESSION_KEY);
      return null;
    }
    return stored;
  } catch {
    try {
      window.localStorage.removeItem(REMEMBERED_SESSION_KEY);
    } catch {
      // Browser storage may be disabled.
    }
    return null;
  }
}

let rememberedSession = loadRememberedSession();
let authToken = rememberedSession?.token || null;

export function getRememberedSession() {
  return rememberedSession ? { user: rememberedSession.user } : null;
}

export function setAuthToken(token, { remember = false, user = null, expiresIn = 8 * 60 * 60 } = {}) {
  authToken = token || null;
  rememberedSession = null;
  if (typeof window === "undefined") return;
  try {
    if (token && remember && user) {
      rememberedSession = {
        token,
        user: { username: user.username, role: user.role },
        expiresAt: Date.now() + expiresIn * 1000,
      };
      window.localStorage.setItem(REMEMBERED_SESSION_KEY, JSON.stringify(rememberedSession));
    } else {
      window.localStorage.removeItem(REMEMBERED_SESSION_KEY);
    }
  } catch {
    // Sign-in still works when browser storage is unavailable; it just won't persist.
    rememberedSession = null;
  }
}

async function request(path, options = {}) {
  let response;
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60_000);
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal: options.signal || controller.signal,
    });
  } catch (error) {
    if (error.name === "AbortError") {
      throw new Error("The MegaVolt API did not respond in time. Try again.");
    }
    throw new Error("Unable to reach the MegaVolt API. Check that the backend is running and try again.");
  } finally {
    clearTimeout(timeout);
  }

  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const message = payload?.detail || payload?.message || `Request failed (${response.status})`;
    throw new Error(typeof message === "string" ? message : JSON.stringify(message));
  }
  return payload;
}

/**
 * Open the authenticated telemetry SSE stream. Fetch is used instead of
 * EventSource because the API authenticates with a bearer header. Returns a
 * cleanup function suitable for React effect teardown.
 */
export function openTelemetryStream(afterId = 0, { onReading, onState, onError } = {}) {
  let stopped = false;
  let activeController = null;
  let cursor = Number.isSafeInteger(Number(afterId)) ? Math.max(0, Number(afterId)) : 0;
  let retryDelay = 1000;

  const parseBlock = (block) => {
    let eventName = "message";
    let eventId = "";
    const data = [];
    for (const line of block.split(/\r?\n/)) {
      if (!line || line.startsWith(":")) continue;
      const separator = line.indexOf(":");
      const field = separator < 0 ? line : line.slice(0, separator);
      const value = separator < 0 ? "" : line.slice(separator + 1).replace(/^ /, "");
      if (field === "event") eventName = value;
      else if (field === "id") eventId = value;
      else if (field === "data") data.push(value);
    }
    if (eventName !== "telemetry" || data.length === 0) return;
    const reading = JSON.parse(data.join("\n"));
    const parsedId = Number(eventId || reading.id);
    if (Number.isSafeInteger(parsedId) && parsedId > cursor) cursor = parsedId;
    onReading?.(reading);
  };

  const connect = async () => {
    while (!stopped) {
      const controller = new AbortController();
      activeController = controller;
      try {
        const headers = { Accept: "text/event-stream" };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const response = await fetch(
          `${API_BASE}/api/telemetry/stream?after_id=${encodeURIComponent(cursor)}`,
          { headers, signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          const error = new Error(payload?.detail || `Telemetry stream failed (${response.status})`);
          error.status = response.status;
          throw error;
        }
        if (!response.body) throw new Error("The browser does not support streaming responses.");

        onState?.("connected");
        retryDelay = 1000;
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) {
            buffer += decoder.decode();
            if (buffer.trim()) parseBlock(buffer.trim());
            throw new Error("Telemetry stream closed; reconnecting.");
          }
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split(/\r?\n\r?\n/);
          buffer = blocks.pop() || "";
          for (const block of blocks) if (block.trim()) parseBlock(block);
        }
      } catch (error) {
        if (stopped || error.name === "AbortError") return;
        onError?.(error);
        if (error.status === 401 || error.status === 403) {
          onState?.("unavailable");
          return;
        }
        onState?.("reconnecting");
        await new Promise((resolve) => setTimeout(resolve, retryDelay));
        retryDelay = Math.min(retryDelay * 2, 10000);
      }
    }
  };

  void connect();
  return () => {
    stopped = true;
    activeController?.abort();
  };
}

export async function getSiteScenario() {
  const payload = await request("/api/simulation/registered-scenario?soft=true");
  if (!payload?.ready) throw new Error(payload?.message || "Saved site data is not ready yet.");
  const { ready: _ready, ...scenario } = payload;
  return scenario;
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: "POST", body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: "PUT", body: JSON.stringify(body) }),
  delete: (path) => request(path, { method: "DELETE" }),
};
