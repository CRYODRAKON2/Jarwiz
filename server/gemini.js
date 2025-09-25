import fetch from 'node-fetch';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const GEMINI_EMBED_MODEL = process.env.GEMINI_EMBED_MODEL || 'text-embedding-004';

if (!GEMINI_API_KEY) console.warn('GEMINI_API_KEY not set. Set it in server/.env');

export async function embedTexts(texts){
  // uses Generative Language embeddings endpoint (API key)
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_EMBED_MODEL}:embedContent?key=${GEMINI_API_KEY}`;
  const embeddings = [];
  for (const text of texts) {
    const body = { model: GEMINI_EMBED_MODEL, content: { parts: [{ text }] } };
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(await res.text());
    const j = await res.json();
    // j.embedding.values is expected shape
    embeddings.push(j.embedding?.values ?? (j.predictions?.[0]?.embedding?.values ?? null));
  }
  return embeddings;
}

export async function generateText(prompt){
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }] };
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type':'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error(await res.text());
  const j = await res.json();
  const out = j.candidates?.[0]?.content?.parts?.[0]?.text || j.candidate?.content?.parts?.[0]?.text;
  return out || '';
}
