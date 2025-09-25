# Jarwiz (RAG + Realtime Transcription)

Structure:
- frontend/  -> Next.js app (upload, session, chat)
- server/    -> Express + WebSocket server (Gemini embed & generate, Pinecone upsert/query, Deepgram proxy)

Quick start:
1. Populate envs:
   - Copy server/.env.example -> server/.env and fill keys.
   - Copy frontend/.env.example -> frontend/.env.local if needed.
2. Start server:
   cd server
   npm install
   npm start
3. Start frontend:
   cd frontend
   npm install
   npm run dev
4. Open http://localhost:3000

Note:
- Make sure your Pinecone index dimensions match the Gemini embedding vector length from the model you use.
- Deepgram realtime requires a Deepgram API key.
- Gemini calls use the Generative Language REST API with API key (no service account needed).
