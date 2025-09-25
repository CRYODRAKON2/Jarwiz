import React, { useState } from 'react';
import axios from 'axios';
import Router from 'next/router';

export default function Home() {
  const [file, setFile] = useState(null);
  const [status, setStatus] = useState('');

  const handleFile = (e) => setFile(e.target.files[0]);

  const upload = async () => {
    if (!file) { setStatus("Choose a file first"); return; }
    setStatus("Uploading and indexing...");
    try {
      const form = new FormData(); form.append("file", file);
      const res = await axios.post('/api/process-upload', form, { headers: { 'Content-Type': 'multipart/form-data' } });
      setStatus("✅ Upload & index complete: " + JSON.stringify(res.data));
    } catch (err) {
      console.error(err);
      setStatus("❌ Upload failed: " + (err?.response?.data?.error || err.message));
    }
  };

  return (
    <div style={{ maxWidth:900, margin:'40px auto', fontFamily:'system-ui, sans-serif' }}>
      <h1>Jarwiz — Upload Document</h1>
      <p>Upload PDF / DOCX / TXT — we chunk, embed (Gemini) and upsert to Pinecone for RAG.</p>
      <div style={{ border:'1px dashed #ccc', padding:20, borderRadius:8 }}>
        <input type="file" onChange={handleFile} />
        <div style={{ marginTop:12 }}>
          <button onClick={upload} style={{ marginRight:8 }}>Upload & Index</button>
          <button onClick={() => Router.push('/session')}>Start Session</button>
        </div>
        <div style={{ marginTop:10, color:'#555' }}>{status}</div>
      </div>
    </div>
  );
}
