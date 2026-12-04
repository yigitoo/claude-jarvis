import { createHash } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, renameSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as WebReadableStream } from "node:stream/web";
import type { SpeechDownloadProgress } from "@superskill/protocol";
import { PRIVATE_FILE_MODE } from "../constants.js";
import { ServiceError, ProblemCode, errorMessage, notFound } from "../errors.js";
import { ensureDir, readJson, writeJson } from "../util/fs.js";
import { downloadUrl, ModelCatalog, type CatalogEntry } from "./catalog.js";

/** fetch-compatible function (tests inject one; production uses global fetch). */
export type Fetcher = (url: string, init: { headers: Record<string, string>; signal?: AbortSignal }) => Promise<Response>;

export class ChecksumMismatchError extends Error {
  override name = "ChecksumMismatchError";
}

/** Written next to a model once its sha256 matched, so status checks never rehash 500 MB. */
interface Receipt {
  sha256: string;
  bytes: number;
  revision: string;
}

const HTTP_OK = 200;
const HTTP_PARTIAL = 206;

export async function sha256File(path: string): Promise<string> {
  const hash = createHash("sha256");
  await pipeline(createReadStream(path), hash);
  return hash.digest("hex");
}

/**
 * Model files under <home>/models. Downloads are resumable (`<file>.partial` + HTTP Range),
 * verified against the pinned sha256 and size, then promoted with an atomic rename.
 * One download per model at a time; progress is kept in memory for the status route.
 */
export class ModelStore {
  private readonly progressById = new Map<string, SpeechDownloadProgress>();
  private readonly inFlight = new Map<string, Promise<string>>();

  constructor(
    readonly dir: string,
    readonly catalog: ModelCatalog = new ModelCatalog(),
    private readonly fetcher: Fetcher = (url, init) => fetch(url, init),
  ) {}

  entry(id: string): CatalogEntry {
    const e = this.catalog.get(id);
    if (!e) throw notFound(`Speech model ${id} (known: ${this.catalog.ids().join(", ")})`);
    return e;
  }

  pathOf(e: CatalogEntry): string {
    return join(this.dir, e.filename);
  }

  private partialOf(e: CatalogEntry): string {
    return `${this.pathOf(e)}.partial`;
  }

  private receiptOf(e: CatalogEntry): string {
    return `${this.pathOf(e)}.verified.json`;
  }

  isInstalled(id: string): boolean {
    return existsSync(this.pathOf(this.entry(id)));
  }

  /** True only when a pinned hash exists, the receipt matches it and the file has the pinned size. */
  isVerified(id: string): boolean {
    const e = this.entry(id);
    if (!e.sha256 || !existsSync(this.pathOf(e))) return false;
    const r = readJson<Receipt | null>(this.receiptOf(e), null);
    return r?.sha256 === e.sha256 && r.bytes === e.bytes && r.revision === e.revision && statSync(this.pathOf(e)).size === e.bytes;
  }

  /** Path of a verified model, else null. */
  verifiedPath(id: string): string | null {
    return this.catalog.get(id) && this.isVerified(id) ? this.pathOf(this.entry(id)) : null;
  }

  progress(id: string): SpeechDownloadProgress | undefined {
    return this.progressById.get(id);
  }

  /** Starts (or joins) the download of a catalog model; resolves with the verified path. */
  download(id: string, signal?: AbortSignal): Promise<string> {
    const running = this.inFlight.get(id);
    if (running) return running;
    const job = this.run(this.entry(id), signal).finally(() => this.inFlight.delete(id));
    this.inFlight.set(id, job);
    return job;
  }

  /** Returns the sha256; throws ChecksumMismatchError unless the file has the pinned size and hash. */
  async verify(path: string, e: CatalogEntry): Promise<string> {
    if (!e.sha256) throw new ChecksumMismatchError(`${e.id} has no pinned sha256; refusing to mark it verified`);
    const size = statSync(path).size;
    if (size !== e.bytes) throw new ChecksumMismatchError(`${e.id}: expected ${e.bytes} bytes, got ${size}`);
    const actual = await sha256File(path);
    if (actual !== e.sha256) throw new ChecksumMismatchError(`${e.id}: sha256 mismatch (expected ${e.sha256}, got ${actual})`);
    return actual;
  }

