# Study: anomalyco/hex vs Jarvis voice

Reference clone: `/tmp/claude-0/s/838893576904/scratchpad/ref/hex` (HEAD `43d797c`, Hex 3.6.0).
Ours: `/home/user/superskill/apps/{jarvis-app,jarvis-desktop,jarvis-daemon}`.
Hex paths below are relative to the clone. Jarvis paths are relative to `apps/`.

## TL;DR

- **Did we use Hex's source? No.** `NOTICE.md:96` and `README.md:362` call Hex "inspiration for local voice input. No code is included." Nothing in the repo matches Hex identifiers (`dot_scope`, `rune_hud`, `t422`). The *idea* is the same: a dark dot-matrix voice pill under the menu bar. The code and the maths are separate. Ours is mirrored FFT bars. Hex's is a braided oscilloscope with phosphor and springs.
- **The user is right that we missed the quality.** Hex is a ~490k-line native Rust voice appliance. Its STT runs locally (transcribe.cpp/ggml on Metal/Vulkan). It has Silero VAD, streaming Parakeet, CGEventTap hold-to-talk, paste at the cursor, and a GPU-shaded HUD with spring physics. Jarvis voice is ~1.2k lines of TS on the browser's **Web Speech API**. That means **cloud STT** (Google in Chrome, Apple in Safari), it does not work offline, and **it may not exist at all in the Tauri WKWebView**, as our own `jarvis-app/README.md:122` admits. The daemon does no speech. The desktop app does no audio.
- **License:** Hex is **MIT** (`LICENSE`, (c) 2026 Christopher Langton). We may copy or port code if we keep the copyright and permission notice. Model weights are *not* MIT. Each has its own licence (CC BY 4.0, CC BY-SA 4.0, Apache-2.0, per `THIRD_PARTY_NOTICES.md`). Hex downloads them and does not ship them.
- **Recommendation:** add a local STT engine **owned by the daemon**. It is a native sidecar (whisper.cpp `whisper-server` now, possibly a transcribe.cpp helper later) behind one `SpeechEngine` interface, so the phone over Tailscale gets local STT too. In parallel, move desktop capture, hold-to-talk and pill levels into the Tauri shell. Support "use installed Hex" as an optional provider, not the default. Port Hex's Dot scope simulation and springs to TS for the pill, with attribution.

---

## 1. How Hex works, concretely

### 1.1 Shape of the codebase

- One Rust binary `hex` (`Cargo.toml`, edition 2024). The workspace crates are `crates/{console,router}`. `crates/{capture,capture-core}` are the Annotate screen capture, not voice.
- UI is **Rune**, Anomaly's own wgpu UI kit (`rune`, `rune-kit`, `rune-theme-opencode`, `rune-motion` git deps). It is not a webview. The desktop surfaces are `src/{rune_ui,rune_hud,macos_rune,windows,linux,desktop}/`.
- STT runtime: the **`transcribe-cpp` 0.4.1** crate, patched to `github.com/anomalyco/transcribe.cpp@762cd9f`. It is ggml-based and runs Parakeet TDT, Whisper, Qwen3-ASR, SenseVoice, Cohere, Nemotron, Granite and Silero VAD from **GGUF** files (`Cargo.toml` `[patch.crates-io]` comment lists their patches: Parakeet vocabulary rescoring, Metal idle residency, and others). Metal on macOS, Vulkan on Linux (`.cargo/config.toml` limits shader types). There is an optional `transcribe-rs` ONNX path for benchmarks only.
- Audio: `cpal` 0.18, `rubato` (resample), `hound` (WAV), `rustfft`. On macOS there is an optional AVAudioEngine voice-processing input (`src/audio/voice_processing.rs` + `src/voice_processing.swift`, guarded by `native/voice_processing_guard.m`).
- Apple Speech is also a model option, through `SpeechAnalyzer`/`SpeechTranscriber` (`src/apple_speech.swift:103-176`). It is on-device and is *not* `SFSpeechRecognizer` server mode.
- Settings and docs: `AGENTS.md` (invariants), `docs/design-system.md` (tokens, capsule grammar), `docs/streams.md`, `docs/specs/local-transcription-service.md`, `docs/perf.md`, `ROADMAP.md`.

### 1.2 Dictation pipeline (hold, speak, release, paste)

