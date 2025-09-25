import fetch from 'node-fetch';

export default async function handler(req, res) {
  try {
    const { q } = req.body;
    if (!q) return res.status(400).json({ error: 'no query' });

    // retrieve top-k from pinecone (server)
    const pc = await fetch(process.env.RAG_RETRIEVE_URL || 'http://localhost:4000/pinecone/query', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ q, topK: 4 })
    });
    if (!pc.ok) throw new Error('pinecone query failed: ' + await pc.text());
    const { results } = await pc.json();

    const context = results.map((r,i) => `[${i}] ${r.metadata.text.slice(0,300)}... (source:${r.metadata.source} chunk:${r.metadata.chunkIndex})`).join('\\n\\n');

    const prompt = `You are an assistant. Use the CONTEXT below to answer the question. Include citations in the form (source:FILE chunk:IDX) when you reference document content.\\n\\nCONTEXT:\\n${context}\\n\\nQUESTION:\\n${q}\\n\\nAnswer concisely.`;

    const llm = await fetch(process.env.LLM_API_URL || 'http://localhost:4000/llm/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt })
    });
    if (!llm.ok) throw new Error('llm generate failed: ' + await llm.text());
    const { text } = await llm.json();

    res.json({ text, source: results.map(r => r.metadata) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}
