#!/usr/bin/env node
// Stand-in for transcribe.cpp's transcribe-cli in tests. Its stdout follows the printf format
// strings of examples/cli/main.cpp (run_file) and examples/cli/asr.cpp (run_asr_file) in
// anomalyco/transcribe.cpp @ 5700f127e38dd53c4735ea23ef743b4b538eacd4; it is not a recording.
// FAKE_TRANSCRIBE_LOG: append {args, wav} per run. FAKE_TRANSCRIBE_FAIL: answer like a failed run.
// FAKE_TRANSCRIBE_NO_OUT: skip the -o file. FAKE_TRANSCRIBE_SLEEP_MS: hang before answering.
import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const arg = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const wav = args[args.length - 1];
const wavOk = existsSync(wav) && readFileSync(wav).subarray(0, 4).toString("latin1") === "RIFF";
if (process.env.FAKE_TRANSCRIBE_LOG) appendFileSync(process.env.FAKE_TRANSCRIBE_LOG, JSON.stringify({ args, wav: wavOk }) + "\n");

const finish = () => {
  const model = arg("-m");
  console.log(`audio: ${wav}`);
  console.log("  samples:    16000");
  console.log("  duration:   1.000 s");
  console.log("  sample rate 16000 Hz mono float32");
  console.log(`model: ${model} -> ok`);
  console.log("  backend:    cpu");
  if (process.env.FAKE_TRANSCRIBE_FAIL) {
    console.log("run: sample rate mismatch");
    console.error("fake: decode failed");
    process.exit(1);
  }
  const text = `fake parakeet|lang=${arg("-l")}|wav=${wavOk}`;
  console.log("run: ok");
  console.log(`text: ${text}`);
  console.log("  realtime:   40x (25.0 ms for 1.0 s)");
  const out = arg("-o");
  if (out && !process.env.FAKE_TRANSCRIBE_NO_OUT) writeFileSync(out, `${text}\n`);
  process.exit(0);
};

const sleep = Number(process.env.FAKE_TRANSCRIBE_SLEEP_MS ?? 0);
if (sleep > 0) setTimeout(finish, sleep);
else finish();