1. **Shortcut.** `src/suppression/tap.rs` uses macOS **CGEventTaps** (key, observation and HID taps, re-enabled when macOS disables them, with an App Nap opt-out). That allows modifier-only and sided bindings. The machines live in `src/recognition/hotkeys.rs` (Dictation, Second, Raw, CapsLock, Extra). Modes are **Hold** (default, `app_settings.rs:505`) or **Tap/Toggle**. A **300 ms hold threshold** separates a tap from a hold (`audio/output_ducking.rs`, `docs/streams.md`). Escape cancels a hold only once it is past the threshold (`recognition.rs:1072,1756`).
2. **Capture.** `src/audio/` keeps one stream that it reopens on route changes (`routes.rs`, `recovery.rs`, `interruption.rs`). Capture is "lossless against UI, context, inference, and paste stalls" with bounded queues (`AGENTS.md`). Latency tricks:
   - `audio/linger.rs` keeps the mic open for a while after a dictation, so the next one starts instantly.
   - `audio/output_ducking.rs` lowers other audio after the hold threshold.
   - `audio/idle_sleep.rs` holds an IOKit no-idle-sleep assertion while recording.
   - `dictation/release_tail.rs` waits for the tail audio after key-up, so the last word is not clipped.
   - `HEX_AUDIO_FIXTURE=<wav>` feeds fixture audio for tests.
3. **VAD.** `src/transcription/speech_detector.rs` runs **Silero VAD v6.2 GGUF** (`handy-computer/silero-vad-v6.2-gguf`, downloaded lazily). The threshold is **0.4** (not 0.5, so whispers at -43 dBFS pass). Minimum speech is **160 ms** (not 250, so "Ok" survives). This keeps silence away from models that hallucinate on it. Without the model it falls back to a level gate. `transcription/pause_segmenter.rs` cuts audio at pauses: 20 ms frames, 12 dB over an adaptive floor, -55 dBFS absolute.
4. **Engine.** There is exactly one `TranscriptionEngine` thread that owns the loaded model (`src/transcription/engine*`, `AGENTS.md` "single model owner"). Meetings, Annotate and `/streams` yield to dictation. Dictation always comes first (`docs/streams.md` "Scheduling").
5. **Streaming.** The default English model, **Parakeet Unified English** (`handy-computer/parakeet-unified-en-0.6b-gguf`, Q8_0, 731 MB), "writes while you talk, so the text is ready when you let go" (README). Partials are published to the HUD through `src/dictation/live_text.rs`. That text is provisional and is never pasted.
6. **Output pipeline.** `src/dictation/processor*`, `text_replacements.rs`, `filler_words.rs`, `numbers.rs`, `spoken_formatting.rs`, `spoken_symbols.rs`, `english_casing.rs`, `modes/` (per app or website), plus user QuickJS transforms in `~/.config/hex/hex.config.ts` (`src/personal_commands/`) and an optional OpenCode rewrite.
7. **Vocabulary.** `src/dictation/vocabulary.rs` keeps up to 500 terms, each with up to 16 "sounds like" spellings. Parakeet gets *decoder biasing* (`transcription_bias`, max 128 terms, a transcribe.cpp patch). Whisper and Qwen get it as an initial prompt (`transcription_prompt`). After the run, `correct_sounds_like` fixes the leftovers.
8. **Paste at cursor.** `src/paste.rs` + `src/paste/macos*`:
   - write to the clipboard and post Cmd-V;
   - restore the old clipboard with a generation guard (`paste/clipboard_restore.rs`: pasteboard change count, waiting for the target to read a promised paste);
   - optionally bring the original app back first (`paste/return_to_app.rs`);
   - handle macOS 27.3's split "post events" grant with a specific HUD message (`POST_EVENT_REFUSED`);
   - Option-Shift-V pastes the last dictation again (`dictation/paste_last.rs`).
9. **History.** 7-day retention by default. Audio is **never persisted** by default (`AGENTS.md` privacy).

### 1.3 Models and download

- The catalog is `src/transcription/artifacts.rs` + `definitions.rs`. Every artifact is **pinned by HF repo, revision, byte size and sha256**, for example `PARAKEET_V3_ARTIFACT` 739,508,576 B and Whisper large-v3-turbo Q8_0 886,381,824 B. Downloads go through `src/net` (ureq + native-tls) with file locks and fsync (`transcription/models.rs` uses `fs2`, `sha2`, `durable`).
- Language matters for us. **Parakeet v3 has no Turkish** (`PARAKEET_V3_LANGUAGES`, artifacts.rs:7). Turkish is in **Qwen3-ASR** (`QWEN_LANGUAGES`), **Nemotron 3.5** and Whisper. Our wake-word list has Turkish variants (`wakeWord.ts`), so Parakeet alone will not do for this user.

### 1.4 The pill / HUD

- Files:
  - `src/rune_hud.rs` (overlay host, event pump);
  - `src/rune_hud/dot_scope.rs` (tuning, auto level);
  - `src/rune_hud/dot_scope/scope.rs` (simulation, ~1000 non-test lines);
  - `src/rune_hud.wgsl` (677-line fragment shader);
  - `src/rune_hud/spring.rs` (analytic damped spring);
  - `src/rune_hud/hud_placement.rs` (below the menu bar, in the menu bar, or out of the notch);
  - `src/rune_hud/classic.rs` (old capsule);
  - `src/rune_hud/hover_lock.rs` (Labs: Lock/Submit buttons);
  - `src/dictation/indicator.rs` (event model).
