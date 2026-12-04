#!/usr/bin/env node
// CommonJS on purpose: it is copied to a file named mlx_audio.server, and Node only runs ESM from known extensions.
// Stand-in for mlx-audio's `mlx_audio.server` in tests: same --host/--port/--log-dir flags,
// GET / and an OpenAI-style POST /v1/audio/speech (request fields from SpeechRequest in
// mlx_audio/server.py of Blaizzy/mlx-audio). It answers a short 24 kHz WAV; it is not Kokoro.
// FAKE_MLX_LOG: append {pid, args, origins} per start and {request} per speech call.
// FAKE_MLX_CRASH: exit at once. FAKE_MLX_LOAD_MS: how long GET / answers 503.
const { appendFileSync } = require("node:fs");
const { createServer } = require("node:http");

const args = process.argv.slice(2);
const arg = (name) => args[args.indexOf(name) + 1];
const log = (o) => process.env.FAKE_MLX_LOG && appendFileSync(process.env.FAKE_MLX_LOG, JSON.stringify(o) + "\n");
log({ pid: process.pid, args, origins: process.env.MLX_AUDIO_ALLOWED_ORIGINS ?? null });
if (process.env.FAKE_MLX_CRASH) {
  console.error("fake: ModuleNotFoundError: No module named 'misaki'");
  process.exit(3);
}

let ready = false;
setTimeout(() => (ready = true), Number(process.env.FAKE_MLX_LOAD_MS ?? 30));

function wav(samples, rate = 24000) {
  const data = samples * 2;
  const b = Buffer.alloc(44 + data);
  b.write("RIFF", 0, "latin1");
  b.writeUInt32LE(36 + data, 4);
  b.write("WAVE", 8, "latin1");
  b.write("fmt ", 12, "latin1");
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36, "latin1");
  b.writeUInt32LE(data, 40);
  return b;
}

createServer((req, res) => {
  if (req.url === "/" && req.method === "GET") {
    res.writeHead(ready ? 200 : 503, { "content-type": "application/json" });
    return res.end(JSON.stringify({ message: "Welcome to the MLX Audio API server!" }));
  }
  if (req.url === "/v1/audio/speech" && req.method === "POST") {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      log({ request: body });
      if (body.input === "fail please") {
        res.writeHead(500, { "content-type": "application/json" });
        return res.end(JSON.stringify({ detail: "fake: synthesis error" }));
      }
      res.writeHead(200, { "content-type": `audio/${body.response_format}` });
      res.end(wav(240 * Math.max(1, String(body.input).length)));
    });
    return;
  }
  res.writeHead(404).end();
}).listen(Number(arg("--port")), arg("--host"));
