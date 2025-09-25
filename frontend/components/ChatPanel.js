import React, { useState } from 'react';
import axios from 'axios';

export default function ChatPanel({ transcripts }) {
  const [q, setQ] = useState('');
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const sendQuery = async () => {
    if (!q.trim()) return;
    setMessages(prev => [...prev, { from: 'user', text: q }]);
    setLoading(true);
    try {
      const res = await axios.post('/api/query', { q });
      setMessages(prev => [...prev, { from: 'ai', text: res.data.text, sources: res.data.source }]);
    } catch (e) {
      setMessages(prev => [...prev, { from: 'ai', text: 'Error: ' + (e?.response?.data?.error || e.message) }]);
    } finally {
      setLoading(false);
      setQ('');
    }
  };

  return (
    <div style={{ border:'1px solid #eee', borderRadius:8, padding:12 }}>
      <h3>Chat (RAG)</h3>
      <div style={{ height:300, overflowY:'auto', border:'1px solid #f2f2f2', padding:8 }}>
        {messages.map((m,i) => (
          <div key={i} style={{ margin:'8px 0', textAlign: m.from==='user' ? 'right' : 'left' }}>
            <div style={{ display:'inline-block', background: m.from==='user' ? '#d9fdd3' : '#f1f1f1', padding:8, borderRadius:6 }}>
              <div style={{ fontSize:14 }}>{m.text}</div>
              {m.sources && <div style={{ fontSize:11, color:'#777', marginTop:6 }}>{JSON.stringify(m.sources)}</div>}
            </div>
          </div>
        ))}
      </div>

      <div style={{ marginTop:12, display:'flex', gap:8 }}>
        <input style={{ flex:1 }} value={q} onChange={e => setQ(e.target.value)} placeholder="Ask something..." />
        <button onClick={sendQuery} disabled={loading}>{loading ? '...' : 'Ask'}</button>
      </div>

      <div style={{ marginTop:8 }}>
        <h4>Recent Transcript Snippet</h4>
        <div style={{ maxHeight:120, overflowY:'auto', border:'1px solid #eee', padding:8 }}>
          {transcripts.slice(-10).map((t, i) => <div key={i} style={{ opacity: t.type==='transcript.final' ? 1 : 0.6 }}>{t.text}</div>)}
        </div>
      </div>
    </div>
  );
}
