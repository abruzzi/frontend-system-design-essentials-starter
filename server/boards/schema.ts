import { getDb } from "../db.js";

export function initBoardTables(): void {
  getDb().exec(`
    CREATE TABLE IF NOT EXISTS workspaces (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      admin_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
      name TEXT NOT NULL DEFAULT 'My workspace',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS boards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      workspace_id INTEGER NOT NULL REFERENCES workspaces(id),
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      payload TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS board_members (
      board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL,
      PRIMARY KEY (board_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS boards_workspace_idx ON boards(workspace_id);
    CREATE INDEX IF NOT EXISTS board_members_user_idx ON board_members(user_id);
  `);
}