- Window: click-through, never focused. It is a **nonactivating panel** on macOS, layer-shell on Wayland, override-redirect on X11 and a topmost no-activate tool window on Windows (`rune_hud.rs` header). Window 320x128 pt on macOS, 304x80 elsewhere. Default placement is under the menu bar on the screen with the pointer.
- Events (`indicator.rs:29-74`): Holding, Started, Meter (about 100 Hz, RMS→dBFS), Submitted, Transcribing, Processing, Discarded, Cancelled, JobCompleted/Cancelled/Failed, Failed{message}. Stages in `scope.rs`: Recording, Processing, Done, Failed.
- **Dot scope** (`dot_scope.rs` `Tuning::default`):
  - 43x9 dots at 2.6 pt pitch on a **112x26 pt** plate while recording, which morphs to **76 pt** while processing;
  - the simulation steps at a fixed **240 Hz** (`scope.rs:10`), so every frame rate draws the same picture;
  - two "voices" with asymmetric envelope (attack 35 ms, release 95 ms), an energy reservoir and a spring "kick" on rises (`Voice::step`);
  - four-component braided **helix traces** (`SPEEDS/BASE/SPATIAL`);
  - voice **history travelling outward from the centre at 150 pt/s**, with a **0.6 s phosphor tail**;
  - each dot carries (brightness, freshness), so the shader draws a two-tone base/core.
- **Auto level** (`dot_scope.rs` `AutoLevel`): it tracks the speaker's peak (attack 40 ms, release 3 s) and the room floor (falls in 0.3 s, rises over 6 s). The peak is kept at least 16 dB above the room and a -60 dBFS noise floor, so quiet and loud mics look alike and silence is never boosted to full.
- **Processing looks:** Sweep, Flow (default, light flows through the turning braid) and Pulse. Done clears the field **from the middle out** as the plate collapses. Failed turns coral.
- **Palette** (`scope.rs` `palette`): warm pearl ("you") while recording, cooling to agent blue while processing, coral on failure. The plate is `rgb(17,17,20)` at 0.94 with a white rim at 11% and a 50% shadow. The HUD is always dark.
- **Motion** (`spring.rs`): SwiftUI-style springs (ω = 2π/duration, ζ = 1 - bounce). `MORPH = 0.30 s, bounce 0.15` for width, walls and scale. Opacity, softness and colour use the same time with no bounce. It enters from a 30 pt start width, scale 0.9 and 3 pt blur. Reduce Motion becomes a 0.16 s crossfade (`REDUCED_FADE`).
- **Shader** (`rune_hud.wgsl`): SDF rounded-box plate and the notch "island" with concave fillets, tanh shadow falloff, rim, top glint, **dithering** against banding, and sRGB-correct premultiplied output.
- **HUD Lab** edits 26 knobs live and saves them to `dot-scope.json`. There are tests for the look itself (`scope.rs:1120+`, for example `silence_draws_a_resting_braid_and_the_voice_widens_it` and `done_clears_from_the_middle_out_for_every_look`).
- **Design system** (`docs/design-system.md`): a 4 pt scale, a concentric radius rule (`R_inner = R_outer - inset`, enforced at compile time), capsule radius 14, sentence case and one accent per screen. Golden PNG tests (`tests/golden/`) are rendered headless (`--snap`).

### 1.5 macOS integration, permissions, packaging, perf

- **Permissions UX:** `native/permission_guide.m` (Obj-C). It opens the right System Settings pane and shows a floating guide panel. A tile "flies" from the click in Hex's window to its slot in the guide, so the eye follows it into System Settings. It reopens Settings up to twice if it is closed underneath the guide. It covers Accessibility, Microphone, System Audio and Screen Recording.
- **`macos/HexMicrophoneDriver`:** a virtual audio driver (for meetings and call capture).
- **Signing:** `.github/release/sign-macos.sh` signs inside-out with Developer ID, hardened runtime and secure timestamp, then notarizes and staples, then builds the DMG with a custom background (`packaging/macos/dmg`). Entitlements (`.github/release/hex.entitlements`) are audio-input, apple-events and calendars, with **no sandbox**. Build jobs have no secrets; sign jobs sparse-checkout only `.github/release/`.
- **Perf:** `perf/*.bench.ts` (dictation, idle, interaction, launch, listening) driven by `strobe` through AccessKit keys, A/B against `origin/dev` (`docs/perf.md`).
- **Local API for third parties:**
  - `docs/streams.md`: `POST /streams`, push 16 kHz f32le/s16le, SSE `partial{stable,tentative}/segment/final`, 10 s lease, one live stream, dictation-first scheduling;
  - `docs/specs/local-transcription-service.md`: `POST /transcriptions` (WAV), `/models/{id}/prepare`, discovery file `~/Library/Application Support/hex/local-api.json` holding `{port, token, apiVersion}`, and an embedded mode `hex service --embedded` that prints a ready JSON line, uses stdin as its lifetime lease, and takes a bearer token;
  - TS SDK `@kitlangton/hex` (`sdk/typescript`). Its README says the "bundled native helper is not published yet".

