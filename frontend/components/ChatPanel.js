import React, { useState, useRef, useEffect } from "react";
import axios from "axios";

export default function ChatPanel({ transcripts }) {
  const [q, setQ] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [useSerper, setUseSerper] = useState(false);
  const [useDocSearch, setUseDocSearch] = useState(false);

  const messagesEndRef = useRef(null);

  // Auto scroll to bottom when messages update
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendQuery = async () => {
    if (!q.trim()) return;
    setMessages((prev) => [...prev, { from: "user", text: q }]);
    setLoading(true);
    try {
      // pull namespace saved during upload (falls back to "default")
      const namespaceName = localStorage.getItem("docNamespace") || "default";

      // grab last 10 transcripts (final only, for context)
      const transcriptContext = transcripts
        .filter((t) => t.type === "transcript.final")
        .slice(-10);

      const res = await axios.post("/api/query", {
        q,
        useSerper,
        useDocSearch,
        namespaceName,
        transcripts: transcriptContext, // still send transcripts
      });

      setMessages((prev) => [
        ...prev,
        { from: "ai", text: res.data.text, sources: res.data.source },
      ]);
    } catch (e) {
      setMessages((prev) => [
        ...prev,
        {
          from: "ai",
          text: "Error: " + (e?.response?.data?.error || e.message),
        },
      ]);
    } finally {
      setLoading(false);
      setQ("");
    }
  };

  return (
    <div
      style={{
        border: "1px solid #ddd",
        borderRadius: 10,
        padding: 16,
        background: "#fafafa",
        maxWidth: 800,
        margin: "0 auto",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <h2 style={{ marginBottom: 12 }}>💬 AI Chat</h2>

      {/* Chat Window */}
      <div
        style={{
          height: 350,
          overflowY: "auto",
          border: "1px solid #eee",
          padding: 12,
          borderRadius: 8,
          background: "#fff",
        }}
      >
        {messages.map((m, i) => (
          <div
            key={i}
            style={{
              margin: "10px 0",
              textAlign: m.from === "user" ? "right" : "left",
            }}
          >
            <div
              style={{
                display: "inline-block",
                background: m.from === "user" ? "#d1f0d6" : "#f2f2f2",
                padding: "10px 14px",
                borderRadius: 12,
                maxWidth: "70%",
                wordWrap: "break-word",
                boxShadow: "0 1px 2px rgba(0,0,0,0.1)",
              }}
            >
              <div style={{ fontSize: 15, lineHeight: 1.5 }}>{m.text}</div>
              {m.sources && (
                <div
                  style={{
                    fontSize: 12,
                    color: "#666",
                    marginTop: 6,
                    borderTop: "1px solid #ddd",
                    paddingTop: 4,
                  }}
                >
                  📖 Sources:{" "}
                  {m.sources.length > 0
                    ? m.sources.map((s, idx) => `chunk ${s.chunk}`).join(", ")
                    : "N/A"}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Row */}
      <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
        <input
          style={{
            flex: 1,
            padding: "10px",
            border: "1px solid #ccc",
            borderRadius: 8,
            fontSize: 15,
          }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && sendQuery()}
          placeholder="Type your question..."
        />
        <button
          onClick={sendQuery}
          disabled={loading}
          style={{
            padding: "0 18px",
            borderRadius: 8,
            border: "none",
            background: "#1976d2",
            color: "#fff",
            fontWeight: 500,
            cursor: "pointer",
          }}
        >
          {loading ? "..." : useSerper ? "Web Search" : useDocSearch ? "Doc Search" : "Ask"}
        </button>
      </div>

      {/* Toggles */}
      <div style={{ marginTop: 12, display: "flex", gap: 10 }}>
        <button
          onClick={() => {
            setUseSerper((v) => !v);
            setUseDocSearch(false);
          }}
          style={{
            flex: 1,
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #ccc",
            background: useSerper ? "#ffe082" : "#f9f9f9",
            cursor: "pointer",
          }}
        >
          {useSerper ? "🌐 Serper ON" : "🌐 Serper OFF"}
        </button>
        <button
          onClick={() => {
            setUseDocSearch((v) => !v);
            setUseSerper(false);
          }}
          style={{
            flex: 1,
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #ccc",
            background: useDocSearch ? "#bbdefb" : "#f9f9f9",
            cursor: "pointer",
          }}
        >
          {useDocSearch ? "📄 Doc Search ON" : "📄 Doc Search OFF"}
        </button>
      </div>
    </div>
  );
}
