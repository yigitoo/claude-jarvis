# jarvis-daemon

Jarvis is a small local service plus a `jarvis` CLI. It lets your phone drive Claude Code (and optionally Codex, Gemini CLI or OpenCode) on your own computer. You talk to the Jarvis PWA (`apps/jarvis-app`). The daemon runs the agent in a workspace you allowed and streams progress back. Risky tool calls wait for you to approve them on the phone.

- The HTTP API is defined in `packages/protocol`, the single source of truth. Every input is validated with its zod schemas, and errors are RFC 9457 `application/problem+json`.
- The daemon binds **127.0.0.1:7777** by default. The supported remote path is **Tailscale Serve** (HTTPS inside your tailnet). It never binds `0.0.0.0` unless you pass `--lan`, and `--lan` prints a loud warning.

## Quick start

Requires Node >= 20 and a signed-in Claude Code (`claude` once, or `ANTHROPIC_API_KEY`).

```sh
npm install && npm run build            # repo root (npm workspaces)
npm link -w @superskill/jarvis-daemon   # puts `jarvis` on your PATH

jarvis workspace add ~/code/my-app --name "My app"   # existing folders are allowed only from the CLI
jarvis doctor                                        # checks Node, agents, Tailscale, config
jarvis start                                         # 127.0.0.1:7777
```

In a second terminal, publish the daemon inside your tailnet over HTTPS. This follows the syntax at https://tailscale.com/kb/1242/tailscale-serve.

```sh
tailscale serve --bg 7777                 # shorthand for: tailscale serve --bg --https=443 http://127.0.0.1:7777
tailscale serve status                    # shows https://<machine>.<tailnet>.ts.net
jarvis config set publicUrl https://<machine>.<tailnet>.ts.net   # optional: auto-detected via `tailscale status --json`
```

To stop publishing, run `tailscale serve --https=443 off`; `tailscale serve reset` clears every Serve config. Do **not** use `tailscale funnel`, because it exposes Jarvis to the public internet.

Pair the phone:

```sh
jarvis pair
```

This prints a QR code for `<publicUrl>/#pair=<CODE>`. The code is 8 characters, single use, and valid for 5 minutes. Below the QR it prints:

- the code itself;
- `jarvis://pair/<CODE>`, a one-click hand-off to the Jarvis desktop app.

Scan the QR on a phone that is on your tailnet. Then use **Add to Home Screen** so the PWA gets a stable origin and microphone permission.

### Running as a service

- **macOS:** `service/com.superskill.jarvis.plist` is a per-user LaunchAgent. Install steps are in the file's header.
- **Linux:** `service/jarvis.service` is a systemd **user** unit. Install it with `systemctl --user enable --now jarvis`.

Both run as you, never as root, and both bind loopback only.

## CLI

