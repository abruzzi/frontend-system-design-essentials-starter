import type { BoardPayload } from "../types.js";

export type BoardSummary = {
  id: string;
  name: string;
  description: string;
  cardCount: number;
  lastUpdated: string;
};

export type BoardsListResponse = {
  owned: BoardSummary[];
  collaborating: BoardSummary[];
};

export type DbBoard = {
  id: number;
  workspace_id: number;
  name: string;
  description: string;
  payload: string;
  created_at: string;
  updated_at: string;
};

export type DbWorkspace = {
  id: number;
  admin_user_id: number;
  name: string;
  created_at: string;
};

export function countCards(payload: BoardPayload): number {
  return payload.columns.reduce((sum, col) => sum + col.cards.length, 0);
}

export function toBoardSummary(board: DbBoard): BoardSummary {
  const payload = JSON.parse(board.payload) as BoardPayload;
  return {
    id: String(board.id),
    name: board.name,
    description: board.description,
    cardCount: countCards(payload),
    lastUpdated: board.updated_at,
  };
}
