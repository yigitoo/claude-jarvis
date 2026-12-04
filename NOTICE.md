# Notice

This repository (Jarvis and the superskill skill) is MIT-licensed (see [LICENSE](LICENSE)). It adapts ideas, structure and some short passages from three MIT-licensed projects (obra/superpowers, garrytan/gstack, emilkowalski/skills), ports the Jarvis voice pill from a fourth (anomalyco/hex), and embeds a module by the same author. Material was rewritten in superskill's voice and re-organized around superskill's product-studio model (PM lead, work orders, gates); files that borrow carry a one-line "Adapted from ..." note at the bottom. The upstream license texts are reproduced below, as their licenses require.

## obra/superpowers - Copyright (c) 2025 Jesse Vincent - MIT

https://github.com/obra/superpowers

| superpowers skill | Adapted into (paths under `skills/superskill/`) |
|---|---|
| `using-superpowers` | `SKILL.md` entry rules ("route before you act") and the red-flags rationalization tables |
| `brainstorming` | `product-intake` - look before you ask, one question at a time, 2-3 approaches with a recommendation, short design doc, approval |
| `writing-plans` | `writing-plans` - plan header, right-sized tasks with files, interfaces and checkbox steps |
| `subagent-driven-development` (+ its implementer and reviewer prompts) | `orchestrating-agents`, `prompts/*-implementer.md`, `prompts/reviewer.md` - fresh subagent per task, ledger, spec + quality review, capped fix loop, "do not trust the report", DONE / DONE_WITH_CONCERNS / BLOCKED / NEEDS_CONTEXT |
| `dispatching-parallel-agents`, `executing-plans` | `orchestrating-agents` - parallel dispatch of independent work orders |
| `test-driven-development` | `test-driven-development` - the Iron Law, red-green-refactor |
| `systematic-debugging` | `systematic-debugging` - root cause first, four phases, "three failed fixes: question the architecture" |
| `verification-before-completion` | `verification-before-completion` - no completion claims without fresh evidence |
| `requesting-code-review`, `receiving-code-review` | `code-review` |
| `using-git-worktrees`, `finishing-a-development-branch` | `git-workflow` |
| plugin layout, SessionStart hook | `.claude-plugin/`, `hooks/` |

```text
MIT License

Copyright (c) 2025 Jesse Vincent

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## garrytan/gstack - Copyright (c) 2026 Garry Tan - MIT

https://github.com/garrytan/gstack

| gstack skill / doc | Adapted into (paths under `skills/superskill/` unless noted) |
|---|---|
| `office-hours` | `product-intake`, `product-discovery` - challenge the premise, find the better product inside the request |
| `autoplan`, `plan-ceo-review`, `plan-eng-review`, `plan-design-review`, `plan-devex-review` | `plan-review`, `prompts/plan-reviewer.md` - multi-lens plan review that brings only taste and scope calls to the user, wired into Gate B |
| `review` (and the review panel) | `code-review` - specialist lenses, AUTO-FIXED vs ASK classification |
| `qa`, `qa-only` | `browser-qa` - real-browser QA, regression test per bug |
| `ship`, `document-release`, `land-and-deploy`, `canary`, `benchmark`, `build-check`, `retro` | `shipping-releases`, `operations-sre`, `templates/pr-body.md` (evidence "receipt"), `templates/retro.md` |
| `careful`, `guard` | `hooks/` (repo root) - destructive-command guard, on by default (`hooks/guard.mjs`, `hooks/guard.test.mjs`) |
| `ETHOS.md` | `docs/PHILOSOPHY.md` - measure, delete what loses, keep passive context small |

superskill does not include gstack's browser daemon, binaries or any material gstack itself derived from third parties.

```text
MIT License

Copyright (c) 2026 Garry Tan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## yigitoo/ui-taste - Copyright (c) 2026 Yiğit Gümüş - MIT

https://github.com/yigitoo/ui-taste

Embedded as the sibling skill `skills/ui-taste/` (a copy of the upstream skill, extended here with a routing section to the focused motion and polish skills, `references/skill-flow.md`, `references/polish-cheatsheet.md` and an expanded `references/libraries/sonner.md`; those additions are adapted from emilkowalski/skills, below). Same author and license as superskill. ui-taste does not bundle or redistribute the code of the UI libraries it describes; those keep their own licenses - see `skills/ui-taste/references/licensing.md`.

## emilkowalski/skills - Copyright (c) 2026 Emil Kowalski - MIT

https://github.com/emilkowalski/skills

Adapted into generic, user-centred skills: person-branded framing, first-person anecdotes and "initial response" scripts were removed, the router was rewritten to route by the user's situation and ask when it is unclear, and descriptions follow this pack's "Use when ..." convention. Files carry an "Adapted from emilkowalski/skills ..." line.

