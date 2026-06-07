import { getDb, findUserById, toPublicUser } from "../db.js";
import type { BoardPayload } from "../types.js";
import {
  type BoardsListResponse,
  type DbBoard,
  type DbWorkspace,
  toBoardSummary,
} from "./types.js";

export function createWorkspace(adminUserId: number): DbWorkspace {
  const createdAt = new Date().toISOString();
  const result = getDb()
    .prepare(
      `INSERT INTO workspaces (admin_user_id, name, created_at)
       VALUES (?, 'My workspace', ?)`,
    )
    .run(adminUserId, createdAt);

  return getDb()
    .prepare("SELECT * FROM workspaces WHERE id = ?")
    .get(Number(result.lastInsertRowid)) as DbWorkspace;
}

export function getWorkspaceByAdminUserId(
  adminUserId: number,
): DbWorkspace | undefined {
  return getDb()
    .prepare("SELECT * FROM workspaces WHERE admin_user_id = ?")
    .get(adminUserId) as DbWorkspace | undefined;
}

export function getWorkspaceForBoard(boardId: number): DbWorkspace | undefined {
  return getDb()
    .prepare(
      `SELECT w.* FROM workspaces w
       INNER JOIN boards b ON b.workspace_id = w.id
       WHERE b.id = ?`,
    )
    .get(boardId) as DbWorkspace | undefined;
}

export function createBoard(input: {
  workspaceId: number;
  name: string;
  description: string;
  payload: BoardPayload;
}): DbBoard {
  const now = new Date().toISOString();
  const payloadJson = JSON.stringify(input.payload);
  const result = getDb()
    .prepare(
      `INSERT INTO boards (workspace_id, name, description, payload, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .run(
      input.workspaceId,
      input.name,
      input.description,
      payloadJson,
      now,
      now,
    );

  return findBoardById(Number(result.lastInsertRowid))!;
}

export function findBoardById(id: number): DbBoard | undefined {
  return getDb()
    .prepare("SELECT * FROM boards WHERE id = ?")
    .get(id) as DbBoard | undefined;
}

export function saveBoardPayload(
  boardId: number,
  payload: BoardPayload,
): DbBoard | undefined {
  const now = new Date().toISOString();
  const result = getDb()
    .prepare("UPDATE boards SET payload = ?, updated_at = ? WHERE id = ?")
    .run(JSON.stringify(payload), now, boardId);

  if (result.changes === 0) return undefined;
  return findBoardById(boardId);
}

export function getBoardPayload(boardId: number): BoardPayload | undefined {
  const board = findBoardById(boardId);
  if (!board) return undefined;
  return JSON.parse(board.payload) as BoardPayload;
}

export function addBoardMember(boardId: number, userId: number): void {
  const createdAt = new Date().toISOString();
  getDb()
    .prepare(
      `INSERT OR IGNORE INTO board_members (board_id, user_id, created_at)
       VALUES (?, ?, ?)`,
    )
    .run(boardId, userId, createdAt);
}

export function isBoardMember(boardId: number, userId: number): boolean {
  const row = getDb()
    .prepare(
      "SELECT 1 AS ok FROM board_members WHERE board_id = ? AND user_id = ?",
    )
    .get(boardId, userId) as { ok: 1 } | undefined;
  return Boolean(row);
}

export function hasAnyBoardMembership(userId: number): boolean {
  const row = getDb()
    .prepare("SELECT 1 AS ok FROM board_members WHERE user_id = ? LIMIT 1")
    .get(userId) as { ok: 1 } | undefined;
  return Boolean(row);
}

export function canAccessBoard(userId: number, boardId: number): boolean {
  const workspace = getWorkspaceForBoard(boardId);
  if (!workspace) return false;
  if (workspace.admin_user_id === userId) return true;
  return isBoardMember(boardId, userId);
}

export function isWorkspaceAdminForBoard(
  userId: number,
  boardId: number,
): boolean {
  const workspace = getWorkspaceForBoard(boardId);
  return workspace?.admin_user_id === userId;
}

export function listBoardsForUser(userId: number): BoardsListResponse {
  const ownedRows = getDb()
    .prepare(
      `SELECT b.* FROM boards b
       INNER JOIN workspaces w ON w.id = b.workspace_id
       WHERE w.admin_user_id = ?
       ORDER BY b.updated_at DESC`,
    )
    .all(userId) as DbBoard[];

  const collaboratingRows = getDb()
    .prepare(
      `SELECT b.* FROM boards b
       INNER JOIN board_members bm ON bm.board_id = b.id
       INNER JOIN workspaces w ON w.id = b.workspace_id
       WHERE bm.user_id = ? AND w.admin_user_id != ?
       ORDER BY b.updated_at DESC`,
    )
    .all(userId, userId) as DbBoard[];

  return {
    owned: ownedRows.map(toBoardSummary),
    collaborating: collaboratingRows.map(toBoardSummary),
  };
}

export function getBoardMembers(boardId: number) {
  const rows = getDb()
    .prepare(
      `SELECT u.* FROM users u
       INNER JOIN board_members bm ON bm.user_id = u.id
       WHERE bm.board_id = ?
       ORDER BY u.name ASC`,
    )
    .all(boardId) as Parameters<typeof toPublicUser>[0][];

  return rows.map(toPublicUser);
}

export function countBoardsInWorkspace(workspaceId: number): number {
  const row = getDb()
    .prepare("SELECT COUNT(*) AS count FROM boards WHERE workspace_id = ?")
    .get(workspaceId) as { count: number };
  return row.count;
}
