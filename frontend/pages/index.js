import React, { useState } from "react";
import axios from "axios";
import Router from "next/router";

export default function Home() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState("");

  const handleFile = (e) => setFile(e.target.files[0]);

  const upload = async () => {
    if (!file) {
      setStatus("⚠️ Please choose a file first");
      return;
    }
    setStatus("⏳ Uploading");
    try {
      const form = new FormData();
      form.append("file", file);

      const res = await axios.post("/api/process-upload", form, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setStatus("✅ Upload complete!");
      setFile(null);

      // Save namespace
      if (res.data?.namespace) {
        localStorage.setItem("docNamespace", res.data.namespace);
      }
    } catch (err) {
      console.error(err);
      setStatus("❌ Upload failed: " + (err?.response?.data?.error || err.message));
    }
  };

  return (
    <div
      style={{
        maxWidth: 700,
        margin: "60px auto",
        padding: "20px",
        fontFamily: "system-ui, sans-serif",
      }}
    >
      <h1 style={{ textAlign: "center", marginBottom: 8, fontSize: 32 }}>📄 Jarwiz</h1>
      <p style={{ textAlign: "center", color: "#555", marginBottom: 24 }}>
        Upload your <strong>PDF document</strong> 
      </p>

      <div
        style={{
          border: "2px dashed #aaa",
          borderRadius: 12,
          padding: 32,
          textAlign: "center",
          background: "#fafafa",
          boxShadow: "0 2px 6px rgba(0,0,0,0.05)",
        }}
      >
        <input
          type="file"
          accept="application/pdf"
          onChange={handleFile}
          style={{
            marginBottom: 16,
            padding: "6px",
            border: "1px solid #ddd",
            borderRadius: 6,
            cursor: "pointer",
          }}
        />

        <div style={{ marginTop: 12, display: "flex", gap: 12, justifyContent: "center" }}>
          <button
            onClick={upload}
            style={{
              padding: "10px 18px",
              border: "none",
              borderRadius: 8,
              background: "#1976d2",
              color: "#fff",
              fontWeight: 500,
              cursor: "pointer",
              minWidth: 120,
            }}
          >
            Upload File
          </button>
          <button
            onClick={() => Router.push("/session")}
            style={{
              padding: "10px 18px",
              border: "none",
              borderRadius: 8,
              background: "#43a047",
              color: "#fff",
              fontWeight: 500,
              cursor: "pointer",
              minWidth: 120,
            }}
          >
            Start Session
          </button>
        </div>

        <div style={{ marginTop: 18, fontSize: 14, color: "#444" }}>{status}</div>
      </div>
    </div>
  );
}
