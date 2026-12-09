import Database from 'better-sqlite3';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

export function createDb(dbPath: string): Database.Database {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
  db.exec(schema);

  // Migration: add args column to jobs table if missing
  const cols = db.pragma('table_info(jobs)') as { name: string }[];
  if (!cols.some(c => c.name === 'args')) {
    db.exec("ALTER TABLE jobs ADD COLUMN args TEXT NOT NULL DEFAULT '[]'");
  }

  return db;
}

export type Db = Database.Database;
