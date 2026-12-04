import type { AgentRegistry } from "../agents/registry.js";
import type { BrainStore } from "../brain/brain-store.js";
import type { ConfigStore } from "../config/config.js";
import { findTranscribeCli, findWhisperServer, HOMEBREW_BIN_DIRS } from "./binary.js";
import { ModelCatalog } from "./catalog.js";
import { ModelStore, type Fetcher } from "./model-store.js";
import { defaultHexDiscoveryPath, HexEngine } from "./providers/hex.js";
import { ParakeetEngine } from "./providers/parakeet.js";
import { hexSelected, SpeechService } from "./speech-service.js";
import type { VocabularySources } from "./vocabulary.js";
import { WhisperServerEngine } from "./whisper-server-engine.js";

const MINUTE_MS = 60_000;

/** Overrides for tests (no network, no system binaries). */
export interface SpeechOverrides {
  catalog?: ModelCatalog;
  fetcher?: Fetcher;
  /** Environment used to search PATH for whisper-server and transcribe-cli. */
  lookupEnv?: NodeJS.ProcessEnv;
  binaryDirs?: readonly string[];
}

/** Vocabulary from what the daemon knows: workspaces, brain project pages, agents, user terms. */
export function daemonVocabulary(config: ConfigStore, brain: BrainStore, agents: AgentRegistry): () => VocabularySources {
  return () => {
    const cfg = config.get();
    return {
      terms: cfg.speech.vocabulary,
      workspaces: cfg.workspaces.map((w) => w.name),
      projects: cfg.brain.enabled ? brain.titlesUnder("projects/") : [],
      agents: agents.names(),
    };
  };
}

/** Composition of the speech module: model store, whisper-server engine, opt-in Parakeet and Hex providers. */
export function createSpeechService(config: ConfigStore, vocabulary: () => VocabularySources, o: SpeechOverrides = {}): SpeechService {
  const cfg = () => config.get().speech;
  const store = new ModelStore(config.paths.modelsDir, o.catalog, o.fetcher);
  const verified = (id: string | null): string | null => (id ? store.verifiedPath(id) : null);
  const whisper = new WhisperServerEngine({
    binary: () => findWhisperServer({ configured: cfg().binaryPath, env: o.lookupEnv, extraDirs: o.binaryDirs ?? HOMEBREW_BIN_DIRS }),
    model: () => ({ id: cfg().model, path: verified(cfg().model) }),
    vadModel: () => verified(cfg().vadModel),
    idleMs: () => cfg().idleMinutes * MINUTE_MS,
  });
  const hex = new HexEngine({
    enabled: () => hexSelected(cfg()),
    model: () => cfg().hex.model,
    discoveryPath: () => cfg().hex.discoveryPath ?? defaultHexDiscoveryPath(),
  });
  const parakeet = new ParakeetEngine({
    enabled: () => cfg().provider === "parakeet",
    binary: () => findTranscribeCli({ configured: cfg().parakeet.binaryPath, env: o.lookupEnv, extraDirs: o.binaryDirs ?? HOMEBREW_BIN_DIRS }),
    model: () => {
      const id = cfg().parakeet.model;
      const entry = store.catalog.get(id);
      // Only a Parakeet GGUF is handed to transcribe-cli, never a whisper.cpp file.
      return { id, path: entry?.kind === "parakeet" ? verified(id) : null, languages: entry?.languages ?? [] };
    },
  });
  return new SpeechService({ config: cfg, store, whisper, hex, parakeet, vocabulary });
}