| emilkowalski/skills | Adapted into (paths under `skills/`) |
|---|---|
| `animate`, `choreograph`, `gestures`, `review-animations`, `improve-animations`, `find-animation-opportunities`, `remove-animations`, `animation-performance`, `fix-layout-shift` (incl. `scripts/shifts.cjs`), `break-ui`, `prototype`, `pick-ui-library`, `learn-taste`, `animation-vocabulary`, `apple-design` | same-named skills, with their companion files moved to `references/` |
| `emil-design-eng` | `design-engineering` (+ `references/craft.md`) |
| `ask-emil` | `ui-taste/references/skill-flow.md` and section 9 of `ui-taste/SKILL.md` (situation-based router) |
| `ask-sonner` (+ `API.md`) | `ui-taste/references/libraries/sonner.md` |
| `mobile-native`, `animate-expo` (+ `RECIPES.md`), `write-swift` | `mobile-and-pwa/references/native-feel.md`, `expo-motion.md`, `swift.md` |
| `ui-cheatsheet.md`, `performance-cheatsheet.md` | `ui-taste/references/polish-cheatsheet.md` |

```text
MIT License

Copyright (c) 2026 Emil Kowalski

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## anomalyco/hex - Copyright (c) 2026 Christopher Langton - MIT

https://github.com/anomalyco/hex

The Jarvis app's voice pill is a TypeScript port of Hex's Dot scope. Each ported file carries a header comment naming its Hex source.

| Hex source | Ported into (paths under `apps/jarvis-app/src/features/voice/pill/`) |
|---|---|
| `src/rune_hud/dot_scope/scope.rs` (simulation, look tests), `src/rune_hud/dot_scope.rs` (`Tuning` defaults) | `scope.ts`, `scope.test.ts` - fixed 240 Hz step, two voices with envelope and kick, braided helix traces, outward history, phosphor, (brightness, freshness) per dot, Sweep and Flow processing, the done wipe |
| `src/rune_hud/dot_scope.rs` (`AutoLevel`, `loudness`, `fixed_level`) | `autoLevel.ts` |
| `src/rune_hud/spring.rs` | `spring.ts`, `spring.test.ts` |
| `palette` in `scope.rs` | `palette.ts` (the warm pair is replaced by Jarvis's ember) |
| dot pass of `src/rune_hud.wgsl` | `pillRenderer.ts` (dot radius, alpha curve, two-tone core, halo and glow, drawn with Canvas 2D) |

```text
MIT License

Copyright (c) 2026 Christopher Langton

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Ideas and inspiration (no code reused)

- [garrytan/gbrain](https://github.com/garrytan/gbrain) (MIT) - the idea of a Markdown "brain" (pages with frontmatter and wikilinks) shared across assistants, used by the Jarvis daemon's brain. Idea only; no gbrain code or text is included.
- [hsynozdamar-byte/open-playgrounds](https://github.com/hsynozdamar-byte/open-playgrounds) - inspiration for controlling coding agents remotely. No code is included.
- [anomalyco/hex](https://github.com/anomalyco/hex) (MIT) - inspiration for local voice input. The Jarvis daemon's speech module (`apps/jarvis-daemon/src/speech/`) follows Hex's documented design: a pinned, sha256-verified model catalog, one owner process for the model, and its Silero VAD settings (threshold 0.4, 160 ms minimum speech). Its optional Hex provider is a client of Hex's documented local API. The daemon side includes no Hex code; the Jarvis app's voice pill does (see the anomalyco/hex section above).

## Speech engine and models (downloaded at runtime, not bundled)

- [ggml-org/whisper.cpp](https://github.com/ggml-org/whisper.cpp) - Copyright (c) 2023-2026 The ggml authors - MIT. The daemon runs the user-installed `whisper-server` binary as a separate process; no whisper.cpp code is included in this repository.
- Whisper model weights from [ggerganov/whisper.cpp on Hugging Face](https://huggingface.co/ggerganov/whisper.cpp) (OpenAI Whisper, MIT), and Silero VAD from [ggml-org/whisper-vad](https://huggingface.co/ggml-org/whisper-vad) ([snakers4/silero-vad](https://github.com/snakers4/silero-vad), MIT). They are downloaded on request by `jarvis speech download` and verified against pinned sha256 hashes.
- [anomalyco/transcribe.cpp](https://github.com/anomalyco/transcribe.cpp) - Copyright (c) 2026 The transcribe.cpp authors - MIT. The opt-in Parakeet provider runs the user-built `transcribe-cli` binary as a separate process; no transcribe.cpp code is included in this repository.
- Parakeet weights: [nvidia/parakeet-unified-en-0.6b](https://huggingface.co/nvidia/parakeet-unified-en-0.6b), governed by the [NVIDIA Open Model License](https://www.nvidia.com/en-us/agreements/enterprise-software/nvidia-open-model-license/), as GGUF files from [handy-computer/parakeet-unified-en-0.6b-gguf](https://huggingface.co/handy-computer/parakeet-unified-en-0.6b-gguf) (same license). They are downloaded only when the user runs `jarvis speech download parakeet-unified-en-...`, verified against pinned sha256 hashes, and never bundled.

## Standards

Standards cited in the skills (OWASP, OpenAPI, IETF RFCs, W3C WCAG, DORA, Conventional Commits, SemVer, Keep a Changelog and others) are referenced and summarized, not reproduced. They belong to their respective owners.