| Command | What it does |
| --- | --- |
| `jarvis start [--port N] [--lan]` | Runs the daemon in the foreground. On Ctrl-C, running tasks are marked failed with a clear message. |
| `jarvis pair` | Asks the running daemon for a one-time pairing code and prints the QR, URL and `jarvis://pair/<CODE>`. |
| `jarvis devices [revoke <id>]` | Lists paired devices with their last-seen time, or revokes one. Revocation applies to the next request. |
| `jarvis run "<task>" [--project P] [--mode M] [-c ID\|last] [--on HOST]` | Runs a task from the terminal and asks approvals there; `-c` continues a chat (same project and agent, `last` = the newest finished one); `--on` runs it on a server's Jarvis over SSH. |
| `jarvis tasks [list] \| show <id> \| cancel <id>` | Lists recent chats, one row each with its project (`--status`, `-p PROJECT`, `--limit`), prints one task's prompt, reply and time, or cancels a queued or running one. |
| `jarvis artifacts [list] \| show <id>` | Lists what agents made (reports, tables, charts, pages); prints a report or table in the terminal, points pages and charts at the app. |
| `jarvis approvals [list] \| allow <id> [--remember] \| deny <id> [-m "why"]` | Lists the steps waiting for approval with their risk and time left, and answers one from the terminal. |
| `jarvis schedule list\|run\|pause\|resume` | Lists the app's schedules with their next run, starts one now, or pauses and resumes it. |
| `jarvis workspace add <path> [--name] \| list \| remove <id>` | Manages the folders agents may work in. |
| `jarvis action add\|list\|remove` | Manages computer actions: open-app, open-url, open-path, media, and stored tasks. |
| `jarvis brain search\|get\|add\|backlinks` | Works with the Markdown memory in `~/.jarvis/brain`. |
| `jarvis mcp` | Runs a stdio MCP server exposing `brain_search`, `brain_get`, `brain_put`, `brain_backlinks` and `show_artifact`. |
| `jarvis speech status \| download [model] \| test <file.wav> \| say "text"` | Local speech: shows engine and model state (speech-to-text and speech out), downloads pinned models (whisper, VAD, Parakeet), transcribes a WAV file, or speaks text with Kokoro (`--voice`, `--speed`, `--lang`, `--out file.wav`). See [Local voice](#local-voice). |
| `jarvis config get\|set <key> <value>` | Reads or sets `name`, `port`, `publicUrl`, `defaultAgent`, `autoApproveMedium`, `model`, `maxTurns`, `approvalTimeoutMs`, `user.name`, `speech.language` or `weather` (a city, looked up on Open-Meteo). |
| `jarvis status` / `jarvis doctor` | Shows daemon state, or a health check that also lists the agent adapters. |
| `jarvis logs [-n N] [-f]` | Prints the background service's recent output, or follows it: `~/Library/Logs/jarvis.log` on macOS, the user journal on Linux. |

The config directory is resolved in this order:

1. `$JARVIS_HOME`
2. `~/.jarvis`, if it already exists
3. `$XDG_CONFIG_HOME/jarvis`
4. `~/.jarvis`

Its contents:

- `config.json`, `devices.json` (token hashes only), `gestures.json`
- `tasks/*.json`
- `idempotency.json`
- `audit.jsonl`
- `brain/`, `artifacts/`, `models/` (speech models)
- `admin.secret`, `daemon.json`

Secret-bearing files are written with mode `0600`.

## Agents

| Agent | How it runs | Approvals |
| --- | --- | --- |
| `claude-code` (default) | Uses the Claude Agent SDK `query()`. It loads user, project and local settings, so CLAUDE.md and the superskill skill apply. The Jarvis instructions are appended to the `claude_code` preset. | Full. A `PreToolUse` hook and `canUseTool` route **every** tool call through Jarvis policy and phone approvals. |
| `codex` | `codex exec --json`. Ask and plan use `-s read-only`; build uses `-s workspace-write`. The approval policy is `never`, and Jarvis never uses full-auto or yolo. | Sandbox only; no per-tool approvals. |
| `gemini` | `gemini -p ... -o stream-json`. Ask and plan use `--approval-mode plan`; build uses `auto_edit`. Optional `--sandbox` via `agents.gemini.sandbox`. | Sandbox only. |
| `opencode` (experimental) | `opencode run --format json`. Ask and plan use `--agent plan`. Permissions are never auto-accepted. | Sandbox only. |

CLI agents have no per-tool approvals, so Jarvis cannot enforce plan mode's "write only `docs/superskill/**`" rule for them. They run plan tasks fully read-only and return the plan in their reply. They also cannot be stopped from reading a file, so before a CLI agent starts in a workspace that contains secret files (`.env`, keys, credentials), Jarvis sends one high-risk approval card naming the files. The card appears on every paired device (phone and computer), is never remembered, and denying it cancels the task.

You can set the default agent with `jarvis config set defaultAgent codex`. The phone can also choose an agent for each task.

Follow-ups resume the previous agent session. Each workspace runs one task at a time and queues the rest. Cancelling a task aborts its agent.

### Modes (Claude Code)

- **ask**: read-only tools only (Read, Grep, Glob, LS, WebSearch/WebFetch and Jarvis MCP tools).
- **plan**: read-only tools, and file writes only under `docs/superskill/**`. No shell commands that write.
- **build**: everything, gated by the risk classifier:
  - **low** risk is auto-allowed;
  - **medium** risk is auto-allowed only if `autoApproveMedium` is true (the default is false);
  - **high** risk always asks the phone.

An approval that waits 10 minutes is denied. **Remember** applies only to the same tool and command pattern, for the rest of that task.

## Brain, MCP and artifacts

The brain lives in `~/.jarvis/brain/**.md`. Pages are Markdown with frontmatter and `[[wikilinks]]`, and support keyword search and backlinks.

After each task, Jarvis writes `tasks/<date>-<slug>.md` and links it to `projects/<workspace>`. If the agent's answer ends with a `## Digest` section, Jarvis uses that section. The most relevant pages, size-bounded, are injected into each new prompt.

To use the same tools from your own agent sessions:

```sh
claude mcp add jarvis -- jarvis mcp
```

```toml
# ~/.codex/config.toml
[mcp_servers.jarvis]
command = "jarvis"
args = ["mcp"]
```

`show_artifact {title, kind, content, placement?, id?}` saves a versioned artifact under `~/.jarvis/artifacts/<id>/v<n>.<ext>`; passing `id` updates the artifact in place. When the daemon is running, the PWA is notified at once.

HTML artifacts are served at `/v1/artifacts/:id/view`. That route requires a bearer token in the `Authorization` header (never in the query string) and carries the sandbox CSP documented in the protocol.

## Local voice

The daemon owns speech-to-text, so the phone and the desktop app both get offline voice and audio never leaves your computer. It runs whisper.cpp's `whisper-server` as a single child process: started on the first request, kept warm, stopped after `speech.idleMinutes` (default 10) without requests, and restarted with backoff if it crashes. It listens on 127.0.0.1 on a random port and is never exposed.

```sh
brew install whisper-cpp        # provides whisper-server (or build whisper.cpp and set speech.binaryPath)
jarvis speech download          # selected model (large-v3-turbo q5_0, ~550 MB, Turkish + English) and Silero VAD
jarvis speech status            # engine, models, what is missing
jarvis speech test clip.wav --language tr
```

- **Binary lookup:** `speech.binaryPath`, then `PATH`, then `/opt/homebrew/bin`, `/usr/local/bin` and `/home/linuxbrew/.linuxbrew/bin`, under the names `whisper-server` and `whisper.cpp-server`.
- **Models:** a pinned catalog (Hugging Face revision, size, sha256) in `src/speech/catalog.ts`: `large-v3-turbo-q5_0` (default), `small-q5_1` (lighter) and `silero-v5.1.2` (VAD, passed as `--vad`). Downloads resume from `<file>.partial`, are checked against the pinned sha256 and moved into `models/` atomically. A file whose hash does not match is deleted and never used.
- **Vocabulary:** workspace names, brain `projects/` page titles, agent names and `speech.vocabulary` go into the Whisper prompt, so names are spelled right.
- **Language:** whisper-server gets `auto` or the primary subtag (`en-US` is sent as `en`; whisper-server does not know region tags and decodes garbage with them). A request that names a language reports that language; with `auto` the result's `language` is the one whisper-server decoded in. Jarvis sends `no_language_probabilities`, which skips a second detection pass. On a CPU-only machine, `auto` costs a detection pass: in a real run on 4 x86 cores, large-v3-turbo took about 36 s for a 7 s clip with `auto` and 18 s with `language=tr`, so set `speech.language` when you speak one language. See [the real run](../../docs/jarvis/speech-real-run-2026-12-04.md).
- **Provider:** `speech.provider` picks the engine tried first: `whisper` (default), `parakeet` or `hex`. Whatever you pick, a request it cannot take goes to whisper-server.
- **Hex (opt-in):** with `speech.provider: "hex"` (or the older `speech.hex.enabled`), a running [Hex](https://github.com/anomalyco/hex) app is tried first through its local API (`local-api.json` in Hex's data folder). If Hex is busy, has no model loaded or holds another model, the request falls back to whisper-server.
- **Config:** edit the `speech` object in `config.json`: `enabled`, `provider`, `model`, `vadModel`, `language` (`auto`, `tr`, `en`, ...), `binaryPath`, `idleMinutes`, `vocabulary`, `parakeet.{model,binaryPath}`, `hex.{enabled,model,discoveryPath}`.
- **Pinned language:** when `speech.language` is set (not `auto`), whisper-server is also started with `-l <lang>`, and a request that asks for `auto` uses it. This stops short or quiet clips from being decoded in a wrong language.

### Parakeet (opt-in, English only)

[NVIDIA Parakeet Unified EN 0.6B](https://huggingface.co/nvidia/parakeet-unified-en-0.6b) (FastConformer encoder, RNN-T decoder) runs through [transcribe.cpp](https://github.com/anomalyco/transcribe.cpp), the engine Hex uses. The weights are **English only**, so Jarvis sends a request to Parakeet only when its language (the `?language=` query, else `speech.language`) is `en` or `en-*`. Turkish, any other language and `auto` go to whisper-server, as does audio that is not 16 kHz (transcribe.cpp does not resample). Set `speech.language` to `en`, or send `?language=en`, for Parakeet to be used.

transcribe.cpp has no Homebrew formula and no HTTP server: build it from source and Jarvis runs its `transcribe-cli` once per request on a private temp file, one request at a time.

```sh
# macOS (Apple Silicon builds with Metal automatically); needs Xcode command line tools and cmake (brew install cmake)
git clone https://github.com/anomalyco/transcribe.cpp && cd transcribe.cpp
cmake -B build && cmake --build build          # produces build/bin/transcribe-cli
export JARVIS_TRANSCRIBE_CLI="$PWD/build/bin/transcribe-cli"   # or copy it onto PATH, or set speech.parakeet.binaryPath

jarvis speech download parakeet-unified-en-q8_0   # ~731 MB GGUF (parakeet-unified-en-q4_k_m: ~477 MB)
```

Then set `"provider": "parakeet"` (and `"language": "en"` if you only dictate English) in the `speech` object of `config.json`, and check `jarvis speech status`: the `parakeet` row says what is missing. The daemon runs under launchd/systemd, so prefer `speech.parakeet.binaryPath` over a shell `export`.

- **Binary lookup:** `speech.parakeet.binaryPath`, then `$JARVIS_TRANSCRIBE_CLI`, then `PATH`, then the Homebrew prefixes, under the name `transcribe-cli`.
- **Models:** `parakeet-unified-en-q8_0` (default) and `parakeet-unified-en-q4_k_m`, pinned to `handy-computer/parakeet-unified-en-0.6b-gguf` (transcribe.cpp's own GGUF port, the same Q8_0 file Hex ships).
- **Vocabulary:** the Whisper prompt is not passed to Parakeet.
- **Errors:** a missing binary or model falls back to whisper-server; a run that fails or times out is reported as `speech_failed`.
- **Tested for real:** on Linux x64 (CPU) with transcribe.cpp @ `5700f127` and the Q4_K_M GGUF, a 7 s clip took about 0.7 s end to end through the daemon. The argv and the stdout parsing are checked against a recorded run (`test/fixtures/recorded/`). macOS Metal has not been run.
- **Licenses:** the weights are under the NVIDIA Open Model License, transcribe.cpp under MIT. See [NOTICE.md](../../NOTICE.md).

| Route | What it does |
| --- | --- |
| `GET /v1/speech/status` | Engines, models (installed, verified, download progress) and a hint when not ready. |
| `POST /v1/speech/transcriptions?language=&prompt=` | WAV body (`audio/wav`, up to 25 MB). Returns `{text, language, durationMs, engine}`. |
| `POST /v1/speech/models/:id/download` | Starts a pinned download (202 with progress); poll the status route. |

All three need a device token like every other route; the CLI uses the same handlers through the local admin API. When `whisper-server` or the model is missing, the routes answer `503` with what to install or download.

### Speech out: Kokoro-82M on MLX (opt-in, Apple Silicon)

By default (`speech.tts.provider: "browser"`) the app speaks with the browser's Web Speech API (`speechSynthesis`). With `"kokoro-mlx"` the daemon speaks with [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) through [mlx-audio](https://github.com/Blaizzy/mlx-audio) (MIT). It runs mlx-audio's OpenAI-compatible `mlx_audio.server` as a child on 127.0.0.1, the same way as whisper-server: started on the first request, stopped after `speech.tts.idleMinutes` idle, restarted with backoff, with CORS narrowed (`MLX_AUDIO_ALLOWED_ORIGINS`) so web pages cannot call it.

**Kokoro has no Turkish.** Its voices cover American and British English, Spanish, French, Hindi, Italian, Brazilian Portuguese, Japanese and Mandarin ([VOICES.md](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/VOICES.md)). A request in any other language answers `422 tts_language_unsupported`, and `GET /v1/speech/tts/status` lists the languages, so the app speaks Turkish with `speechSynthesis`.

```sh
uv tool install --prerelease=allow "mlx-audio[server]" --with "misaki[en]" --with "spacy<4"    # or: pip install "mlx-audio[server]" "misaki[en]" "spacy<4"
# spacy<4: --prerelease=allow would otherwise pick a spacy 4 dev build that breaks with numpy 2
brew install espeak-ng      # only for es/fr/hi/it/pt
mlx_audio.tts.generate --model mlx-community/Kokoro-82M-bf16 --text "Hello" --voice bm_george --lang_code b   # downloads ~330 MB once
```

Then set `"tts": { "provider": "kokoro-mlx" }` in the `speech` object of `config.json` and check `jarvis speech status` (the "Speech out" lines say what is missing: not macOS arm64, mlx-audio or one of its modules missing, model not in the Hugging Face cache). Try it with `jarvis speech say "Good evening, sir." [--voice bm_george] [--speed 1] [--lang en] [--out file.wav]`.

- **Config (`speech.tts`):** `provider` (`browser` default, `kokoro-mlx`, `off`), `voice` (default `bm_george`, a British male voice; `bm_fable`, `bm_lewis`, `bm_daniel`, `am_michael`, `af_heart`, ...), `speed` (0.5 to 2), `model` (default `mlx-community/Kokoro-82M-bf16`; `-8bit`, `-6bit`, `-4bit` also exist), `binaryPath`, `python`, `idleMinutes`.
- **Lookup:** `speech.tts.binaryPath` (the `mlx_audio.server` executable), then `speech.tts.python` (run as `python -m mlx_audio.server`), then `$JARVIS_MLX_AUDIO_SERVER`, then `PATH`, `~/.local/bin` (where `uv tool install` puts it) and the Homebrew prefixes.
- **Voices and languages:** a request in a language the configured voice does not speak uses that language's own voice (French: `ff_siwis`). Plain `en` follows the voice (a `b*` voice speaks British English).
- **Setup:** `checkKokoroTts(config)` and `enableKokoroTts(config, {voice, speed})` in `src/speech/tts/setup.ts` report readiness without changing config, and switch it on.

| Route | What it does |
| --- | --- |
| `GET /v1/speech/tts/status` | `{provider, ready, engine, state, voice, speed, languages, voices, detail, hint}`. |
| `POST /v1/speech/tts` | JSON `{text (<= 1000 chars), voice?, speed?, lang?}` -> `audio/wav`. `503 tts_unavailable` when the provider is not `kokoro-mlx` or Kokoro cannot run, `422 tts_language_unsupported`, `502 tts_failed`. |

## Jarvis persona

Every agent run gets the Jarvis persona appended to its system prompt (before the mode rules): a calm, precise, dry-witted assistant that answers in the user's language, addresses the user by `user.name` (or "sir", in English only, when no name is set), never claims an action it did not take, and sends risky actions through the approval flow. The text is [src/persona/jarvis.md](src/persona/jarvis.md), read on every task.

- **Override:** put your own text in `~/.jarvis/persona.md` (the Jarvis home), or point `persona.path` in `config.json` at a file (it wins). `{{address}}` becomes the line about the user's name. `persona.enabled: false` turns it off.
- **Voice mode:** the part after `<!-- voice -->` is added only to tasks created with `source: "voice"`: one to three spoken sentences, no markdown, no code or paths read aloud, numbers said naturally, an offer to put details on screen. A user file without the marker keeps the built-in voice rules.

## Voice conversation

There is no separate chat subsystem: the app drives a spoken turn with the existing routes.

1. **Hold to talk**, record WAV, release.
2. **Transcribe:** `POST /v1/speech/transcriptions?language=auto` -> `{text, language}`.
3. **Ask:** `POST /v1/tasks` with `{workspaceId, prompt: text, mode: "ask", source: "voice"}` (and `continueTaskId` of the previous turn to keep the conversation). `ask` is read-only, so a question never changes anything. Create a `build` task only when the user asks for work (or confirms the offer Jarvis makes in ask mode); approvals still apply.
4. **Stream:** `GET /v1/events` (SSE) until `task.updated` shows a terminal status; `task.text` events carry the prose as it comes.
5. **Speak:** take `speakableText(task.result)` (protocol helper: the summary before the first heading, without markdown or code), split it with `splitSpeechSentences`, and speak sentence by sentence:
   - if `ttsSupportsLanguage(await GET /v1/speech/tts/status, lang)`, `POST /v1/speech/tts` with `{text: sentence, lang}` for each sentence, starting the next request while the current WAV plays, and play the WAVs in order from a queue;
   - otherwise (Turkish, provider `browser`, Kokoro not ready, or any request failing) speak the same sentences with `speechSynthesis` (`SpeechSynthesisUtterance` with `lang` set, e.g. `tr-TR`). Provider `off` means stay silent.
   - Stop the queue (and `speechSynthesis.cancel()`) when the user starts talking again.

Use the transcription's `language` (or the app's language) as `lang`, so Turkish questions get Turkish answers from the persona and the browser voice.

**Quick answers.** The app answers a few short spoken questions itself, without a task: the time ("saat kaç"), the date ("bugün ayın kaçı"), the weather ("hava nasıl", from `GET /v1/system/weather`), what is left of the Claude plan ("ne kadar kullanım kaldı", from the latest run's usage), what is running ("durum ne") how the last task went ("son görev ne oldu"), reads the newest reply again ("son cevabı oku", "ne dedin"), and gives a short brief of all of it when greeted on its own ("günaydın", "brief me"). "Görevi durdur" (or "stop the task") cancels the newest running task and says which one; a bare "dur" still only stops Jarvis talking. The weather city is set with `jarvis config set weather <city>`.

## Weather

`GET /v1/system/weather` returns the current weather from Open-Meteo (no key; only the coordinates are sent), cached for 10 minutes. The HUD and the app's Home show it. The place is the `weather` object in `config.json`: `place` (the name shown), `latitude`, `longitude`; it defaults to Istanbul. When Open-Meteo can't be reached the route answers 503 `weather_unavailable`.

## Security model

- **Network:**
  - Loopback by default.
  - Remote access goes through Tailscale Serve, which adds WireGuard and device identity and terminates TLS.
  - `X-Forwarded-For` is trusted only when the TCP peer is loopback, which is the case for Tailscale Serve.
- **Pairing:** 8-character codes, single use, 5-minute TTL. `/v1/pair` is rate-limited to 5 attempts per minute per IP.
- **Tokens:**
  - 32 random bytes, base64url.
  - Shown once and stored as SHA-256 hashes.
  - Compared in constant time.
  - `lastSeenAt` is tracked, and tokens can be revoked from the CLI or the phone.
  - Failed auth is rate-limited to 10 per minute per IP.
- **Browser hardening:**
  - Strict CSP and `frame-ancestors 'none'`.
  - `Referrer-Policy: no-referrer` and `X-Content-Type-Options: nosniff`.
  - CORS is same-origin only: no CORS headers are sent, and cross-origin requests that change state are rejected.
- **Workspaces:**
  - Workspaces can only be added from the CLI.
  - `open-path` actions are confined to workspaces and only open things to look at: apps, scripts and files with an execute bit are refused, since an action can be added from a paired phone.
  - Actions run with `execFile` (no shell), and URLs must be `http(s)`.
- **Local admin API (`/_admin/*`):** used by `jarvis pair`, `status`, `devices` and `mcp`. A request is accepted only if all of these hold:
  - the TCP peer is loopback;
  - it carries no proxy headers;
  - it presents the per-start secret from `admin.secret` (mode 0600), checked in constant time.

  So a phone or tailnet peer can never mint pairing codes.
- **Auditing:** an audit log records each request, approval and admin action as JSONL. Secrets are redacted from task text, tool summaries and stored results.

### Threat model

| Threat | Mitigation | Residual risk |
| --- | --- | --- |
| Stolen or unlocked phone | Run `jarvis devices revoke <id>` from the computer. High-risk tools still need an explicit approval tap, and approvals expire after 10 minutes. | Whoever holds an unlocked, paired phone can approve. Use a phone lock screen. |
| Attacker on the same LAN or Wi-Fi | The default bind is 127.0.0.1, so nothing is reachable. Over Tailscale, traffic is end-to-end encrypted and only tailnet devices can connect. | With `--lan`, traffic is plain HTTP and tokens can be sniffed. Don't use `--lan` on untrusted networks. |
| Pairing code brute force | 8 characters from a 31-symbol alphabet, a 5-minute TTL, single use, and 5 attempts per minute per IP. | Negligible. |
| Token leak (logs, screenshots, backups) | Only hashes are stored. Tokens are never put in URLs and are redacted from logs. Run `jarvis devices revoke`. | A leaked token works until it is revoked. |
| Prompt injection (a malicious repo, web page or file tells the agent to exfiltrate or destroy) | Mode policy applies: ask is read-only and plan writes only docs. High-risk commands (network uploads, `rm -rf`, `git push`, `sudo`, secret files, paths outside the workspace) always require phone approval, and the summary is shown verbatim. | Medium-risk actions you have approved, or approvals you tap carelessly. Read each approval. |
| Malicious website calls the local API (CSRF, DNS rebinding) | Bearer tokens only, with no cookies, so a rebound page has no credential to send. Foreign `Origin` headers are refused, and no CORS headers are sent. | The unauthenticated `/v1/health` and `/v1/pair` (rate-limited) remain reachable. |
| Cross-site HTML artifact | Rendered under a sandbox CSP (no network, no same-origin) and fetched with bearer auth. | None known. |
| Other local users on the computer | Files are 0600 and bound to loopback. The admin API needs the 0600 secret. | Root or your own user account is fully trusted. |
| Non-Claude agents | Each runs in its own sandbox mode and never in full-auto or yolo, but tools cannot be approved one by one. | Prefer `claude-code` for build tasks. |

## Troubleshooting

- **`jarvis pair` says the daemon is not running.** Start it with `jarvis start` or the service. `pair` talks to the daemon over loopback.
- **Phone cannot load the page.**
  - Check `tailscale serve status`, and confirm the phone is on the tailnet.
  - Check that `publicUrl` matches the `https://….ts.net` URL.
  - Open it once in Safari or Chrome before adding it to the Home Screen.
- **Microphone is blocked.** The page must be served over HTTPS, which Tailscale Serve provides. Plain `http://<lan-ip>` won't get microphone access.
- **"Claude Agent SDK native binary not found".** Reinstall dependencies on the target machine with `npm install`. The SDK binary is a platform-specific optional dependency.
- **"not signed in".** Run `claude` once (or set `ANTHROPIC_API_KEY`), then check `jarvis doctor`.
- **A task failed with "daemon restarted/stopped".** Send a follow-up; it resumes the same agent session.
- **Queued image tasks failed after a restart.** Attachments are kept in memory only, so resend them.
- **Voice says "whisper-server not found".** Run `brew install whisper-cpp`, or set `speech.binaryPath` in `config.json`. The service runs under launchd/systemd with a short `PATH`, so Jarvis also checks the Homebrew prefixes.
- **`jarvis speech status` shows `parakeet` as unavailable.** Its detail names what is missing: build transcribe.cpp and point `speech.parakeet.binaryPath` at `build/bin/transcribe-cli`, or run `jarvis speech download parakeet-unified-en-q8_0`. Turkish and `auto` requests always go to whisper-server.
- **Voice says "Speech model not installed".** Run `jarvis speech download`. An interrupted download resumes where it stopped.
- **`npm install` ERESOLVE about zod.** The repo `.npmrc` sets `legacy-peer-deps=true`. The Agent SDK imports `zod/v4`, which zod 3.25 provides.

## Development

```sh
npm test -w @superskill/jarvis-daemon        # vitest (fake agent runner, no network)
npm run typecheck -w @superskill/jarvis-daemon
npm run dev -w @superskill/jarvis-daemon      # tsx src/cli.ts start
```

The code is layered: thin HTTP routes call services, and services call stores. Adapters and action runners are registries. The clock, file paths, executor, agents and ID generator are injected in `src/daemon/container.ts`.
