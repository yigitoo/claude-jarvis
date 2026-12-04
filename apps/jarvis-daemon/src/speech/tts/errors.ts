import { ProblemCode, ServiceError } from "../../errors.js";

/**
 * Install hint for Kokoro through mlx-audio. The server entry point needs the `server` extra
 * (fastapi, uvicorn, webrtcvad) and Kokoro needs misaki for text processing; Spanish, French,
 * Hindi, Italian and Portuguese also use espeak-ng (README and pyproject.toml of Blaizzy/mlx-audio,
 * VOICES.md of hexgrad/Kokoro-82M).
 */
export const KOKORO_INSTALL_HINT =
  'Install mlx-audio with its server extra and misaki: `uv tool install --prerelease=allow "mlx-audio[server]" --with misaki` (or `pip install "mlx-audio[server]" misaki`); for es/fr/hi/it/pt also `brew install espeak-ng`. Then set speech.tts.binaryPath (the mlx_audio.server executable) or speech.tts.python if it is not on PATH.';

/** Pre-downloads the weights and a voice with mlx-audio's own CLI (flags from mlx_audio/tts/generate.py). */
export const kokoroDownloadHint = (model: string, voice: string): string =>
  `Download the model once: \`mlx_audio.tts.generate --model ${model} --text "Hello" --voice ${voice} --lang_code ${voice.charAt(0)}\` (about 330 MB into the Hugging Face cache).`;

export const ttsUnavailable = (detail: string): ServiceError => new ServiceError(503, ProblemCode.ttsUnavailable, "Text-to-speech unavailable", detail);

export const ttsLanguageUnsupported = (lang: string, languages: readonly string[]): ServiceError =>
  new ServiceError(422, ProblemCode.ttsLanguageUnsupported, "Language not supported by the voice engine", `Kokoro cannot speak "${lang}" (it speaks ${languages.join(", ")}). Use the browser's speechSynthesis for this language.`);

export const ttsFailed = (detail: string): ServiceError => new ServiceError(502, ProblemCode.ttsFailed, "Speech synthesis failed", detail);
