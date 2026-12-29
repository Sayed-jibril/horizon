import React, { useEffect, useRef, useState } from "react";
import { Bot, Send, Volume2, X } from "lucide-react";

interface Props {
  apiBase: string;
  activeRegionId: string | null;
  activeCountryName?: string | null;
  activeStateName?: string | null;
  activeLat?: number | null;
  activeLon?: number | null;
  autoPrompt?: string | null;
  onAutoPromptConsumed?: () => void;
  onClose: () => void;
}

interface ChatMsg {
  role: "user" | "assistant";
  text: string;
  citations?: string[];
}

export const AssistantDrawer: React.FC<Props> = ({
  apiBase,
  activeRegionId,
  activeCountryName,
  activeStateName,
  activeLat,
  activeLon,
  autoPrompt,
  onAutoPromptConsumed,
  onClose,
}) => {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const lastAutoRef = useRef<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      role: "assistant",
      text: "Welcome to the Global Climate & Livestock AI Copilot. Ask any question about drought severity, pasture VCI, water availability, or livestock Terms of Trade—or click 'Explain with AI' on any country or state.",
      citations: ["Global Live Telemetry", "FAO / WMO / CGIAR Knowledge Base"],
    },
  ]);

  const sendQuery = async (textToSend: string) => {
    const q = textToSend.trim();
    if (!q) return;
    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setInput("");
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/assistant/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
          region_id: activeRegionId,
          state_name: activeStateName || null,
          context_country_name: activeCountryName || null,
          context_lat: activeLat ?? null,
          context_lon: activeLon ?? null,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer || "No response received.",
          citations: data.citations || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", text: "Connection error reaching AI Copilot backend." },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (autoPrompt && lastAutoRef.current !== autoPrompt) {
      lastAutoRef.current = autoPrompt;
      sendQuery(autoPrompt);
      onAutoPromptConsumed?.();
    }
  }, [autoPrompt]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const speakText = (text: string) => {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text.replace(/[*`•]/g, ""));
      utter.rate = 0.98;
      window.speechSynthesis.speak(utter);
    }
  };

  const renderFormattedText = (text: string) => {
    return text.split("\n").map((line, i) => {
      const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
      return (
        <div key={i} style={{ minHeight: line.trim() ? undefined : 6 }}>
          {parts.map((part, j) => {
            if (part.startsWith("**") && part.endsWith("**")) {
              return <strong key={j}>{part.slice(2, -2)}</strong>;
            }
            if (part.startsWith("`") && part.endsWith("`")) {
              return (
                <code
                  key={j}
                  className="mono"
                  style={{
                    background: "rgba(139,92,246,0.16)",
                    padding: "1px 5px",
                    borderRadius: 4,
                    fontSize: "0.92em",
                  }}
                >
                  {part.slice(1, -1)}
                </code>
              );
            }
            return <React.Fragment key={j}>{part}</React.Fragment>;
          })}
        </div>
      );
    });
  };

  return (
    <aside
      role="dialog"
      aria-label="Global Climate AI Copilot"
      className="dews-copilot-drawer"
      style={{
        width: "100%",
        maxWidth: 390,
        height: "100%",
        background: "var(--bg-surface)",
        backdropFilter: "blur(14px)",
        border: "1px solid var(--border-strong)",
        borderRadius: 12,
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={{ padding: "12px 14px", borderBottom: "1px solid var(--border-subtle)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 30, height: 30, borderRadius: 8, background: "rgba(139,92,246,0.18)", display: "grid", placeItems: "center" }}>
            <Bot size={16} color="#8b5cf6" />
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700 }}>Global Climate AI Copilot</div>
            <div style={{ fontSize: 10, color: "var(--text-muted)" }}>Live Telemetry &amp; Early Warning Intelligence</div>
          </div>
        </div>
        <button onClick={onClose} aria-label="Close AI Copilot" className="dews-icon-btn">
          <X size={15} />
        </button>
      </div>

      <div style={{ flex: 1, overflowY: "auto", padding: 12, display: "flex", flexDirection: "column", gap: 10 }}>
        {messages.map((m, idx) => (
          <div
            key={idx}
            style={{
              alignSelf: m.role === "user" ? "flex-end" : "flex-start",
              maxWidth: "90%",
              background: m.role === "user" ? "rgba(139,92,246,0.18)" : "var(--bg-elevated)",
              border: "1px solid var(--border-subtle)",
              borderRadius: 10,
              padding: "9px 12px",
              fontSize: 12,
              lineHeight: 1.5,
            }}
          >
            <div>{m.role === "assistant" ? renderFormattedText(m.text) : m.text}</div>
            {m.role === "assistant" && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 6, paddingTop: 5, borderTop: "1px solid var(--border-subtle)" }}>
                <span style={{ fontSize: 9.5, color: "var(--text-muted)" }}>
                  {m.citations?.join(" · ")}
                </span>
                <button
                  onClick={() => speakText(m.text)}
                  title="Listen (TTS)"
                  style={{ display: "flex", alignItems: "center", gap: 3, fontSize: 10, fontWeight: 600, color: "#8b5cf6" }}
                >
                  <Volume2 size={12} /> Listen
                </button>
              </div>
            )}
          </div>
        ))}
        {loading && <div style={{ fontSize: 11, color: "var(--text-muted)" }}>Analyzing live telemetry &amp; RAG knowledge base...</div>}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendQuery(input);
        }}
        style={{ padding: 10, borderTop: "1px solid var(--border-subtle)", display: "flex", gap: 6 }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about any country, drought, water, or livestock..."
          className="dews-input"
          style={{ flex: 1 }}
        />
        <button
          type="submit"
          aria-label="Send message"
          className="dews-btn-primary"
          style={{ background: "#8b5cf6", padding: "0 13px" }}
        >
          <Send size={14} />
        </button>
      </form>
    </aside>
  );
};
