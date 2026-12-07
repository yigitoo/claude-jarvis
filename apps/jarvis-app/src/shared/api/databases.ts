import { z } from "zod";
import {
  DiscoveredDbConnectionSchema,
  ImportDbConnectionsResponseSchema,
  CreateVaultSecretRequestSchema,
  DbColumnSchema,
  DbConnectionSchema,
  DbDatabaseListSchema,
  DbHistoryEntrySchema,
  DbObjectTreeSchema,
  DbQueryRequestSchema,
  DbQueryResponseSchema,
  DbResultSchema,
  DbTestResultSchema,
  PatchDbConnectionRequestSchema,
  PatchVaultSecretRequestSchema,
  SaveDbConnectionRequestSchema,
  VaultSecretSchema,
  VaultRevealSchema,
  VaultTotpSchema,
  type CreateVaultSecretRequest,
  type DbQueryRequest,
  type PatchDbConnectionRequest,
  type PatchVaultSecretRequest,
  type SaveDbConnectionRequest,
} from "@superskill/protocol";
import type { createHttp } from "./http";

type Http = ReturnType<typeof createHttp>;

export interface DbObjectRef {
  database?: string;
  schema?: string;
  object: string;
}
export interface DbRowsRef extends DbObjectRef {
  offset?: number;
  limit?: number;
  sort?: string;
  dir?: "asc" | "desc";
}

/** Databases and the vault (spread into the app's api client). */
export function databaseApi(http: Http) {
  const id = (value: string) => ({ params: { id: value } });
  return {
    dbConnections: () => http.json(z.array(DbConnectionSchema), "listDbConnections"),
    discoveredDbConnections: () => http.json(z.array(DiscoveredDbConnectionSchema), "discoverDbConnections"),
    importDbConnections: (ids: string[]) => http.json(ImportDbConnectionsResponseSchema, "importDbConnections", { body: { ids } }),
    createDbConnection: (req: SaveDbConnectionRequest) => http.json(DbConnectionSchema, "createDbConnection", { body: SaveDbConnectionRequestSchema.parse(req) }),
    testDbDraft: (req: SaveDbConnectionRequest) => http.json(DbTestResultSchema, "testDbDraft", { body: SaveDbConnectionRequestSchema.parse(req) }),
    patchDbConnection: (connId: string, patch: PatchDbConnectionRequest) => http.json(DbConnectionSchema, "patchDbConnection", { ...id(connId), body: PatchDbConnectionRequestSchema.parse(patch) }),
    deleteDbConnection: (connId: string) => http.empty("deleteDbConnection", id(connId)),
    testDbConnection: (connId: string) => http.json(DbTestResultSchema, "testDbConnection", id(connId)),
    dbDatabases: (connId: string) => http.json(DbDatabaseListSchema, "dbDatabases", id(connId)),
    dbObjects: (connId: string, database?: string) => http.json(DbObjectTreeSchema, "dbObjects", { ...id(connId), query: { database } }),
    dbColumns: (connId: string, ref: DbObjectRef) => http.json(z.array(DbColumnSchema), "dbColumns", { ...id(connId), query: { ...ref } }),
    dbRows: (connId: string, ref: DbRowsRef, signal?: AbortSignal) => http.json(DbResultSchema, "dbRows", { ...id(connId), query: { ...ref }, signal }),
    dbQuery: (connId: string, req: DbQueryRequest, signal?: AbortSignal) => http.json(DbQueryResponseSchema, "dbQuery", { ...id(connId), body: DbQueryRequestSchema.parse(req), signal }),
    dbHistory: (connId: string) => http.json(z.array(DbHistoryEntrySchema), "dbHistory", id(connId)),
    clearDbHistory: (connId: string) => http.empty("clearDbHistory", id(connId)),

    vaultSecrets: () => http.json(z.array(VaultSecretSchema), "listVaultSecrets"),
    createVaultSecret: (req: CreateVaultSecretRequest) => http.json(VaultSecretSchema, "createVaultSecret", { body: CreateVaultSecretRequestSchema.parse(req) }),
    patchVaultSecret: (secretId: string, patch: PatchVaultSecretRequest) => http.json(VaultSecretSchema, "patchVaultSecret", { ...id(secretId), body: PatchVaultSecretRequestSchema.parse(patch) }),
    deleteVaultSecret: (secretId: string) => http.empty("deleteVaultSecret", id(secretId)),
    revealVaultSecret: (secretId: string, why: "show" | "copy") => http.json(VaultRevealSchema, "revealVaultSecret", { ...id(secretId), body: { why } }),
    vaultTotp: (secretId: string, signal?: AbortSignal) => http.json(VaultTotpSchema, "vaultTotp", { ...id(secretId), signal }),
  };
}