### 1.6 What is reusable under the license

| Thing | License | Reusable? |
|---|---|---|
| All Hex source (Rust, WGSL, Swift, Obj-C, TS SDK, docs) | MIT (root `LICENSE`) | **Yes.** Copy or port, keeping "Copyright (c) 2026 Christopher Langton" and the MIT text in `NOTICE.md`. We must then **change `NOTICE.md:96` ("No code is included")**. |
| `transcribe.cpp` (anomalyco fork / handy-computer) | Not in this tree. Verify upstream before linking. | Probably (ggml ecosystem is MIT). **Check first.** |
| Parakeet, Whisper, Qwen3-ASR and other GGUF weights | Per model: NVIDIA Parakeet CC BY 4.0, Orukeet CC BY-SA 4.0, Cleanup tagger / CAM++ Apache-2.0, and so on (`THIRD_PARTY_NOTICES.md`) | Download at runtime as Hex does, show attribution, do not bundle the CC BY-SA ones. |
| Lucide/Feather icons | ISC/MIT | We already use lucide. |
| `resources/audio/*.mp3` cue sounds | Not singled out in notices, so presumably root MIT | Plausible. Confirm provenance before shipping. |
| Rune UI kit | Separate repo (`anomalyco/rune`) | Irrelevant to a React/Tauri stack. Do not take it. |

What is *worth* taking:
- `dot_scope/scope.rs` + `dot_scope.rs` `AutoLevel` + `spring.rs`, ported to TS (~600 TS lines);
- the speech-detector thresholds (0.4 / 160 ms);
- the hold threshold (300 ms) and the release-tail idea;
- the clipboard-restore policy;
- the local API shapes (`/streams` SSE partials with `stable`/`tentative`) as the design for our own daemon endpoint;
- the pinned-artifact catalog pattern (repo, revision, bytes, sha256).

---

## 2. Our voice stack today vs Hex

### 2.1 What we have

- **STT engine: browser Web Speech API only.**
  - `jarvis-app/src/features/voice/recognition.ts` wraps `SpeechRecognition ?? webkitSpeechRecognition` with `interimResults=true`.
  - `useDictation.ts` does push-to-talk dictation; `composer/hooks/usePushToTalk.ts` has a 400 ms hold threshold on the *on-screen mic button* only.
  - `wakeSession.ts` / `useWakeWord.ts` / `wakeWord.ts` implement the "wake word": a continuous recognizer restarted every 400 ms after the browser ends it, string-matching the first word against `["jarvis","carvis","cervis",...]`.
  - `speech.ts` uses `speechSynthesis` for replies.
- **Daemon:** no speech at all. `grep` over `jarvis-daemon/src` finds no audio, STT or Whisper code. The dependencies are Hono, MCP SDK and Claude agent SDK.
- **Desktop (Tauri):** no audio code.
  - `src-tauri/src/voice.rs` is a 5-state owner/transition reducer.
  - `windows/voice_pill.rs` creates a 236x64 window that loads `<daemon>/voice` over HTTP, placed top-centre of the work area.
  - `windows/chrome.rs::voice_pill_window` makes it transparent, always on top, on all workspaces, `focusable(false)` and `accept_first_mouse`.
  - `shortcuts.rs` registers **only `Alt+Space` for the HUD**. There is no dictation hotkey and no hold-to-talk.
  - `Info.plist` declares `NSSpeechRecognitionUsageDescription`, which only matters for Apple's recognizer.
- **Pill:**
  - `pill/dotGrid.ts` is pure maths: 48x7 dots at 2.5 px with 1.5 px gaps on a **220x52** pill, AnalyserNode FFT → 24 mirrored bands, gate 0.32, attack 45 / release 170 ms, a Gaussian sweep for thinking, and a synthetic sine wave for replying.
  - `pill/pillRenderer.ts` draws in Canvas2D with 16 alpha buckets.
  - `pill/useMicLevels.ts` uses a Web Audio analyser on `micStream.ts`'s shared stream.
  - `pill/VoicePill.tsx` runs the rAF loop.
  - `VoiceStage.tsx` shows a big transcript above the pill plus a caption.
  - Motion is `styles/motion.css` `.jv-pill-in`: one 180 ms CSS `@starting-style` scale-in.
  - Tokens are in `styles.css:76-81` (`--pill-bg oklch(.16)`, ember dots).

### 2.2 Head to head

