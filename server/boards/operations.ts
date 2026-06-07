import type { BoardPayload, Card } from "../types.js";
import { findCardById } from "../utils.js";
import {
  canAccessBoard,
  getBoardPayload,
  saveBoardPayload,
} from "./repository.js";

export function parseBoardId(raw: string): number | undefined {
  const id = Number(raw);
  return Number.isFinite(id) && id > 0 ? id : undefined;
}

export function loadBoardForUser(
  userId: number,
  boardId: number,
): { payload: BoardPayload } | { error: "not_found" | "forbidden" } {
  if (!canAccessBoard(userId, boardId)) {
    const payload = getBoardPayload(boardId);
    if (!payload) return { error: "not_found" };
    return { error: "forbidden" };
  }

  const payload = getBoardPayload(boardId);
  if (!payload) return { error: "not_found" };
  return { payload };
}

export function mutateBoardForUser(
  userId: number,
  boardId: number,
  mutate: (payload: BoardPayload) => void,
): { payload: BoardPayload } | { error: "not_found" | "forbidden" } {
  const loaded = loadBoardForUser(userId, boardId);
  if ("error" in loaded) return loaded;

  mutate(loaded.payload);
  const saved = saveBoardPayload(boardId, loaded.payload);
  if (!saved) return { error: "not_found" };
  return { payload: loaded.payload };
}

export function findCardInBoard(boardId: number, cardId: string) {
  const payload = getBoardPayload(boardId);
  if (!payload) return null;
  return findCardById(payload, cardId);
}

export function nextCardId(payload: BoardPayload): string {
  const totalCards = payload.columns.reduce(
    (sum, col) => sum + col.cards.length,
    0,
  );
  return `TICKET-${totalCards + 1}`;
}

export function deleteCardFromPayload(
  payload: BoardPayload,
  cardId: string,
): boolean {
  for (const col of payload.columns) {
    const idx = col.cards.findIndex(
      (c) => c.id.toLowerCase() === cardId.toLowerCase(),
    );
    if (idx !== -1) {
      col.cards.splice(idx, 1);
      return true;
    }
  }
  return false;
}

export function patchCardInPayload(
  payload: BoardPayload,
  cardId: string,
  patch: Partial<Card>,
): Card | undefined {
  for (const col of payload.columns) {
    const cardIndex = col.cards.findIndex(
      (c) => c.id.toLowerCase() === cardId.toLowerCase(),
    );
    if (cardIndex !== -1) {
      const updatedCard = { ...col.cards[cardIndex], ...patch };
      col.cards[cardIndex] = updatedCard;
      return updatedCard;
    }
  }
  return undefined;
}

export function moveCardInPayload(
  payload: BoardPayload,
  cardId: string,
  input: {
    fromColumnId: string;
    toColumnId: string;
    fromIndex: number;
    toIndex: number;
  },
): Card | undefined {
  const fromColumn = payload.columns.find((col) => col.id === input.fromColumnId);
  const toColumn = payload.columns.find((col) => col.id === input.toColumnId);
  if (!fromColumn || !toColumn) return undefined;

  const cardToMove = fromColumn.cards[input.fromIndex];
  if (!cardToMove || cardToMove.id.toLowerCase() !== cardId.toLowerCase()) {
    return undefined;
  }

  fromColumn.cards.splice(input.fromIndex, 1);
  toColumn.cards.splice(input.toIndex, 0, cardToMove);
  return cardToMove;
}

export function createCardInPayload(
  payload: BoardPayload,
  input: { title: string; columnId: string },
): { card: Card } | { error: "column_not_found" } {
  const column = payload.columns.find((col) => col.id === input.columnId);
  if (!column) return { error: "column_not_found" };

  const newCard: Card = {
    id: nextCardId(payload),
    title: input.title.trim(),
  };
  column.cards.push(newCard);
  return { card: newCard };
}
