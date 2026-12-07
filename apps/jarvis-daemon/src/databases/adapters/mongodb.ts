import { z } from "zod";
import type { DbColumn, DbResult } from "@superskill/protocol";
import { MONGO_READ_OPS, MONGO_WRITE_OPS, type MongoOp } from "../classify.js";
import { badRequest } from "../../errors.js";
import { elapsed, toCell } from "../values.js";
import { CONNECT_TIMEOUT_MS, META_TIMEOUT_MS, type BrowseOptions, type ConnectionSpec, type DbAdapter, type RunOptions } from "./types.js";

type Doc = Record<string, unknown>;
interface CursorLike {
  toArray(): Promise<Doc[]>;
}
/** The parts of the mongodb driver this adapter uses (a fake stands in for tests). */
export interface MongoCollectionLike {
  find(filter: Doc, options: Doc): CursorLike;
  aggregate(pipeline: Doc[], options: Doc): CursorLike;
  countDocuments(filter: Doc, options: Doc): Promise<number>;
  estimatedDocumentCount(options: Doc): Promise<number>;
  distinct(field: string, filter: Doc, options: Doc): Promise<unknown[]>;
  insertOne(doc: Doc, options: Doc): Promise<unknown>;
  insertMany(docs: Doc[], options: Doc): Promise<{ insertedCount: number }>;
  updateOne(filter: Doc, update: Doc | Doc[], options: Doc): Promise<{ modifiedCount: number; upsertedCount?: number }>;
  updateMany(filter: Doc, update: Doc | Doc[], options: Doc): Promise<{ modifiedCount: number; upsertedCount?: number }>;
  replaceOne(filter: Doc, doc: Doc, options: Doc): Promise<{ modifiedCount: number; upsertedCount?: number }>;
  deleteOne(filter: Doc, options: Doc): Promise<{ deletedCount: number }>;
  deleteMany(filter: Doc, options: Doc): Promise<{ deletedCount: number }>;
  drop(options: Doc): Promise<boolean>;
}
export interface MongoDbLike {
  databaseName: string;
  collection(name: string): MongoCollectionLike;
  listCollections(filter: Doc, options: Doc): CursorLike;
  command(cmd: Doc, options?: Doc): Promise<Doc>;
  admin(): { listDatabases(options: Doc): Promise<{ databases: { name: string }[] }> };
}
export interface MongoClientLike {
  connect(): Promise<unknown>;
  db(name?: string): MongoDbLike;
  close(): Promise<void>;
}
/** Extended JSON, as the driver's bson package gives it: ObjectId, dates and longs in JSON. */
export interface EjsonLike {
  parse(text: string, options?: { relaxed?: boolean }): unknown;
  serialize(value: unknown, options?: { relaxed?: boolean }): unknown;
}
export interface MongoModuleLike {
  connect(url: string, options: Doc): MongoClientLike;
  EJSON: EjsonLike;
}

export function mongoUrlAndOptions(spec: ConnectionSpec): { url: string; options: Doc } {
  const options: Doc = { serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS, connectTimeoutMS: CONNECT_TIMEOUT_MS, appName: "jarvis", maxPoolSize: 4, maxIdleTimeMS: 60_000 };
  if (spec.ssl !== "off") Object.assign(options, { tls: true, ...(spec.ssl === "require" ? { tlsAllowInvalidCertificates: true } : {}) });
  if (spec.url) return { url: spec.url, options };
  if (spec.user) options.auth = { username: spec.user, password: spec.password ?? "" };
  return { url: `mongodb://${spec.host ?? "localhost"}:${spec.port ?? 27017}`, options };
}

const Obj = z.record(z.string(), z.unknown());
/** A query in the editor: one command on one collection, as JSON (Extended JSON allowed). */
export const MongoCommandSchema = z
  .object({
    collection: z.string().min(1).max(200),
    op: z.enum([...MONGO_READ_OPS, ...MONGO_WRITE_OPS]),
    filter: Obj.optional(),
    projection: Obj.optional(),
    sort: Obj.optional(),
    skip: z.number().int().min(0).optional(),
    limit: z.number().int().min(0).optional(),
    pipeline: z.array(Obj).optional(),
    field: z.string().min(1).optional(),
    document: Obj.optional(),
    documents: z.array(Obj).min(1).optional(),
    update: z.union([Obj, z.array(Obj)]).optional(),
    upsert: z.boolean().optional(),
  })
  .strict();
export type MongoCommand = z.infer<typeof MongoCommandSchema> & { op: MongoOp };