| | Jarvis today | Hex |
|---|---|---|
| STT engine | Browser Web Speech (vendor cloud: Google in Chrome, Apple in Safari/iOS) | Local GGUF models via transcribe.cpp (Metal/Vulkan). Apple SpeechAnalyzer optional. |
| Works in our Tauri app? | **Uncertain to no.** WKWebView may lack `webkitSpeechRecognition`. `README.md:122` admits it and falls back to "type instead". | n/a (native) |
| Offline | **No.** `RECOGNITION_ERRORS.network` exists for a reason. | **Yes**, after the one-time model download |
| Latency (release to text) | Network-bound. Interim results arrive as the vendor sends them. The final usually lands 0.5-1.5 s after stop. Not measured here. | Parakeet streaming: text is ready at release. Offline models decode a clip in a few hundred ms on Apple Silicon. Benchmarked in `perf/dictation.bench.ts`. |
| VAD / hallucination guard | None of our own. We trust the vendor. | Silero VAD + level gate + pause segmenter |
| Vocabulary | None. Project and agent names get misheard. | 500 terms, decoder bias (Parakeet) or prompt (Whisper/Qwen), sounds-like fix-ups |
| Hold-to-talk | On-screen mic button only (400 ms threshold) | System-wide CGEventTap, modifier-only keys, 300 ms threshold, Escape cancel, tap/toggle mode |
| Output | Text goes into the composer, then becomes a task | Paste at cursor in any app, clipboard restore, paste-last, per-app modes, transforms |
| Wake word | Continuous cloud STT plus first-word string match. Restarts every 400 ms. Paused when the page is hidden. Costly and leaky. | None (a deliberate product choice) |
| Mic handling | `getUserMedia` with echo cancellation, noise suppression and AGC. **The desktop pill window opens its own mic** (`VoicePillScreen` → `useMicLevels`) separately from whoever is recognizing. | One capture owner. Device route recovery, voice isolation, linger, ducking, idle-sleep inhibit. |
| Overlay window | WebView window loaded over HTTP from the daemon on first show (cold React boot). Shows and hides abruptly. NSWindow, not a nonactivating panel. | Prewarmed GPU overlay. Nonactivating panel. Click-through. Notch and menu-bar placements. |
| Permission UX | Plist strings plus browser error text ("Allow it in your browser's site settings"). That is wrong advice inside the desktop app. | Native guide panel with deep links and a flying tile. Specific failures (macOS 27.3 post-events) are named in the HUD. |
| Tests | Unit tests for maths and reducers (`dotGrid.test.ts`, `voiceMode.test.ts`, `voice.rs` tests) | Plus goldens, look tests, fixtures and strobe perf benches |

What we have that Hex does not: **agent semantics** (thinking while a task runs, replying while TTS speaks), a phone client, and approvals. Hex's pill only knows recording, processing and done/failed. Keep our phases. They are the right product idea.

---

## 3. Pill quality gap (visual and interaction)

1. **Animation model.** Ours eases each column toward an FFT target, so it reads as an equaliser. Hex simulates a *signal*: braided helix traces, voice history travelling outward, phosphor persistence, and a kick spring on syllable onsets. Theirs looks alive at rest (a "resting braid" that breathes on `BREATH_PERIOD` 5.5 s). Ours at rest is a flat dim line (`IDLE_LINE 0.28`).
2. **Gain.** Ours uses a fixed analyser window from -90 to -25 dB with a 0.32 gate. A quiet MacBook mic barely lights it and a headset saturates it. Hex's `AutoLevel` fixes exactly this.
3. **States and transitions.**
   - Ours: 3 modes. The phase switches instantly. The pill does not morph.
   - The native pill window `hide()`s with **no exit animation**, and the first show waits on an HTTP page load.
   - No "transcribing" state between release and text. No "done" or "failed" state.
   - Hex: Recording, Processing, Done, Failed. Width springs 112 to 76 pt. Enters from 30 pt with scale 0.9 and blur 3. Done collapses from the middle out. Failed fades to coral. All on one 0.30 s / 0.15-bounce spring family. Reduce Motion becomes a 0.16 s fade (ours turns into a still frame, which is fine).
4. **Colour semantics.** Ours is ember everywhere. Hex shifts temperature by who is "talking": warm for you, cool for the agent, coral for failure. This fits our listening/thinking/replying phases even better than it fits Hex.
5. **Sizing.** Our pill is **220x52 CSS px with a 190x26 dot field**. Hex's plate is **112x26 pt**, with ~400 smaller dots (43x9 at 2.6 pt pitch) against our 336 (48x7 at 4 px pitch). Ours is twice as tall and the dots are coarse. Under the menu bar it reads as a widget, not an instrument. The big size suits `VoiceStage` in-app. The native overlay should be about 120-140x28-32.
6. **Materials.**
   - Ours: flat `oklch(.16)` fill, 1 px border, CSS shadow, plus an ember radial "glow" div in-app only.
   - Hex: premultiplied SDF plate, a light rim inside the edge and a dark one outside, top glint, tanh contact shadow and dithering. Dots are two-tone (base and core by freshness), so the newest sound is brighter and whiter.
   - Our 16 alpha buckets of one colour flatten all of that.
