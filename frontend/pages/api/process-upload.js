import formidable from 'formidable';
import fs from 'fs';
import pdfParse from 'pdf-parse';
import mammoth from 'mammoth';
import fetch from 'node-fetch';

export const config = { api: { bodyParser: false } };

function chunkText(text, chunkSize = 1000, overlap = 200) {
  const chunks = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + chunkSize, text.length);
    // avoid cutting mid-word
    if (end < text.length) {
      const lastSpace = text.lastIndexOf(' ', end);
      if (lastSpace > start) end = lastSpace;
    }
    const chunk = text.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    start = end - overlap;
    if (start < 0) start = 0;
  }
  return chunks;
}

export default async function handler(req, res) {
  const form = new formidable.IncomingForm();
  form.parse(req, async (err, fields, files) => {
    if (err) return res.status(500).json({ error: 'file parse error' });
    if (!files.file) return res.status(400).json({ error: 'no file uploaded' });

    const file = files.file;
    const data = fs.readFileSync(file.filepath);
    let text = '';

    try {
      if (file.originalFilename.toLowerCase().endsWith('.pdf')) {
        const parsed = await pdfParse(data);
        text = parsed.text;
      } else if (file.originalFilename.toLowerCase().endsWith('.docx')) {
        const r = await mammoth.extractRawText({ buffer: data });
        text = r.value;
      } else {
        text = data.toString('utf8');
      }

      const chunks = chunkText(text);
      // call backend embed endpoint (server will call Gemini)
      const embedRes = await fetch(process.env.EMBEDDING_API_URL || 'http://localhost:4000/embed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ texts: chunks })
      });
      if (!embedRes.ok) {
        const txt = await embedRes.text();
        throw new Error('embed failed: ' + txt);
      }
      const embedJson = await embedRes.json();
      const embeddings = embedJson.embeddings;

      // prepare items to upsert to pinecone
      const items = chunks.map((chunk, i) => ({
        id: `${Date.now()}-${i}`,
        values: embeddings[i],
        metadata: { text: chunk, source: file.originalFilename, chunkIndex: i }
      }));

      // upsert
      const upsertRes = await fetch(process.env.PINECONE_UPSERT_URL || 'http://localhost:4000/pinecone/upsert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items })
      });
      if (!upsertRes.ok) {
        const txt = await upsertRes.text();
        throw new Error('pinecone upsert failed: ' + txt);
      }

      res.json({ ok: true, indexed: items.length });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    } finally {
      try { fs.unlinkSync(file.filepath); } catch(e){}
    }
  });
}
