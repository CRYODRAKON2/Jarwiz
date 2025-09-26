import React, { useEffect, useRef, useState } from "react";
import ChatPanel from "../components/ChatPanel";

// ✅ Global socket so it persists across re-mounts
let globalSocket = null;

export default function SessionPage() {
  const videoRef = useRef(null);
  const [micTranscripts, setMicTranscripts] = useState([]);
  const [screenTranscripts, setScreenTranscripts] = useState([]);
  const [isSharing, setIsSharing] = useState(false);
  const wsRef = useRef(null);

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:4000";

    if (!globalSocket || globalSocket.readyState === WebSocket.CLOSED) {
      globalSocket = new WebSocket(wsUrl);
      console.log("🌐 Creating new WS connection:", wsUrl);

      globalSocket.onopen = () => console.log("WS connected");
      globalSocket.onclose = () => console.log("WS closed");
      globalSocket.onerror = (err) => console.error("WS error", err);

      globalSocket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type && msg.type.startsWith("transcript")) {
            if (msg.source === "mic") {
              setMicTranscripts((prev) => [...prev, msg]);
            } else if (msg.source === "screen") {
              setScreenTranscripts((prev) => [...prev, msg]);
            }
          }
        } catch (e) {
          console.log("ws message parse error", e);
        }
      };
    }

    wsRef.current = globalSocket;

    // Cleanup: don’t close socket here!
    return () => {
      wsRef.current = null; // just unlink local ref
    };
  }, []);

  // 🎥 Toggle Screen Share
  const toggleScreenShare = async () => {
    if (isSharing) {
      const scr = window._jarwiz_screenrecorder;
      if (scr) {
        scr.screenRecorder.stop();
        scr.stream.getTracks().forEach((t) => t.stop());
        window._jarwiz_screenrecorder = null;
      }
      setIsSharing(false);
      console.log("📺 Screen sharing stopped");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });
      if (videoRef.current) videoRef.current.srcObject = stream;

      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        let mimeType = "";
        if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
          mimeType = "audio/ogg;codecs=opus";
        } else if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
          mimeType = "audio/webm;codecs=opus";
        } else {
          alert("No supported Opus format for MediaRecorder.");
          return;
        }

        const audioTracks = stream.getAudioTracks();
        if (audioTracks.length === 0) {
          alert("No audio track found in shared stream.");
          return;
        }

        const audioStream = new MediaStream(audioTracks);
        const screenRecorder = new MediaRecorder(audioStream, { mimeType });

        screenRecorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            ev.data.arrayBuffer().then((buffer) => {
              wsRef.current.send(
                JSON.stringify({
                  source: "screen",
                  buffer: Array.from(new Uint8Array(buffer)),
                })
              );
            });
          }
        };

        screenRecorder.start(250);
        window._jarwiz_screenrecorder = { screenRecorder, stream };
        console.log("📺 Screen audio transcription started");
      }
      setIsSharing(true);
    } catch (e) {
      alert("Screen share failed: " + e.message);
    }
  };

  // 🎙️ Start Mic Recording
  const startMicRecording = async () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      alert("WebSocket not connected yet.");
      return;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      let mimeType = "";
      if (MediaRecorder.isTypeSupported("audio/ogg;codecs=opus")) {
        mimeType = "audio/ogg;codecs=opus";
      } else if (MediaRecorder.isTypeSupported("audio/webm;codecs=opus")) {
        mimeType = "audio/webm;codecs=opus";
      } else {
        alert("No supported Opus format for MediaRecorder.");
        return;
      }

      const micRecorder = new MediaRecorder(micStream, { mimeType });
      micRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          ev.data.arrayBuffer().then((buffer) => {
            wsRef.current.send(
              JSON.stringify({
                source: "mic",
                buffer: Array.from(new Uint8Array(buffer)),
              })
            );
          });
        }
      };
      micRecorder.start(250);

      window._jarwiz_micrecorder = { micRecorder, micStream };
      alert("🎙️ Mic transcription started.");
    } catch (e) {
      alert("Mic access failed: " + e.message);
    }
  };

  // 🎙️ Stop Mic Only
  const stopMicRecording = () => {
    const mic = window._jarwiz_micrecorder;
    if (mic) {
      mic.micRecorder.stop();
      mic.micStream.getTracks().forEach((t) => t.stop());
      window._jarwiz_micrecorder = null;
      console.log("🎙️ Mic transcription stopped");
    }
  };

  // 🛑 End Session Button
  const endSession = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send("audio.end"); // tell Deepgram to end
      wsRef.current.close();
      console.log("🛑 Session ended, WS closed.");
      globalSocket = null;
      wsRef.current = null;
    }
  };

  return (
    <div
      style={{
        display: "flex",
        gap: 20,
        padding: 20,
        fontFamily: "system-ui, sans-serif",
        background: "#f9fafb",
        minHeight: "100vh",
      }}
    >
      {/* LEFT SIDE */}
      <div
        style={{
          flex: 1,
          background: "#fff",
          borderRadius: 12,
          padding: 16,
          boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
        }}
      >
        <h2 style={{ marginBottom: 12 }}>🎥 Live Display</h2>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          style={{
            width: "100%",
            aspectRatio: "16/9",
            background: "#000",
            borderRadius: 8,
          }}
        />
        <div style={{ marginTop: 12, display: "flex", gap: 8 }}>
          <button style={buttonStyle} onClick={toggleScreenShare}>
            {isSharing ? "⏹️ Stop Share" : "📺 Share Screen"}
          </button>
          <button style={buttonStyle} onClick={startMicRecording}>
            🎙️ Record Mic
          </button>
          <button style={buttonStyle} onClick={stopMicRecording}>
            ⏹️ Stop Mic
          </button>
          <button style={{ ...buttonStyle, background: "#d32f2f" }} onClick={endSession}>
            🛑 End Session
          </button>
        </div>

        <div style={{ marginTop: 20, display: "flex", gap: 12 }}>
          {/* MIC Transcript */}
          <div style={{ flex: 1 }}>
            <h3>🎙️ Mic Transcript</h3>
            <div
              style={{
                height: 220,
                overflowY: "auto",
                border: "1px solid #eee",
                padding: 12,
                borderRadius: 8,
                background: "#fafafa",
              }}
            >
              {micTranscripts
                .filter((t) => t.type === "transcript.final")
                .map((t, i) => (
                  <div key={i} style={{ marginBottom: 6, fontSize: 14, color: "#1976d2" }}>
                    {t.text}
                  </div>
                ))}
            </div>
          </div>

          {/* SCREEN Transcript */}
          <div style={{ flex: 1 }}>
            <h3>📺 Screen Transcript</h3>
            <div
              style={{
                height: 220,
                overflowY: "auto",
                border: "1px solid #eee",
                padding: 12,
                borderRadius: 8,
                background: "#fafafa",
              }}
            >
              {screenTranscripts
                .filter((t) => t.type === "transcript.final")
                .map((t, i) => (
                  <div key={i} style={{ marginBottom: 6, fontSize: 14, color: "#2e7d32" }}>
                    {t.text}
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT SIDE */}
      <div
        style={{
          flex: 1,
          maxWidth: 500,
          background: "#fff",
          borderRadius: 12,
          padding: 16,
          boxShadow: "0 2px 6px rgba(0,0,0,0.08)",
        }}
      >
        <ChatPanel transcripts={[...micTranscripts, ...screenTranscripts]} />
      </div>
    </div>
  );
}

const buttonStyle = {
  flex: 1,
  padding: "8px 12px",
  border: "none",
  borderRadius: 8,
  background: "#1976d2",
  color: "#fff",
  fontWeight: 500,
  cursor: "pointer",
  fontSize: 14,
};
