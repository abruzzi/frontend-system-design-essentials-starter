import Database from "better-sqlite3";
import path from "node:path";
import { mkdirSync } from "node:fs";
import { initBoardTables } from "./boards/schema.js";
import { DATA_DIR } from "./paths.js";

export type DbUser = {
  id: number;
  google_id: string;
  email: string;
  name: string;
  description: string;
  avatar_url: string;
  created_at: string;
};

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (db) return db;

  mkdirSync(DATA_DIR, { recursive: true });
  const dbPath = path.join(DATA_DIR, "app.db");
  db = new Database(dbPath);
  db.pragma("journal_mode = WAL");

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      google_id TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      avatar_url TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expire INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_expire_idx ON sessions(expire);
  `);

  initBoardTables();

  return db;
}

export function findUserByGoogleId(googleId: string): DbUser | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE google_id = ?")
    .get(googleId) as DbUser | undefined;
}

export function findUserById(id: number): DbUser | undefined {
  return getDb()
    .prepare("SELECT * FROM users WHERE id = ?")
    .get(id) as DbUser | undefined;
}

export function createUser(input: {
  googleId: string;
  email: string;
  name: string;
  avatarUrl: string;
}): DbUser {
  const createdAt = new Date().toISOString();
  const result = getDb()
    .prepare(
      `INSERT INTO users (google_id, email, name, description, avatar_url, created_at)
       VALUES (?, ?, ?, '', ?, ?)`,
    )
    .run(input.googleId, input.email, input.name, input.avatarUrl, createdAt);

  return findUserById(Number(result.lastInsertRowid))!;
}

export function updateUserProfile(
  id: number,
  patch: Partial<Pick<DbUser, "name" | "description" | "avatar_url">>,
): DbUser | undefined {
  const existing = findUserById(id);
  if (!existing) return undefined;

  const next = {
    name: patch.name ?? existing.name,
    description: patch.description ?? existing.description,
    avatar_url: patch.avatar_url ?? existing.avatar_url,
  };

  getDb()
    .prepare(
      "UPDATE users SET name = ?, description = ?, avatar_url = ? WHERE id = ?",
    )
    .run(next.name, next.description, next.avatar_url, id);

  return findUserById(id);
}

export function toPublicUser(user: DbUser) {
  return {
    id: user.id,
    name: user.name,
    description: user.description,
    avatar_url: user.avatar_url,
    email: user.email,
  };
}
