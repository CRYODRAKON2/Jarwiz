import dotenv from "dotenv";
import { Pinecone } from "@pinecone-database/pinecone";
dotenv.config();

// init Pinecone client once
const pc = new Pinecone({
  apiKey: process.env.PINECONE_API_KEY,
});

export default async function handler(req, res) {
  try {
    const { q, useSerper, useDocSearch, namespaceName,transcripts } = req.body;
    if (!q) return res.status(400).json({ error: "no query" });

    // -----------------------
    // 1. DOC SEARCH (RAG)
    // -----------------------
    if (useDocSearch) {
      const namespace =
        pc.index(process.env.PINECONE_INDEX, process.env.PINECONE_HOST)
          .namespace(namespaceName || "default");

      // 🔎 Search with integrated embeddings
      const searchRes = await namespace.searchRecords({
        query: {
          topK: 4,
          inputs: { text: q }, // 👈 must use "inputs.text"
        },
        fields: ["text", "category"], // match your field map
      });

      const hits = searchRes?.result?.hits || [];

      const context = hits
        .map(
          (r, i) =>
            `[${i}] ${r.fields?.text?.slice(0, 300)}... (source:${namespaceName} chunk:${i})`
        )
        .join("\n\n");

      const prompt = `You are an AI assistant. Use the CONTEXT below to answer the question. 
Include citations in the form (source:${namespaceName} chunk:IDX). 
If the context is not relevant, answer from your general knowledge.

CONTEXT:
${context}

QUESTION:
${q}

Answer concisely.`;

      const llm = await fetch(
        process.env.LLM_API_URL || "http://localhost:4000/llm/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        }
      );

      if (!llm.ok) throw new Error("llm generate failed: " + (await llm.text()));
      const { text } = await llm.json();

      return res.json({
        text,
        source: hits.map((r, i) => ({ text: r.fields?.text, chunk: i })),
      });
    }

    // -----------------------
    // 2. SERPER WEB SEARCH
    // -----------------------
    if (useSerper) {
      const serperRes = await fetch("https://google.serper.dev/search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-KEY": process.env.SERPER_API_KEY,
        },
        body: JSON.stringify({ q }),
      });
      if (!serperRes.ok)
        throw new Error("Serper search failed: " + (await serperRes.text()));
      const serperData = await serperRes.json();

      let answer = "";
      if (serperData?.answerBox?.answer) {
        answer = serperData.answerBox.answer;
      } else if (
        serperData?.organic &&
        Array.isArray(serperData.organic) &&
        serperData.organic.length > 0
      ) {
        answer =
          serperData.organic[0].snippet ||
          serperData.organic[0].title ||
          "No snippet available.";
      } else {
        answer = "No web answer found.";
      }

      const prompt = `Summarize the following web search result clearly and concisely. 
Only return the main answer — omit metadata and extra details.

Web Search Result:
${answer}

Question:
${q}

Answer:`;

      const llm = await fetch(
        process.env.LLM_API_URL || "http://localhost:4000/llm/generate",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        }
      );
      if (!llm.ok) throw new Error("llm generate failed: " + (await llm.text()));
      const { text: llmText } = await llm.json();

      return res.json({ text: llmText });
    }

    // -----------------------
// 3. DEFAULT MODE (Fallback)
// -----------------------
let transcriptContext = "";
if (req.body.transcripts && Array.isArray(req.body.transcripts) && req.body.transcripts.length > 0) {
  const finals = req.body.transcripts
    .filter((t) => t.type === "transcript.final")
    .slice(-10) // take the last 10 final transcripts
    .map((t) => t.text)
    .join(" "); // merge them into a single chronological flow
  if (finals) {
    transcriptContext = `Here is the recent transcript from the current meeting/session:\n${finals}\n\n`;
  }
}

const prompt = `You are a professional and logical AI assistant. 
${transcriptContext ? transcriptContext : ""}
Answer the following question clearly and concisely. 
If transcript context is provided, scan and use it to improve your answer. 
If the question is ambiguous, politely ask for clarification. 

QUESTION:
${q}

Answer:`;


    const llm = await fetch(
      process.env.LLM_API_URL || "http://localhost:4000/llm/generate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      }
    );

    if (!llm.ok) throw new Error("llm generate failed: " + (await llm.text()));
    const { text } = await llm.json();

    res.json({ text });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
}