7. **Interaction.**
   - Ours: the whole pill is a "stop" button. That is reasonable, but the window is not a nonactivating panel, so a click may activate Jarvis and steal focus from the app the user was in.
   - Hex: click-through by default. In Labs, a Lock button appears on hover while you hold, and becomes Submit once hands-free, using region-only input so focus never moves.
8. **Live text.** Hex shows provisional text beside the plate (`live_text.rs`, `rune_ui/live_text.rs`). Our native pill shows none; only the in-app `VoiceStage` does.

---

## 4. Integration plan: local STT in Jarvis

Constraints:
- The phone (PWA over Tailscale) and the Mac app both need voice.
- The user speaks Turkish and English, so Parakeet alone is out (no Turkish).
- `packages/protocol` is frozen and additive only.
- The daemon is Node.

### Option A: native sidecar run by the daemon (whisper.cpp now, transcribe.cpp later)

- **Engine.**
  - Start with `whisper-server` from **whisper.cpp** (MIT; Metal on Apple Silicon; HTTP `/inference`; reads WAV; takes `prompt` for vocabulary and `language`).
  - Model: `ggml-large-v3-turbo-q5_0` (~550 MB) or q8_0 (~880 MB) for tr+en, with **Silero VAD** (whisper.cpp supports `--vad`).
  - Later, swap in a small Rust helper on `transcribe-cpp` (Hex's runtime) for streaming Parakeet in English and Qwen3-ASR 0.6B for tr. Use Hex's embedded-helper protocol: stdin lease plus a single `{"type":"ready",url,token}` stdout line (`docs/specs/local-transcription-service.md`).
- **Daemon** (`jarvis-daemon/src/speech/`, new):
  - `engine.ts` owns one child process: spawn lazily, keep it warm, kill on idle after N minutes, restart with backoff. Mirror Hex's "single model owner".
  - `models.ts` keeps a pinned catalog (url, revision, bytes, sha256), downloads resumably to `~/.jarvis/models`, and verifies the hash.
  - Routes:
    - `POST /v1/speech/transcriptions`: WAV body, `language`, returns `{text, segments, durationMs}`. Raise Hono's `bodyLimit` for this route only.
    - `GET /v1/speech/status`: model state and download progress.
    - Optional `WS /v1/speech/stream`: 16 kHz PCM in, `partial{stable,tentative}` and `final` out, copying Hex's `/streams` event shapes.
  - Vocabulary: workspace, agent and project names from the daemon's own state, plus user terms, sent as the Whisper prompt.
- **App** (`jarvis-app/src/features/voice/`):
  - Add `engine.ts` with a `SpeechEngine` interface: `start()`, `stop() -> Promise<text>`, `onPartial`. It has two implementations: `webSpeechEngine` (today's `recognition.ts`) and `daemonEngine`.
  - Add `pcmCapture.ts`: an AudioWorklet on `micStream.ts`'s stream that downsamples to 16 kHz mono and feeds both the uploader and the pill's levels. This removes the second mic open.
  - `useDictation.ts` and `wakeSession.ts` pick the engine from settings and capability (daemon `status.ready`) and fall back to Web Speech.
- **Pros.** One engine serves the Mac app *and* the phone (audio goes only to the user's own Mac over Tailscale). `getUserMedia` works in WKWebView where Web Speech does not. It is fully offline. Turkish works.
- **Cons.**
  - The daemon must ship or download a per-arch native binary. whisper.cpp releases provide prebuilt macOS binaries, or we build in CI.
  - The first run needs a ~0.5-0.9 GB download with progress UI.
  - Without the WS route, offline Whisper has no true streaming partials, so the release-to-text delay is one decode (roughly 0.2-0.6 s for a 5-10 s clip on M-series with turbo q5; measure it).
- **Size:** M-L. About 600-900 lines of TS across daemon and app, plus CI for the binary.

### Option A' (desktop-only variant): STT inside the Tauri process

The same engine as an in-process Rust crate in `src-tauri` (`whisper-rs` or `transcribe-cpp`), with `cpal` capture.
- Best desktop latency, and it enables system-wide paste-at-cursor.
- It does nothing for the phone and duplicates the engine if A also exists.
- Use the Tauri side for **capture, hotkey and pill**, not for inference. Send PCM to the daemon's engine over loopback.

### Option B: piggyback on an installed Hex

- Detect `~/Library/Application Support/hex/local-api.json`, check `GET /health` and `apiVersion`, then:
  - `POST /transcriptions?model=<held>&language=tr` with WAV, or
  - `/streams` (16 kHz push, SSE partials, `finish`) per `docs/streams.md`.
- Alternatively spawn `hex service --embedded` through `@kitlangton/hex`. Its README says the helper is not published standalone, so it needs `Hex.app` installed.
- **Pros.** Zero model work. Best-in-class models, vocabulary and streaming Parakeet. MIT client code.
- **Cons.**
  - It hard-depends on a third-party app being installed and running.
  - Only one live stream exists, and **Hex's own dictation pre-empts us** ("dictation always comes first"), so Jarvis waits while the user dictates elsewhere.
  - `/streams` needs a GGUF model already loaded by Hex's dictation (`503 model-not-loaded`) and refuses mismatched models (`409 model-mismatch`).
  - `apiVersion` can churn.
  - The phone can only reach it through the daemon anyway.
  - The token lives in a file we read; that is fine on the same user account.
- **Size:** S as an extra provider (~150 lines in `jarvis-daemon/src/speech/providers/hex.ts`).

### Option C: stay on Web Speech, just polish

This does not answer the user's complaint. It stays cloud-only, does not work offline, and is broken in WKWebView. Reject it, but keep Web Speech as the last fallback.

### Recommendation

1. Build **A**, with Whisper large-v3-turbo + Silero VAD through `whisper-server` behind `SpeechEngine`. Ship it.
2. Add **B** as an opt-in provider: "Use Hex if installed". Same interface, detected automatically, preferred only when the user turns it on.
3. Move desktop capture, the hold-to-talk hotkey and the pill levels into **Tauri** (the capture half of A'). Keep inference in the daemon.
4. Later, replace whisper-server with a transcribe.cpp helper for streaming Parakeet (en) and Qwen3-ASR (tr), using Hex's embedded protocol. Then the "text ready on release" quality matches Hex.
5. Wake word: drop the cloud-STT wake loop on desktop. Options:
   - **openWakeWord**, which ships a pretrained "hey jarvis" model. The code is Apache-2.0; the **pretrained models are CC BY-NC-SA**, so that is non-commercial only. Verify before use.
   - VAD-gated short Whisper decodes on the daemon, matching "jarvis".
   - Keep Web Speech wake on the phone only.

---

## 5. Prioritized upgrade list

P0 = voice works on the desktop at all, locally. P1 = it feels like Hex. P2 = polish.

| # | Pri | File(s) | Change | Size |
|---|---|---|---|---|
| 1 | P0 | `jarvis-daemon/src/speech/{engine,models,routes}.ts` (new), `jarvis-daemon/src/http/app.ts` (mount, per-route body limit) | Sidecar `whisper-server` lifecycle (lazy spawn, warm, idle kill), pinned model catalog with sha256 and resumable download, `POST /v1/speech/transcriptions`, `GET /v1/speech/status` | L (~500 lines) |
| 2 | P0 | `packages/protocol` (additive) | Types for speech status, transcription result, and later stream events (`partial{stable,tentative}`, `final`, `error`), copied from Hex's `/streams` | S |
| 3 | P0 | `jarvis-app/src/features/voice/engine.ts` (new), `recognition.ts`, `useDictation.ts`, `wakeSession.ts` | `SpeechEngine` interface. Daemon engine first, Web Speech fallback. `useDictation` stops treating "unsupported" as final when the daemon engine is ready. | M (~250) |
| 4 | P0 | `jarvis-app/src/features/voice/pcmCapture.ts` (new, AudioWorklet), `micStream.ts`, `pill/useMicLevels.ts` | One capture graph produces 16 kHz mono PCM and an RMS→dBFS meter. The pill reads the meter and no longer runs its own analyser. | M (~150) |
| 5 | P0 | `jarvis-desktop/src-tauri/src/shortcuts.rs`, `actions.rs`, `bridge.rs`/`bridge.js` | Register a dictation chord (for example Option+Shift+Space) and use **`ShortcutState::Released`** for hold-to-talk with a 300 ms threshold (tap = toggle). Emit `voice-hold {down/up}` to the main window. Escape cancels. Modifier-only keys (Fn, Right-Option) need a CGEventTap (`rdev`/objc2) plus Accessibility; defer that. | S-M |
| 6 | P0 | `jarvis-desktop/src-tauri/src/windows/voice_pill.rs` | **Prewarm** the pill window hidden at startup, so the first show is not an HTTP page boot. Delay `hide()` until the page reports its exit animation is done, or 250 ms. | S |
| 7 | P0 | `jarvis-desktop/src-tauri/src/windows/chrome.rs` | Make the pill a **nonactivating NSPanel** (`tauri-nspanel` or objc2: `NSWindowStyleMaskNonactivatingPanel`, `canBecomeKey=false`, level `.statusBar`), so a click never steals focus from the user's app | S |
| 8 | P1 | `jarvis-app/src/features/voice/pill/scope.ts` (new; port of Hex `dot_scope/scope.rs` + `AutoLevel`), `dotGrid.ts` | Fixed 240 Hz sim, two voices with envelope and kick, braided traces, outward history at 150 pt/s, 0.6 s phosphor, (brightness, freshness) per dot, auto level (peak/room, 16 dB min span, -60 dBFS floor). Keep `dotGrid.ts`'s thinking/replying generators or replace them with Flow/Pulse. **Add the MIT notice for Hex to `NOTICE.md` and fix line 96.** | M (~600) |
| 9 | P1 | `jarvis-app/src/features/voice/pill/spring.ts` (new; port `spring.rs`), `VoicePill.tsx` | Analytic spring, `MORPH {0.30 s, 0.15}`, `REDUCED_FADE 0.16 s`. Animate pill width per phase (listening wide, thinking or transcribing narrow), enter from 30 px with scale 0.9 and blur 3, exit collapse, done wipe from the middle. Drop the CSS `.jv-pill-in` for the pill. | M (~200) |
| 10 | P1 | `voiceMode.ts`, `jarvis-desktop/src-tauri/src/voice.rs`, `ui/src/bridge-types.ts`, `shared/lib/desktopShell` | Add phases `transcribing` (release → text), `failed` (with a message) and a brief `done`. Additive in the bridge. Map `failed` to coral and show the reason. | S |
| 11 | P1 | `pill/pillRenderer.ts`, `styles.css:76-81` | Two-tone dots (base/core by freshness) instead of 16 single-colour alpha buckets. Temperature by phase: warm ember for you, cool for the agent (thinking/replying), coral for failure. Plate rim (inner light hairline, outer dark) and top glint in CSS. Optional WebGL path (port `rune_hud.wgsl` dot pass) only if Canvas2D shows banding. | M |
| 12 | P1 | `pill/dotGrid.ts` `PILL`/`GRID`, `voice_pill.rs` `SIZE` | Native overlay pill about **136x32** with a denser field (about 44x9 at ~2.6 px pitch). Keep the large size only inside `VoiceStage`. | S |
| 13 | P1 | Daemon `speech/vocabulary.ts` (new) | Whisper `prompt` from workspace, repo and agent names plus user terms (Hex `vocabulary.rs` model: term + sounds-like, max 128 biased). Post-fix sounds-like spellings. | S |
| 14 | P1 | `jarvis-daemon/src/speech/vad` (via `whisper-server --vad` or Silero GGUF) | VAD threshold 0.4 and minimum speech 160 ms (Hex's tuned values). Drop clips with no speech before decoding, which kills "Thank you." hallucinations. | S |
| 15 | P2 | `pill/VoicePillScreen.tsx`, `voice_pill.rs` | Live provisional text beside or under the pill in the native window (grow the window height). Never paste it. | M |
| 16 | P2 | `jarvis-daemon/src/speech/providers/hex.ts` (new) | Optional Hex provider: read `local-api.json`, check `apiVersion`, `/transcriptions` or `/streams`. Handle `stream-busy`, `model-not-loaded` and `model-mismatch` by falling back. | S |
| 17 | P2 | `jarvis-app/src/features/voice/recognition.ts` `RECOGNITION_ERRORS`, desktop onboarding (`ui/src/view.ts`, `commands/onboarding.rs`) | Desktop-specific permission copy and a button that opens `x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone`. Show mic and model-download state in onboarding. Stop telling desktop users to edit "browser site settings". | S |
| 18 | P2 | Wake word (`useWakeWord.ts`, daemon) | Replace the cloud-STT restart loop on desktop with a local detector (openWakeWord "hey jarvis": check the NC licence on its weights) or VAD + short local decode. Keep the phone on Web Speech. | M |
| 19 | P2 | Start/stop cue sounds (`speech.ts` or a new `cues.ts`) | Short cues on hold start and submit, like Hex's `resources/audio`. Confirm their provenance or make our own. | S |
| 20 | P2 | Tests: `pill/scope.test.ts`, daemon `speech/*.test.ts` | Port Hex's look tests (silence = resting braid, the voice widens it, processing irons it flat, done clears from the middle, failure is coral). Engine tests with a fixture WAV (Hex's `HEX_AUDIO_FIXTURE` idea). A latency check: release-to-text p50 on a 5 s clip. | M |

Order to ship: 1-4 (local STT works on the phone and in the webview), then 5-7 (desktop hold-to-talk without focus theft), then 8-12 (the pill looks like an instrument), then the rest.

Blunt bottom line: today "voice" on the Mac app depends on an API the webview may not have, sends audio to a vendor cloud, and draws an equaliser. Hex's MIT code tells us exactly how to fix the pill. A daemon-owned whisper.cpp sidecar fixes the engine for both the phone and the desktop without making Hex a hard dependency.
