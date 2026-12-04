import { ProblemCode, ServiceError } from "../errors.js";

/** Install hint shown whenever whisper-server cannot be found. */
export const INSTALL_HINT = "Install whisper.cpp: `brew install whisper-cpp` (macOS/Linux Homebrew), or build it from https://github.com/ggml-org/whisper.cpp and set `speech.binaryPath` in config.json.";

/** Install hint shown when the Parakeet provider is selected but transcribe-cli cannot be found. */
export const PARAKEET_INSTALL_HINT =
  "Build transcribe.cpp (https://github.com/anomalyco/transcribe.cpp: `cmake -B build && cmake --build build`), then put build/bin/transcribe-cli on PATH, set JARVIS_TRANSCRIBE_CLI, or set `speech.parakeet.binaryPath` in config.json.";

export const downloadHint = (modelId: string): string => `Run \`jarvis speech download ${modelId}\` (or POST /v1/speech/models/${modelId}/download).`;

export const speechDisabled = (): ServiceError => new ServiceError(503, ProblemCode.speechUnavailable, "Speech is disabled", "Set speech.enabled to true in config.json.");

export const binaryMissing = (): ServiceError => new ServiceError(503, ProblemCode.speechUnavailable, "whisper-server not found", INSTALL_HINT);

export const modelMissing = (modelId: string): ServiceError =>
  new ServiceError(503, ProblemCode.speechModelMissing, "Speech model not installed", `Model ${modelId} is not downloaded and verified. ${downloadHint(modelId)}`);

export const speechFailed = (detail: string): ServiceError => new ServiceError(502, ProblemCode.speechFailed, "Transcription failed", detail);

export const unsupportedAudio = (detail: string): ServiceError => new ServiceError(415, ProblemCode.unsupportedMediaType, "Unsupported audio", detail);
