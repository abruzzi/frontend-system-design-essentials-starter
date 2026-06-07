import { readFileSync } from "node:fs";
import path from "node:path";
import type { BoardPayload, Card } from "../types.js";
import { MOCKS_DIR } from "../paths.js";
import { findUserById } from "../db.js";
import {
  addBoardMember,
  countBoardsInWorkspace,
  createBoard,
  createWorkspace,
  getWorkspaceByAdminUserId,
  hasAnyBoardMembership,
} from "./repository.js";

function loadSeedPayload(): BoardPayload {
  const boardPath = path.join(MOCKS_DIR, "board.json");
  return JSON.parse(readFileSync(boardPath, "utf-8")) as BoardPayload;
}

function remapAssigneesForUser(
  payload: BoardPayload,
  user: { id: number; name: string; avatar_url: string },
): BoardPayload {
  return {
    columns: payload.columns.map((col) => ({
      ...col,
      cards: col.cards.map((card) => remapCardAssignee(card, user)),
    })),
  };
}

function remapCardAssignee(
  card: Card,
  user: { id: number; name: string; avatar_url: string },
): Card {
  if (card.id === "TICKET-3" && card.assignee) {
    return {
      ...card,
      assignee: { id: user.id, name: user.name, avatar_url: user.avatar_url },
    };
  }

  if (card.assignee) {
    return { ...card, assignee: undefined };
  }

  return card;
}

export function provisionNewUser(userId: number): void {
  const user = findUserById(userId);
  if (!user) return;

  let workspace = getWorkspaceByAdminUserId(userId);
  if (!workspace) {
    workspace = createWorkspace(userId);
  }

  if (countBoardsInWorkspace(workspace.id) > 0) return;

  const payload = remapAssigneesForUser(loadSeedPayload(), {
    id: user.id,
    name: user.name,
    avatar_url: user.avatar_url,
  });

  const board = createBoard({
    workspaceId: workspace.id,
    name: "Product Development",
    description: "Main product development board",
    payload,
  });

  addBoardMember(board.id, userId);
}

export function ensureUserProvisioned(userId: number): void {
  if (getWorkspaceByAdminUserId(userId)) return;
  if (hasAnyBoardMembership(userId)) return;
  provisionNewUser(userId);
}