/** Reads the editor text as a command; a 400 that says what is wrong otherwise. */
export function parseMongoCommand(text: string, ejson: EjsonLike): MongoCommand {
  let raw: unknown;
  try {
    raw = ejson.parse(text, { relaxed: false });
  } catch (e) {
    throw badRequest(`Not valid JSON: ${(e as Error).message}. Write a command like {"collection": "users", "op": "find", "filter": {}}.`);
  }
  // EJSON.parse turns {"$oid": ...} and friends into driver objects; the shape is checked on the plain keys.
  const parsed = MongoCommandSchema.safeParse(raw);
  if (!parsed.success) throw badRequest(`Not a command: ${parsed.error.issues.map((i) => `${i.path.join(".") || "(command)"}: ${i.message}`).join("; ")}`);
  const cmd = parsed.data as MongoCommand;
  const need = (ok: unknown, what: string) => {
    if (!ok) throw badRequest(`${cmd.op} needs ${what}.`);
  };
  if (cmd.op === "aggregate") need(cmd.pipeline, '"pipeline"');
  if (cmd.op === "distinct") need(cmd.field, '"field"');
  if (cmd.op === "insertOne") need(cmd.document, '"document"');
  if (cmd.op === "insertMany") need(cmd.documents, '"documents"');
  if (cmd.op === "replaceOne") need(cmd.document, '"document"');
  if (cmd.op === "updateOne" || cmd.op === "updateMany") need(cmd.update, '"update"');
  if (cmd.op === "updateOne" || cmd.op === "updateMany" || cmd.op === "replaceOne" || cmd.op === "deleteOne" || cmd.op === "deleteMany") need(cmd.filter, '"filter" (use {} to mean every document)');
  return cmd;
}

const SAMPLE_DOCS = 50;
const MAX_COLUMNS = 100;

/**
 * MongoDB. A query is one JSON command; only the driver's read calls (find, aggregate without
 * $out/$merge, count, distinct) run unless writes were allowed. maxTimeMS bounds every call
 * on the server and results stop at limit + 1 documents.
 */
export class MongoAdapter implements DbAdapter {
  private ready: Promise<unknown> | null = null;

  constructor(
    private readonly client: MongoClientLike,
    private readonly ejson: EjsonLike,
    private readonly database: string | null,
  ) {}

  private async db(): Promise<MongoDbLike> {
    this.ready ??= this.client.connect();
    try {
      await this.ready;
    } catch (e) {
      this.ready = null;
      throw e;
    }
    return this.client.db(this.database ?? undefined);
  }

  async test(): Promise<string | null> {
    const info = await (await this.db()).command({ buildInfo: 1 }, { maxTimeMS: META_TIMEOUT_MS });
    return typeof info.version === "string" ? `MongoDB ${info.version}` : null;
  }

  async databases() {
    const db = await this.db();
    try {
      const { databases } = await db.admin().listDatabases({ nameOnly: true, authorizedDatabases: true });
      return { databases: databases.map((d) => d.name).sort(), current: db.databaseName };
    } catch {
      // A user without listDatabases still sees their own database.
      return { databases: [db.databaseName], current: db.databaseName };
    }
  }

