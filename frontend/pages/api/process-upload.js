import formidable from "formidable";
import fs from "fs";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { DocxLoader } from "@langchain/community/document_loaders/fs/docx";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { Pinecone } from "@pinecone-database/pinecone";

// Disable Next.js body parser so formidable can handle file upload
export const config = { api: { bodyParser: false } };

export default async function handler(req, res) {
  const form = formidable({ multiples: false });

  return new Promise((resolve) => {
    form.parse(req, async (err, fields, files) => {
      if (err) {
        res.status(500).json({ error: "file parse error" });
        return resolve();
      }

      if (!files?.file) {
        res.status(400).json({ error: "no file uploaded" });
        return resolve();
      }

      const file = Array.isArray(files.file) ? files.file[0] : files.file;

      try {
        // 1. Load file into docs
        let loader;
        if (file.originalFilename.toLowerCase().endsWith(".pdf")) {
          loader = new PDFLoader(file.filepath);
        } else if (file.originalFilename.toLowerCase().endsWith(".docx")) {
          loader = new DocxLoader(file.filepath);
        } else if (file.originalFilename.toLowerCase().endsWith(".txt")) {
          const rawText = fs.readFileSync(file.filepath, "utf8");
          loader = {
            load: async () => [{ pageContent: rawText, metadata: {} }],
          };
        } else {
          res.status(400).json({ error: "Unsupported file type" });
          return resolve();
        }

        const docs = await loader.load();

        // 2. Split docs into chunks
        const splitter = new RecursiveCharacterTextSplitter({
          chunkSize: 2000,
          chunkOverlap: 200,
        });
        const splitDocs = await splitter.splitDocuments(docs);

        // 3. Init Pinecone client
        const apiKey = process.env.PINECONE_API_KEY;
        const indexName = process.env.PINECONE_INDEX;
        const indexHost = process.env.PINECONE_INDEX_HOST;

        if (!apiKey || !indexName || !indexHost) {
          throw new Error(
            "Missing Pinecone env vars (PINECONE_API_KEY, PINECONE_INDEX, PINECONE_INDEX_HOST)"
          );
        }

        const pc = new Pinecone({ apiKey });

        // use string for namespaceName
        const namespaceName = file.originalFilename.replace(/\.[^/.]+$/, "");
        const namespace = pc.index(indexName, indexHost).namespace(namespaceName);

        // 4. Build records for Pinecone
        const records = splitDocs.map((doc, i) => ({
          _id: `${Date.now()}-${i}`,
          text: doc.pageContent, // must be "text"
          category: "unknown",
        }));

        console.log("First record sample:", records[0]);

        // 5. Upsert records
        await namespace.upsertRecords(records);

        // 6. Respond with plain string namespace
        res.json({
          ok: true,
          indexed: records.length,
          namespace: namespaceName, // plain string
        });
        resolve();
      } catch (e) {
        console.error("upload handler error", e);
        res.status(500).json({ error: e.message });
        resolve();
      } finally {
        try {
          fs.unlinkSync(file.filepath);
        } catch {}
      }
    });
  });
}
