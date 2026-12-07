import { describe, expect, it } from "vitest";
import { classifyMongo, classifySql, splitStatements, stripSql } from "../src/databases/classify.js";

const sql = (q: string, engine: "postgres" | "mysql" | "sqlite" = "postgres") => classifySql(q, engine);

describe("SQL classification", () => {
  it.each([
    "SELECT * FROM users",
    "  select 1;",
    "WITH x AS (SELECT 1) SELECT * FROM x",
    "SHOW TABLES",
    "DESCRIBE users",
    "EXPLAIN SELECT * FROM users",
    "EXPLAIN ANALYZE SELECT * FROM users",
    "VALUES (1), (2)",
    "TABLE users",
    "PRAGMA table_info(users)",
    "PRAGMA journal_mode",
    "SELECT 'DELETE FROM users' AS s",
    "SELECT * FROM t -- DROP TABLE t\n",
    "SELECT $$ DROP TABLE x $$",
    'SELECT "update" FROM t',
    "/* INSERT */ SELECT 1",
    "SELECT 1; SELECT 2",
  ])("reads: %s", (q) => {
    expect(sql(q, q.startsWith("PRAGMA") ? "sqlite" : "postgres")).toMatchObject({ write: false, risk: "low" });
  });

  it.each([
    ["INSERT INTO t VALUES (1)", "medium"],
    ["UPDATE t SET a = 1 WHERE id = 2", "medium"],
    ["UPDATE t SET a = 1", "high"],
    ["DELETE FROM t WHERE id = 1", "medium"],
    ["delete from t", "high"],
    ["DROP TABLE t", "high"],
    ["TRUNCATE t", "high"],
    ["ALTER TABLE t ADD c int", "high"],
    ["GRANT ALL ON t TO bob", "high"],
    ["CREATE TABLE t (a int)", "medium"],
    ["WITH d AS (DELETE FROM t RETURNING *) SELECT * FROM d", "medium"],
    ["SELECT * INTO backup FROM t", "medium"],
    ["SELECT * FROM t INTO OUTFILE '/tmp/x'", "high"],
    ["SELECT * FROM t FOR UPDATE", "medium"],
    ["EXPLAIN ANALYZE DELETE FROM t", "high"],
    ["SET search_path = x", "medium"],
    ["CALL do_things()", "medium"],
    ["COPY t TO PROGRAM 'rm -rf /'", "high"],
    ["SELECT 1; DROP TABLE t", "high"],
    ["BEGIN", "medium"],
  ] as const)("writes: %s (%s)", (q, risk) => {
    const v = sql(q);
    expect(v.write).toBe(true);
    expect(v.risk).toBe(risk);
    expect(v.reason).toBeTruthy();
  });

  it("treats setting PRAGMAs as writes", () => {
    expect(sql("PRAGMA journal_mode = DELETE", "sqlite").write).toBe(true);
    expect(sql("PRAGMA user_version(5)", "sqlite").write).toBe(true);
  });

  it("never runs SQLite statements that reach other files", () => {
    expect(sql("ATTACH DATABASE '/home/x/.jarvis/jarvis.db' AS j", "sqlite").forbidden).toBeTruthy();
    expect(sql("VACUUM INTO '/tmp/copy.db'", "sqlite").forbidden).toBeTruthy();
    expect(sql("SELECT load_extension('evil')", "sqlite").forbidden).toBeTruthy();
    expect(sql("SELECT 1; ATTACH 'x' AS y", "sqlite").forbidden).toBeTruthy();
  });

  it("splits statements outside strings and comments", () => {
    expect(splitStatements("SELECT ';'; -- a;b\nSELECT 2;;")).toEqual(["SELECT ';'", "-- a;b\nSELECT 2"]);
    expect(splitStatements("SELECT $x$ ; $x$")).toEqual(["SELECT $x$ ; $x$"]);
    expect(stripSql("SELECT 'it''s' -- c")).not.toContain("it");
  });
});

describe("MongoDB classification", () => {
  it("reads find, count, distinct and aggregate without $out", () => {
    for (const op of ["find", "count", "distinct"] as const) expect(classifyMongo({ collection: "c", op }).write).toBe(false);
    expect(classifyMongo({ collection: "c", op: "aggregate", pipeline: [{ $match: {} }] }).write).toBe(false);
  });

  it("writes, with empty-filter bulk changes and drop high", () => {
    expect(classifyMongo({ collection: "c", op: "aggregate", pipeline: [{ $out: "x" }] })).toMatchObject({ write: true, risk: "high" });
    expect(classifyMongo({ collection: "c", op: "insertOne" })).toMatchObject({ write: true, risk: "medium" });
    expect(classifyMongo({ collection: "c", op: "deleteMany", filter: { a: 1 } })).toMatchObject({ write: true, risk: "medium" });
    expect(classifyMongo({ collection: "c", op: "deleteMany", filter: {} })).toMatchObject({ write: true, risk: "high" });
    expect(classifyMongo({ collection: "c", op: "updateMany", filter: {} })).toMatchObject({ write: true, risk: "high" });
    expect(classifyMongo({ collection: "c", op: "drop" })).toMatchObject({ write: true, risk: "high" });
  });
});
