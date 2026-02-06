import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { getDb, closeDb } from "../src/db";

describe("Database", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = ":memory:";
  });

  afterAll(() => {
    closeDb();
  });

  test("initializes with bounties table", () => {
    const db = getDb();
    const tables = db
      .query("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain("bounties");
  });

  test("initializes with submissions table", () => {
    const db = getDb();
    const tables = db
      .query("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain("submissions");
  });

  test("initializes with workers table", () => {
    const db = getDb();
    const tables = db
      .query("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain("workers");
  });
});