  private setProgress(e: CatalogEntry, patch: Partial<SpeechDownloadProgress>): void {
    const prev = this.progressById.get(e.id) ?? { modelId: e.id, state: "idle", receivedBytes: 0, totalBytes: e.bytes };
    this.progressById.set(e.id, { ...prev, ...patch });
  }

  private async run(e: CatalogEntry, signal?: AbortSignal): Promise<string> {
    const final = this.pathOf(e);
    try {
      if (!e.sha256) throw new ServiceError(409, ProblemCode.conflict, "Model has no pinned hash", `${e.id} cannot be downloaded until its sha256 is pinned in the catalog.`);
      ensureDir(this.dir);
      if (this.isVerified(e.id)) {
        this.setProgress(e, { state: "done", receivedBytes: e.bytes, error: undefined });
        return final;
      }
      // A file without a receipt (copied in by hand, or a crash before the receipt): verify it once.
      if (existsSync(final) && (await this.tryPromote(final, e, true))) return final;
      await this.fetchPartial(e, signal);
      if (!(await this.tryPromote(this.partialOf(e), e, true))) throw new ChecksumMismatchError(this.lastError(e));
      return final;
    } catch (err) {
      this.setProgress(e, { state: "failed", error: errorMessage(err) });
      throw err;
    }
  }

  private lastError(e: CatalogEntry): string {
    return this.progressById.get(e.id)?.error ?? `${e.id} failed verification`;
  }

  /** Verifies `source`; on success renames it into place (atomic) and writes the receipt. */
  private async tryPromote(source: string, e: CatalogEntry, deleteOnMismatch = false): Promise<boolean> {
    this.setProgress(e, { state: "verifying" });
    let sha256: string;
    try {
      sha256 = await this.verify(source, e);
    } catch (err) {
      if (!(err instanceof ChecksumMismatchError)) throw err;
      if (deleteOnMismatch) rmSync(source, { force: true });
      this.setProgress(e, { error: err.message });
      return false;
    }
    const final = this.pathOf(e);
    if (source !== final) renameSync(source, final);
    writeJson(this.receiptOf(e), { sha256, bytes: e.bytes, revision: e.revision } satisfies Receipt);
    this.setProgress(e, { state: "done", receivedBytes: e.bytes, error: undefined });
    return true;
  }

  /** Appends the missing bytes to <file>.partial (Range request); restarts if the server ignores Range. */
  private async fetchPartial(e: CatalogEntry, signal?: AbortSignal): Promise<void> {
    const partial = this.partialOf(e);
    let have = existsSync(partial) ? statSync(partial).size : 0;
    if (have > e.bytes) {
      rmSync(partial, { force: true });
      have = 0;
    }
    this.setProgress(e, { state: "downloading", receivedBytes: have, error: undefined });
    if (have === e.bytes) return;
    const res = await this.fetcher(downloadUrl(e), { headers: have > 0 ? { Range: `bytes=${have}-` } : {}, signal });
    if (res.status !== HTTP_OK && res.status !== HTTP_PARTIAL) throw new Error(`Download of ${e.id} failed: HTTP ${res.status}`);
    if (!res.body) throw new Error(`Download of ${e.id} returned no body`);
    const append = res.status === HTTP_PARTIAL && have > 0;
    let received = append ? have : 0;
    const counter = new Transform({
      transform: (chunk: Buffer, _enc, done) => {
        received += chunk.length;
        this.setProgress(e, { receivedBytes: Math.min(received, e.bytes) });
        done(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(res.body as WebReadableStream<Uint8Array>), counter, createWriteStream(partial, { flags: append ? "a" : "w", mode: PRIVATE_FILE_MODE }), { signal });
  }
}
