#!/usr/bin/env node
// Stand-in for whisper.cpp's whisper-server in tests: same flags, /health and /inference.
// FAKE_WHISPER_LOG: append {pid, args} per start. FAKE_WHISPER_CRASH: exit at once.
// FAKE_WHISPER_LOAD_MS: how long /health answers 503 "loading model".
import { appendFileSync } from "node:fs";
import { createServer } from "node:http";

const args = process.argv.slice(2);
const arg = (name) => args[args.indexOf(name) + 1];
if (process.env.FAKE_WHISPER_LOG) appendFileSync(process.env.FAKE_WHISPER_LOG, JSON.stringify({ pid: process.pid, args }) + "\n");
if (process.env.FAKE_WHISPER_CRASH) {
  console.error("fake: failed to load model");
  process.exit(3);
}

let ready = false;
setTimeout(() => (ready = true), Number(process.env.FAKE_WHISPER_LOAD_MS ?? 50));

const field = (body, name) => new RegExp(`name="${name}"\\r\\n\\r\\n([\\s\\S]*?)\\r\\n--`).exec(body)?.[1] ?? "";

createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(ready ? 200 : 503, { "content-type": "application/json" });
    return res.end(JSON.stringify({ status: ready ? "ok" : "loading model" }));
  }
  if (req.url === "/inference" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = Buffer.concat(chunks).toString("latin1");
      // Like whisper-server v1.9.6: each segment followed by "\n", `language` is the full name of
      // the decoded language, language_probabilities only without no_language_probabilities.
      const lang = field(body, "language");
      const nlp = field(body, "no_language_probabilities");
      const text = ` fake transcript|lang=${lang}|prompt=${field(body, "prompt")}|nlp=${nlp}|wav=${body.includes("RIFF")}\n`;
      const names = { en: "english", tr: "turkish" };
      const json = { text, language: names[lang] ?? "english", segments: [{ id: 0, text: text.trimEnd() }] };
      if (nlp !== "true") json.language_probabilities = { en: 0.9, tr: 0.1 };
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(json));
    });
    return;
  }
  res.writeHead(404).end();
}).listen(Number(arg("--port")), arg("--host"));
