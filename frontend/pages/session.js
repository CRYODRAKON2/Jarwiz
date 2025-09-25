import React, { useEffect, useRef, useState } from 'react';
import ChatPanel from '../components/ChatPanel';

export default function SessionPage() {
  const videoRef = useRef(null);
  const [transcripts, setTranscripts] = useState([]);
  const wsRef = useRef(null);

  useEffect(() => {
    const wsUrl = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:4000";
    // connect to server websocket (server proxies to Deepgram)
    const socket = new WebSocket(wsUrl);
    socket.onopen = () => console.log('WS connected');
    socket.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type && msg.type.startsWith('transcript')) {
          setTranscripts(prev => [...prev, msg]);
        }
      } catch (e) {
        console.log('ws message parse error', e);
      }
    };
    socket.onclose = () => console.log('WS closed');
    wsRef.current = socket;
    return () => { socket.close(); };
  }, []);

  const startShare = async () => {
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video:true, audio:true });
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (e) {
      alert('Screen share failed: ' + e.message);
    }
  };

  const startMicRecording = async () => {
    // captures mic and sends chunks to server websocket
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      alert('WebSocket not connected yet.');
      return;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(micStream, { mimeType: 'audio/webm;codecs=opus' });
      mediaRecorder.ondataavailable = async (ev) => {
        if (ev.data && ev.data.size > 0) {
          const arrayBuffer = await ev.data.arrayBuffer();
          const u8 = new Uint8Array(arrayBuffer);
          let binary = '';
          for (let i = 0; i < u8.length; ++i) binary += String.fromCharCode(u8[i]);
          const b64 = btoa(binary);
          wsRef.current.send(JSON.stringify({ type: 'audio.chunk', data: b64 }));
        }
      };
      mediaRecorder.start(250); // send every 250ms
      // store recorder to window to allow stopping
      window._jarwiz_recorder = { mediaRecorder, micStream };
      alert('Recording started. Click "Stop Mic" to stop.');
    } catch (e) {
      alert('Mic access failed: ' + e.message);
    }
  };

  const stopMicRecording = () => {
    const r = window._jarwiz_recorder;
    if (r) {
      r.mediaRecorder.stop();
      r.micStream.getTracks().forEach(t => t.stop());
      window._jarwiz_recorder = null;
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'audio.end' }));
      }
    }
  };

  return (
    <div style={{ display:'flex', gap:20, padding:20, fontFamily:'system-ui, sans-serif' }}>
      <div style={{ flex:1 }}>
        <h2>Live Display</h2>
        <video ref={videoRef} autoPlay playsInline style={{ width:'100%', height:360, background:'#000' }} />
        <div style={{ marginTop:12 }}>
          <button onClick={startShare} style={{ marginRight:8 }}>Share Screen</button>
          <button onClick={startMicRecording} style={{ marginRight:8 }}>Record Mic</button>
          <button onClick={stopMicRecording}>Stop Mic</button>
        </div>

        <div style={{ marginTop:16 }}>
          <h3>Live Transcript</h3>
          <div style={{ height:220, overflowY:'auto', border:'1px solid #ddd', padding:12, borderRadius:6 }}>
            {transcripts.map((t,i) => (
              <div key={i} style={{ opacity: t.type==='transcript.final' ? 1 : 0.7, marginBottom:6 }}>
                <small style={{ color:'#888' }}>{t.type}</small> {t.text}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ width:420 }}>
        <ChatPanel transcripts={transcripts} />
      </div>
    </div>
  );
}
