import { Database } from "bun:sqlite";
import { readFileSync } from "fs";
import { join } from "path";

let db: Database | null = null;

export function getDb(): Database {
  if (!db) {
    const dbPath = process.env.DATABASE_URL || "./data/bountyswarm.db";
    db = new Database(dbPath);
    db.exec("PRAGMA journal_mode = WAL");
    initializeSchema(db);
  }
  return db;
}

function initializeSchema(database: Database): void {
  const schemaPath = join(import.meta.dir, "schema.sql");
  const schema = readFileSync(schemaPath, "utf-8");
  database.exec(schema);
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
