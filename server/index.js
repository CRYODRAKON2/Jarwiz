import express from 'express';
import bodyParser from 'body-parser';
import fetch from 'node-fetch';
import http from 'http';
import { WebSocketServer } from 'ws';
import WebSocket from 'ws';
import { embedTexts, generateText } from './gemini.js';

const app = express();
app.use(bodyParser.json({ limit: '50mb' }));

const PINECONE_API_KEY = process.env.PINECONE_API_KEY;
const PINECONE_HOST = process.env.PINECONE_HOST; // e.g. https://<index>-xxxx.svc.us-east-1.pinecone.io
const PINECONE_INDEX = process.env.PINECONE_INDEX;

if (!PINECONE_HOST) console.warn('Warning: PINECONE_HOST not set in env. Set it from your Pinecone dashboard.');

// ---- embed endpoint (wraps Gemini embeddings) ----
app.post('/embed', async (req, res) => {
  try {
    const { texts } = req.body;
    if (!texts || !Array.isArray(texts)) return res.status(400).json({ error: 'texts must be array' });
    const embeddings = await embedTexts(texts);
    res.json({ embeddings });
  } catch (e) {
    console.error('embed error', e);
    res.status(500).json({ error: e.message });
  }
});

// ---- LLM generate endpoint (wraps Gemini) ----
app.post('/llm/generate', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: 'no prompt' });
    const text = await generateText(prompt);
    res.json({ text });
  } catch (e) {
    console.error('llm error', e);
    res.status(500).json({ error: e.message });
  }
});

// ---- Pinecone upsert ----
app.post('/pinecone/upsert', async (req, res) => {
  try {
    const { items } = req.body;
    if (!items || !Array.isArray(items)) return res.status(400).json({ error: 'items required' });

    if (!PINECONE_HOST || !PINECONE_API_KEY) {
      return res.status(500).json({ error: 'PINECONE_HOST or PINECONE_API_KEY not configured' });
    }

    const url = `${PINECONE_HOST}/vectors/upsert`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Api-Key': PINECONE_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ vectors: items })
    });
    const txt = await r.text();
    if (!r.ok) return res.status(r.status).send(txt);
    res.send(txt);
  } catch (e) {
    console.error('pinecone upsert error', e);
    res.status(500).json({ error: e.message });
  }
});

// ---- Pinecone query ----
app.post('/pinecone/query', async (req, res) => {
  try {
    const { q, topK = 4 } = req.body;
    if (!q) return res.status(400).json({ error: 'no query' });

    if (!PINECONE_HOST || !PINECONE_API_KEY) {
      return res.status(500).json({ error: 'PINECONE_HOST or PINECONE_API_KEY not configured' });
    }

    // 1. embed the query using Gemini
    const em = await embedTexts([q]);
    const vector = em[0];

    // 2. call Pinecone query
    const url = `${PINECONE_HOST}/query`;
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Api-Key': PINECONE_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ vector, topK, includeMetadata: true })
    });
    if (!r.ok) {
      const t = await r.text();
      return res.status(r.status).send(t);
    }
    const j = await r.json();
    const results = (j.matches || []).map(m => ({ score: m.score, metadata: m.metadata }));
    res.json({ results });
  } catch (e) {
    console.error('pinecone query error', e);
    res.status(500).json({ error: e.message });
  }
});


// ---- Deepgram proxy via WebSocket (browser <-> server <-> Deepgram) ----
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

wss.on('connection', (socket, req) => {
  console.log('Client connected for realtime transcription');

  // open a Deepgram websocket
  const dgUrl = `wss://api.deepgram.com/v1/listen?model=general&encoding=opus`;
  const dg = new WebSocket(dgUrl, {
    headers: { Authorization: `Token ${process.env.DEEPGRAM_API_KEY}` }
  });

  dg.on('open', () => console.log('Connected to Deepgram'));
  dg.on('message', (msg) => {
    try {
      const j = JSON.parse(msg.toString());
      const transcript = j.channel?.alternatives?.[0]?.transcript;
      if (transcript) {
        socket.send(JSON.stringify({ type: j.is_final ? 'transcript.final' : 'transcript.partial', text: transcript }));
      }
    } catch (e) {
      // forward raw
      socket.send(JSON.stringify({ type: 'deepgram.raw', data: msg.toString() }));
    }
  });

  dg.on('error', (err) => console.error('Deepgram WS error', err));
  dg.on('close', () => console.log('Deepgram WS closed'));

  socket.on('message', (raw) => {
    try {
      const m = JSON.parse(raw.toString());
      if (m.type === 'audio.chunk') {
        // forward binary audio to Deepgram
        dg.send(Buffer.from(m.data, 'base64'));
      } else if (m.type === 'audio.end') {
        dg.send(JSON.stringify({ type: 'CloseStream' }));
      }
    } catch (e) {
      console.error('socket message parse error', e);
    }
  });

  socket.on('close', () => {
    console.log('Client socket closed');
    try { dg.close(); } catch (e) {}
  });
});

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log('Server listening on port', PORT);
});