  async objects() {
    const db = await this.db();
    const list = await db.listCollections({}, { nameOnly: false, authorizedCollections: true }).toArray();
    const objects = list
      .filter((c) => typeof c.name === "string" && !c.name.startsWith("system."))
      .map((c) => ({ name: c.name as string, kind: c.type === "view" ? ("view" as const) : ("collection" as const) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { database: db.databaseName, schemas: [{ name: db.databaseName, objects }] };
  }

  /** Fields seen in a sample of documents, with the kinds of value found in them. */
  async columns(_schema: string | null, object: string): Promise<DbColumn[]> {
    const docs = await (await this.db()).collection(object).find({}, { limit: SAMPLE_DOCS, maxTimeMS: META_TIMEOUT_MS }).toArray();
    const types = new Map<string, Set<string>>([["_id", new Set()]]);
    for (const d of docs) {
      for (const [k, v] of Object.entries(d)) {
        const set = types.get(k) ?? new Set<string>();
        set.add(bsonType(v));
        types.set(k, set);
      }
    }
    return [...types].slice(0, MAX_COLUMNS).map(([name, t]) => ({ name, type: [...t].join(" | ") || null, nullable: null, primaryKey: name === "_id" }));
  }

  async rows(o: BrowseOptions): Promise<DbResult> {
    const start = performance.now();
    const coll = (await this.db()).collection(o.object);
    const sort = o.sort ? { [o.sort]: o.dir === "desc" ? -1 : 1 } : { _id: 1 };
    const docs = await coll.find({}, { sort, skip: o.offset, limit: o.limit + 1, maxTimeMS: o.timeoutMs }).toArray();
    const total = await coll.estimatedDocumentCount({ maxTimeMS: META_TIMEOUT_MS });
    return { ...this.documents(docs, o.limit, start), total, totalEstimated: true };
  }

  async run(query: string, o: RunOptions): Promise<DbResult> {
    const start = performance.now();
    const cmd = parseMongoCommand(query, this.ejson);
    const write = (MONGO_WRITE_OPS as readonly string[]).includes(cmd.op) || (cmd.op === "aggregate" && (cmd.pipeline ?? []).some((s) => "$out" in s || "$merge" in s));
    // Second line of defence: the service already refused writes it wasn't allowed to run.
    if (write && !o.write) throw badRequest("This command writes; turn on writes to run it.");
    const coll = (await this.db()).collection(cmd.collection);
    const t = { maxTimeMS: o.timeoutMs };
    const filter = (cmd.filter ?? {}) as Doc;
    const changed = (n: number): DbResult => ({ columns: [], rows: [], truncated: false, affectedRows: n, total: null, totalEstimated: false, durationMs: elapsed(start) });
    switch (cmd.op) {
      case "find": {
        const cap = Math.min(cmd.limit || o.limit, o.limit);
        const docs = await coll.find(filter, { ...t, projection: cmd.projection, sort: cmd.sort, skip: cmd.skip, limit: cap + 1 }).toArray();
        return this.documents(docs, cap, start);
      }
      case "aggregate": {
        const pipeline = (cmd.pipeline ?? []) as Doc[];
        const docs = await coll.aggregate(write ? pipeline : [...pipeline, { $limit: o.limit + 1 }], t).toArray();
        return write ? changed(0) : this.documents(docs, o.limit, start);
      }
      case "count": {
        const n = await coll.countDocuments(filter, t);
        return this.documents([{ count: n }], 1, start);
      }
      case "distinct": {
        const values = await coll.distinct(cmd.field!, filter, t);
        return this.documents(values.slice(0, o.limit + 1).map((value) => ({ value })), o.limit, start);
      }
      case "insertOne":
        await coll.insertOne(cmd.document as Doc, {});
        return changed(1);
      case "insertMany":
        return changed((await coll.insertMany(cmd.documents as Doc[], {})).insertedCount);
      case "updateOne":
      case "updateMany": {
        const r = await coll[cmd.op](filter, cmd.update as Doc, { ...t, upsert: cmd.upsert ?? false });
        return changed(r.modifiedCount + (r.upsertedCount ?? 0));
      }
      case "replaceOne": {
        const r = await coll.replaceOne(filter, cmd.document as Doc, { ...t, upsert: cmd.upsert ?? false });
        return changed(r.modifiedCount + (r.upsertedCount ?? 0));
      }
      case "deleteOne":
      case "deleteMany":
        return changed((await coll[cmd.op](filter, t)).deletedCount);
      case "drop":
        await coll.drop({});
        return changed(0);
    }
  }

  /** Documents as a grid (top-level fields as columns) plus the documents themselves. */
  private documents(docs: Doc[], limit: number, start: number): DbResult {
    const kept = docs.slice(0, limit).map((d) => this.ejson.serialize(d, { relaxed: true }) as Doc);
    const names: string[] = [];
    const seen = new Set<string>();
    for (const d of kept) {
      for (const k of Object.keys(d)) {
        if (!seen.has(k) && names.length < MAX_COLUMNS) {
          seen.add(k);
          names.push(k);
        }
      }
    }
    return {
      columns: names.map((name) => ({ name, type: null })),
      rows: kept.map((d) => names.map((n) => (n in d ? toCell(d[n]) : null))),
      truncated: docs.length > limit,
      affectedRows: null,
      total: null,
      totalEstimated: false,
      durationMs: elapsed(start),
      documents: kept.map((d) => toCell(d)),
    };
  }

  close(): Promise<void> {
    return this.client.close();
  }
}

/** A value's BSON type name, as $type spells it. */
export function bsonType(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (typeof v === "string") return "string";
  if (typeof v === "boolean") return "bool";
  if (typeof v === "number") return Number.isInteger(v) ? "int" : "double";
  if (typeof v === "bigint") return "long";
  if (v instanceof Date) return "date";
  if (Array.isArray(v)) return "array";
  const bt = (v as { _bsontype?: string })._bsontype;
  if (bt) return bt === "ObjectId" || bt === "ObjectID" ? "objectId" : bt.charAt(0).toLowerCase() + bt.slice(1);
  return "object";
}
