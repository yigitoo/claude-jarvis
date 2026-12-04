/**
 * Pinned model catalog. Every entry names an exact Hugging Face revision, size and
 * sha256 (taken from the repo's LFS pointers via the HF API). A file is only marked
 * verified when its sha256 matches the pinned value; an entry whose hash could not be
 * verified must carry `sha256: null` and can never be verified or downloaded.
 * Never fill in a hash that was not read from the source.
 */
export interface CatalogEntry {
  id: string;
  name: string;
  kind: "whisper" | "vad" | "parakeet";
  /** Hugging Face repository (owner/name). */
  repository: string;
  /** Commit the URL is pinned to. */
  revision: string;
  filename: string;
  bytes: number;
  sha256: string | null;
  license: string;
  /** Languages it is recommended for. */
  languages: readonly string[];
  multilingual: boolean;
}

/** ggerganov/whisper.cpp at the commit the hashes below were read from (MIT, OpenAI Whisper weights). */
const WHISPER_CPP_REPO = "ggerganov/whisper.cpp";
const WHISPER_CPP_REVISION = "5359861c739e955e79d9a303bcbc70fb988958b1";
/** ggml-org/whisper-vad: Silero VAD converted for whisper.cpp (MIT). */
const WHISPER_VAD_REPO = "ggml-org/whisper-vad";
const WHISPER_VAD_REVISION = "9ffd54a1e1ee413ddf265af9913beaf518d1639b";

/**
 * handy-computer/parakeet-unified-en-0.6b-gguf: transcribe.cpp's own GGUF port of
 * nvidia/parakeet-unified-en-0.6b (NVIDIA Open Model License). Sizes and sha256 are the
 * lfs.oid values from https://huggingface.co/api/models/handy-computer/parakeet-unified-en-0.6b-gguf/tree/<revision>.
 */
const PARAKEET_UNIFIED_REPO = "handy-computer/parakeet-unified-en-0.6b-gguf";
const PARAKEET_UNIFIED_REVISION = "843b1b175ace04f5a89d379c79e2518c0d065b25";
const NVIDIA_OPEN_MODEL_LICENSE = "NVIDIA Open Model License";

/** Turkish and English are the languages this install is tuned for; Whisper also detects ~100 others. */
const TR_EN = ["tr", "en"] as const;

export const SPEECH_CATALOG: readonly CatalogEntry[] = [
  {
    id: "large-v3-turbo-q5_0",
    name: "Whisper large-v3-turbo (q5_0)",
    kind: "whisper",
    repository: WHISPER_CPP_REPO,
    revision: WHISPER_CPP_REVISION,
    filename: "ggml-large-v3-turbo-q5_0.bin",
    bytes: 574_041_195,
    sha256: "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2",
    license: "MIT",
    languages: TR_EN,
    multilingual: true,
  },
  {
    id: "small-q5_1",
    name: "Whisper small (q5_1)",
    kind: "whisper",
    repository: WHISPER_CPP_REPO,
    revision: WHISPER_CPP_REVISION,
    filename: "ggml-small-q5_1.bin",
    bytes: 190_085_487,
    sha256: "ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb",
    license: "MIT",
    languages: TR_EN,
    multilingual: true,
  },
  {
    id: "silero-v5.1.2",
    name: "Silero VAD v5.1.2",
    kind: "vad",
    repository: WHISPER_VAD_REPO,
    revision: WHISPER_VAD_REVISION,
    filename: "ggml-silero-v5.1.2.bin",
    bytes: 885_098,
    sha256: "29940d98d42b91fbd05ce489f3ecf7c72f0a42f027e4875919a28fb4c04ea2cf",
    license: "MIT",
    languages: [],
    multilingual: true,
  },
  {
    id: "parakeet-unified-en-q8_0",
    name: "Parakeet Unified EN 0.6B (Q8_0)",
    kind: "parakeet",
    repository: PARAKEET_UNIFIED_REPO,
    revision: PARAKEET_UNIFIED_REVISION,
    filename: "parakeet-unified-en-0.6b-Q8_0.gguf",
    bytes: 731_357_568,
    sha256: "4b50b6dd862bf6e346929aaf4f5eaacec003bfa3f56462d6c874b41ef2f38795",
    license: NVIDIA_OPEN_MODEL_LICENSE,
    languages: ["en"],
    multilingual: false,
  },
  {
    id: "parakeet-unified-en-q4_k_m",
    name: "Parakeet Unified EN 0.6B (Q4_K_M)",
    kind: "parakeet",
    repository: PARAKEET_UNIFIED_REPO,
    revision: PARAKEET_UNIFIED_REVISION,
    filename: "parakeet-unified-en-0.6b-Q4_K_M.gguf",
    bytes: 477_274_496,
    sha256: "a8bf3de2b393bd14ead5a858c3748d5e3b07a20fdeabdd3b498fba4f463fa929",
    license: NVIDIA_OPEN_MODEL_LICENSE,
    languages: ["en"],
    multilingual: false,
  },
];

export const DEFAULT_WHISPER_MODEL_ID = "large-v3-turbo-q5_0";
export const DEFAULT_VAD_MODEL_ID = "silero-v5.1.2";
export const DEFAULT_PARAKEET_MODEL_ID = "parakeet-unified-en-q8_0";

export const downloadUrl = (e: CatalogEntry): string => `https://huggingface.co/${e.repository}/resolve/${e.revision}/${e.filename}`;

/** Read-only view of a catalog (tests inject their own entries). */
export class ModelCatalog {
  constructor(readonly entries: readonly CatalogEntry[] = SPEECH_CATALOG) {}

  get(id: string): CatalogEntry | undefined {
    return this.entries.find((e) => e.id === id);
  }

  ids(): string[] {
    return this.entries.map((e) => e.id);
  }
}
