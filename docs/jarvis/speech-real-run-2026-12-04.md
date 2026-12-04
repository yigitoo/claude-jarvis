# Jarvis speech-to-text: real run, 2026-12-04

Until this run the daemon's speech path had only been tested with fakes (`test/fixtures/fake-whisper-server.mjs`, `fake-transcribe-cli.mjs`). This page records a run with real binaries, real models and real audio, the bugs it found, and what is still unverified. Nothing below is reconstructed: every transcript and timing was copied from command output.

## Machine and versions

| What | Version |
| --- | --- |
| Machine | Linux 6.18 x86_64, 4 vCPU Intel Xeon @ 2.10 GHz, no GPU (CPU backend only) |
| Toolchain | gcc 13.3.0, cmake 3.28.3, Node v24.23.0, ffmpeg 6.1.1, espeak-ng 1.51 |
| superskill | `3a590409cabf61e53473e39fd55f8635f840be8d` plus the fixes below |
| whisper.cpp | tag `v1.9.6`, commit `96ec4d9823e9d0211944172da35f9f29134af990`, `whisper-server` built with `cmake -B build -DCMAKE_BUILD_TYPE=Release -DWHISPER_BUILD_TESTS=OFF && cmake --build build -j4 --target whisper-server` (ggml CPU backend, `-march=native`) |
| transcribe.cpp | `anomalyco/transcribe.cpp` at `5700f127e38dd53c4735ea23ef743b4b538eacd4` (the commit `test/fixtures/fake-transcribe-cli.mjs` cites; the code pins no commit), `transcribe-cli` built with `cmake -B build -DCMAKE_BUILD_TYPE=Release && cmake --build build -j4 --target transcribe-cli` (CPU only, "no BLAS found - decoder uses scalar fallback") |

## Models (downloaded by `jarvis speech download`, sha256 checked)

`jarvis speech download` verified each file against the pinned catalog hash and wrote the `.verified.json` receipt. The hashes were checked again independently with `sha256sum`; all match `src/speech/catalog.ts`.

| Catalog id | Bytes | sha256 | Download + verify (wall) |
| --- | --- | --- | --- |
| `small-q5_1` | 190,085,487 | `ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb` | 3.3 s (together with the VAD model) |
| `silero-v5.1.2` | 885,098 | `29940d98d42b91fbd05ce489f3ecf7c72f0a42f027e4875919a28fb4c04ea2cf` | (same command) |
| `parakeet-unified-en-q4_k_m` | 477,274,496 | `a8bf3de2b393bd14ead5a858c3748d5e3b07a20fdeabdd3b498fba4f463fa929` | 6.3 s |
| `large-v3-turbo-q5_0` | 574,041,195 | `394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2` | 7.3 s (through the running daemon) |

Total downloaded: about 1.24 GB. The Q8_0 Parakeet GGUF (731 MB) was not downloaded.

## Test audio

