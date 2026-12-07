import { describe, expect, it } from "vitest";
import type { DbConnection } from "@superskill/protocol";
import { cellText, compactJson, connectionWhere, durationLabel, rowsLabel, starterQuery, toTsv } from "./format";

const base: DbConnection = {
  id: "db_1", name: "Shop", engine: "postgres", host: "db.local", port: 5432, user: "app", database: "shop", file: null, ssl: "off",
  urlRedacted: null, secretId: null, allowWrites: false, color: null, createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z",
};

describe("database formatting", () => {
  it("says where a connection points", () => {
    expect(connectionWhere(base)).toBe("app@db.local:5432 / shop");
    expect(connectionWhere({ ...base, engine: "sqlite", file: "/srv/app.db" })).toBe("/srv/app.db");
    expect(connectionWhere({ ...base, host: null, user: null, database: null, urlRedacted: "postgres://app:•••@h/db" })).toBe("postgres://app:•••@h/db");
  });

  it("shows cells on one line, with Extended JSON unwrapped", () => {
    expect(cellText(null)).toBe("NULL");
    expect(cellText("x".repeat(300), 10)).toBe("xxxxxxxxxx…");
    expect(cellText({ a: 1 })).toBe('{"a":1}');
    expect(compactJson({ $oid: "65a0" })).toBe("ObjectId(65a0)");
    expect(compactJson({ $date: "2026-01-01T00:00:00Z" })).toBe("2026-01-01T00:00:00Z");
  });

  it("starts a query in the engine's language, quoting names that need it", () => {
    expect(starterQuery("postgres", "users", "public")).toBe("SELECT *\nFROM users\nLIMIT 100;");
    expect(starterQuery("postgres", "Order Items", "sales")).toBe('SELECT *\nFROM sales."Order Items"\nLIMIT 100;');
    expect(starterQuery("mysql", "my`t", null, 5)).toBe("SELECT *\nFROM `my``t`\nLIMIT 5;");
    expect(JSON.parse(starterQuery("mongodb", "users", null, 20))).toEqual({ collection: "users", op: "find", filter: {}, limit: 20 });
  });

  it("labels counts and durations", () => {
    expect(rowsLabel(1)).toBe("1 row");
    expect(rowsLabel(200, true)).toBe("First 200 rows");
    expect(durationLabel(42)).toBe("42 ms");
    expect(durationLabel(1500)).toBe("1.50 s");
  });

  it("copies the grid as tab-separated text", () => {
    expect(toTsv([{ name: "a" }, { name: "b" }], [[1, "x\ty"], [null, { k: 1 }]])).toBe('a\tb\n1\tx y\n\t{"k":1}');
  });
});