| File | Source | Expected text |
| --- | --- | --- |
| `en.wav` (7.33 s) | `espeak-ng -v en-us -s 150` | "The quick brown fox jumps over the lazy dog. Please open the superskill project and run the tests." |
| `tr.wav` (6.97 s) | `espeak-ng -v tr -s 140` | "Merhaba, bugün hava çok güzel. Lütfen projeyi aç ve testleri çalıştır." |
| `jfk.wav` (11.0 s) | `samples/jfk.wav` from whisper.cpp v1.9.6 (John F. Kennedy's 1961 inaugural address, a US government work in the public domain) | "And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country." |
| `silence.wav`, `en-22k.wav` | `ffmpeg` (3 s of silence; `en.wav` resampled to 22.05 kHz) | empty; same as `en.wav` |

The espeak clips were converted with `ffmpeg -i in.wav -ar 16000 -ac 1 -c:a pcm_s16le out.wav`. espeak-ng is robotic speech, which is harder than a human voice for these models, particularly in Turkish.

## Commands

```sh
export JARVIS_HOME=$PWD/home       # temp home; config.json: speech.binaryPath = <whisper.cpp>/build/bin/whisper-server
npm run build -w apps/jarvis-daemon
J="node apps/jarvis-daemon/bin/jarvis.mjs"
$J speech download small-q5_1 silero-v5.1.2
$J speech status
$J speech test en.wav; $J speech test tr.wav; $J speech test tr.wav --language tr; $J speech test jfk.wav
$J speech download parakeet-unified-en-q4_k_m
# speech.provider = "parakeet", speech.language = "en",
# speech.parakeet.model = "parakeet-unified-en-q4_k_m", speech.parakeet.binaryPath = <transcribe.cpp>/build/bin/transcribe-cli
$J speech test en.wav; $J speech test tr.wav --language tr
$J start --port 17877 &
curl -X POST "http://127.0.0.1:17877/_admin/speech/transcriptions?language=tr" \
  -H "x-jarvis-admin: $(cat $JARVIS_HOME/admin.secret)" -H "Content-Type: audio/wav" --data-binary @tr.wav
```

The admin route (`/_admin/speech/transcriptions`, the one the CLI uses) was exercised; `/v1/speech/transcriptions` without a device token answered 401.

The daemon started whisper-server with exactly these arguments (from `ps`), which the real binary accepted (its `--help` lists all of them, and the server log showed `whisper_vad: VAD is enabled` and `model version: 5.1.2`):

```
whisper-server --host 127.0.0.1 --port <free> -m <home>/models/ggml-large-v3-turbo-q5_0.bin --vad --vad-model <home>/models/ggml-silero-v5.1.2.bin --vad-threshold 0.4 --vad-min-speech-duration-ms 160
```

## Results (after the fixes)

Latency is the curl `time_total` for one request to the running daemon, or the CLI's own `took`. whisper-server stayed warm between requests.

### whisper-server, `small-q5_1`

| Clip | Request | Transcript | Language | Latency |
| --- | --- | --- | --- | --- |
| en.wav | auto (first request, includes spawn) | the quick brown fox jump over the lazy dog. Please open the super skill project, and run the tests. | en | 7.1 s |
| en.wav | auto, warm | (same) | en | 7.6 s |
| en.wav | `en-US` | (same) | en | 3.9 s / 4.9 s |
| jfk.wav | auto | and so my fellow Americans, ask not what your country can do for you, ask what you can do for your country. | en | 7.8 s |
| jfk.wav | `en` | (same) | en | 4.6 s |
| tr.wav | `tr` | Merhaba, bugün hava çok güzel. Lütfen projeyi aç ve tezledi çalıştır. | tr | 4.2 s |
| tr.wav | auto | Merhaba, bugyun hava csokgyűzel, Lütfem rogélye ács, vettes légy a lősdör | hu | 7.9 s |

The small model misdetects the espeak Turkish clip as Hungarian; with `language=tr` it gets every word but one ("tezledi" for "testleri").

### whisper-server, `large-v3-turbo-q5_0` (the default model)

| Clip | Request | Transcript | Language | Latency |
| --- | --- | --- | --- | --- |
| en.wav | auto (first, includes spawn) | The quick brown fox jumps over the lazy dog Please open the super skill project and run the tests | en | 37.1 s |
| en.wav | auto, warm | (same) | en | 36.8 s |
| jfk.wav | auto | And so, my fellow Americans, ask not what your country can do for you, ask what you can do for your country. | en | 37.1 s |
| tr.wav | auto | Merhaba, bugün hava çok güzel. Lütfen projeyi aç ve testleri çalıştır. | tr | 35.6 s |
| tr.wav | `tr` | Merhaba, bugün hava çok güzel. Lütfen projeyi aç ve testleri çalıştır. | tr | 18.2 s |

large-v3-turbo detects Turkish correctly and transcribes it exactly, but on this 4-core CPU it is slower than real time, and `auto` roughly doubles the time. On a CPU-only machine, set `speech.language`.

### Parakeet via transcribe-cli, `parakeet-unified-en-q4_k_m` (`speech.provider: "parakeet"`, `speech.language: "en"`)

| Clip | Request | Engine | Transcript | Latency |
| --- | --- | --- | --- | --- |
| en.wav | default (`en`) | parakeet | The quick brown fox jumps over the lazy dog. Please open the super skill project and run the tests. | 0.70 s (CLI: 0.69 s) |
| jfk.wav | default | parakeet | And so, my fellow Americans, ask not what your country can do for you. Ask what you can do for your country. | 0.79 s |
| en.wav | `en-US` | parakeet | (same as above) | 0.67 s |
| tr.wav | `tr` | whisper-server (fallback) | Merhaba, bugün hava çok güzel. Lütfen projeyi aç ve tezledi çalıştır. | 3.7 s (CLI: 4.3 s) |
| tr.wav | `auto` | whisper-server (fallback) | (small model, detected `hu`, as above) | 7.7 s |
| en-22k.wav | default | whisper-server (fallback: not 16 kHz) | the quick brown fox jumps over the lazy dog. Please open the super skill project and run the tests. | 4.1 s |
| tr.wav | default (`en`, no `--language`) | parakeet | Merhama, Bugun Hava Chok Guzel, Lutfen Proje Ash Metesley Chaluster. | 0.72 s |

The last row is expected behavior, not a bug: with `speech.language: "en"` a Turkish clip sent without a language goes to the English-only model. Turkish must be requested with `language=tr` (or `speech.language` left on `auto`).

The real `transcribe-cli` accepted the exact argv the engine builds (`-q -m <gguf> -l en --timestamps none -o <out.txt> <wav>`). Its stdout matched the format the parser expects (`run: ok`, then `text: ...`); silence prints `text: (empty)` and writes an `-o` file holding only a newline, which the engine turns into an empty transcript. `-q` does not silence the library's stderr lines (`parakeet: weights memory-mapped ...`, `timings: ...`); the engine ignores stderr on success. A 22.05 kHz file makes the CLI exit 1 with `wav: WAV sample rate is 22050 Hz; transcribe.cpp v1 only accepts 16000 Hz` on stderr and nothing on stdout; the engine never sends one, because it routes non-16 kHz audio to whisper-server first. Direct CLI runs: 0.77 s wall for en.wav (load 373 ms, encode 333 ms, decode 21 ms; "realtime 20x").

## Bugs found and fixed

All in `apps/jarvis-daemon/src/speech/whisper-server-engine.ts`:

1. **Wrong language reported when the request named one.** The engine reported the top entry of `language_probabilities`. whisper-server computes those in a separate detection pass, even when the language is forced: a Turkish clip decoded with `language=tr` (verbose_json `"language": "turkish"`) ranked `hu` first, so the daemon answered `"language": "hu"`. Now a named language is reported as requested, and for `auto` the `language` field (the language it decoded in) is mapped to its code with the full whisper.cpp language table (the old map knew 13 names, so "hungarian" came back as the word `hungarian`). The old test `spawns lazily ...` asserted the bug (`language=tr` -> `"en"`); it now expects `"tr"`.
   Tests: `whisper-server verbose_json (recorded from a real run) > reports the requested language, not the detection pass's top guess`, `... > maps the decoded language name to a code for auto, including names outside the old short list`; updated `WhisperServerEngine lifecycle > spawns lazily on the first request with loopback, model and VAD flags` and `speech-routes ... > downloads a pinned model (202 + progress), then transcribes through whisper-server with the vocabulary`.
2. **Newlines inside transcripts.** whisper-server ends each segment with `\n` (`output_str` in `examples/server/server.cpp`) and segments can split a word (`lé\ngy`). The engine only trimmed the ends, so the app got `"...lazy dog.\n Please open..."`. Newlines are now dropped; each segment that starts a word carries its own leading space.
   Test: `whisper-server verbose_json (recorded from a real run) > joins segments without the newlines whisper-server puts after each one`.
3. **Region tags broke whisper-server.** The protocol accepts `en-US`, and the engine forwarded it. whisper-server validates the language only at startup, so per request it decoded with no valid language: `?language=en-US` on en.wav returned mixed-script garbage ("trabalh jä fingers (S) technicians ...") after 64.5 s. The engine now sends the primary subtag (`en`); the same request then returned the right text in 3.9 s.
   Test: `whisper-server verbose_json (recorded from a real run) > sends whisper-server the primary language subtag, which is all it understands`.
4. **Wasted detection pass on every request.** Because of (1), the language probabilities were not needed, but whisper-server computes them unless asked not to. Sending `no_language_probabilities=true` cut a warm `small-q5_1` request for jfk.wav with `language=en` from 7.7-7.9 s to 4.5 s (three direct requests each).
   Test: `whisper-server verbose_json (recorded from a real run) > asks whisper-server to skip the language-probability pass`.

Not a code bug, but noted: on CPU, `auto` makes whisper.cpp run detection before decoding (large-v3-turbo: about 36 s with `auto`, 18 s with `tr`). The README now says to set `speech.language` on CPU-only machines.

No change was needed in `binary.ts`, `catalog.ts`, `model-store.ts`, `providers/parakeet.ts` or the CLI: binary lookup by `speech.binaryPath` and `speech.parakeet.binaryPath`, sha256 verification, the VAD flags and the transcribe-cli argv and parser all worked against the real binaries.

## Recorded fixtures

Real outputs from this run are in `apps/jarvis-daemon/test/fixtures/recorded/` and are used by the tests:

- `whisper-server-tr-language-tr.json`, `whisper-server-tr-language-auto.json`: verbose_json from whisper-server v1.9.6 + small-q5_1 + Silero VAD for tr.wav (with language probabilities).
- `whisper-server-jfk-no-language-probabilities.json`: jfk.wav with `language=en` and `no_language_probabilities=true`.
- `transcribe-cli-jfk.stdout.txt`, `transcribe-cli-silence.stdout.txt`: transcribe-cli stdout for jfk.wav and silence (`speech-parakeet.test.ts > transcribe-cli output parsing > parses the recorded stdout of a real transcribe-cli run`). The older synthetic `SOURCE_FORMAT_STDOUT` test stays; the recorded run confirms its format.

## Checks after the fixes

- `npm test -w apps/jarvis-daemon`: 21 files, 254 tests passed (6 of them new).
- `npm run typecheck`: passed.

## Still unverified

- **macOS and Metal:** nothing ran on macOS. The Metal builds of whisper.cpp and transcribe.cpp, Homebrew's `whisper-cpp` formula and its binary names, and launchd's short `PATH` were not exercised.
- **Kokoro-82M / mlx-audio (speech out):** needs macOS arm64; not run.
- **Hex provider:** needs the Hex app; not run.
- **Parakeet Q8_0** (the default `speech.parakeet.model`): not downloaded; only Q4_K_M ran. Its catalog hash is unchecked by this run.
- **Human Turkish speech:** only espeak-ng Turkish was used. A real speaker would be a better test of auto-detection with `small-q5_1`.
- **Resumed downloads:** every download finished in one go, so the HTTP Range resume path did not run against Hugging Face.
- **The phone app path** (`/v1/speech/transcriptions` with a paired device token) was only checked to reject an unauthenticated request; the transcription itself went through the admin route.
