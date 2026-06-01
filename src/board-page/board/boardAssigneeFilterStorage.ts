/**
 * Assignee filter persistence — intentionally naive for teaching rollback risks.
 *
 * Changeset 1 (v1): CSV string in localStorage, e.g. "2,3"
 * Changeset 2 (v2): JSON object — breaks users who still have v1 data
 * Changeset 3 (rollback to v1): old code cannot read v2 JSON
 *
 * Switch releases: VITE_ASSIGNEE_FILTER_STORAGE_VERSION=1 | 2
 */

export type AssigneeFilterStorageVersion = 1 | 2;

export type AssigneeFilterLoadIssue = "forward-deploy" | "rollback";

export type AssigneeFilterLoadResult =
  | { ok: true; assigneeIds: number[] }
  | { ok: false; error: string; issue: AssigneeFilterLoadIssue };

const STORAGE_KEY_PREFIX = "board-assignee-filter:";

export function storageKeyForBoard(boardId: string): string {
  return `${STORAGE_KEY_PREFIX}${boardId}`;
}

export function getAssigneeFilterStorageVersion(): AssigneeFilterStorageVersion {
  return import.meta.env.VITE_ASSIGNEE_FILTER_STORAGE_VERSION === "2" ? 2 : 1;
}

function parseCsv(raw: string): number[] {
  return raw
    .split(",")
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((id) => Number.isFinite(id) && id > 0);
}

/** Changeset 1 & 3 — v1 release */
function loadV1(
  boardId: string,
  storage: Storage,
): AssigneeFilterLoadResult {
  const raw = storage.getItem(storageKeyForBoard(boardId));
  if (!raw) {
    return { ok: true, assigneeIds: [] };
  }

  if (raw.trimStart().startsWith("{")) {
    return {
      ok: false,
      issue: "rollback",
      error:
        'Rollback: v1 expects CSV like "2,3" but localStorage has JSON from the newer release.',
    };
  }

  return { ok: true, assigneeIds: parseCsv(raw) };
}

function saveV1(boardId: string, assigneeIds: number[], storage: Storage): void {
  const key = storageKeyForBoard(boardId);
  if (assigneeIds.length === 0) {
    storage.removeItem(key);
    return;
  }
  storage.setItem(key, assigneeIds.join(","));
}

/** Changeset 2 — v2 release (no migration) */
function loadV2(
  boardId: string,
  storage: Storage,
): AssigneeFilterLoadResult {
  const raw = storage.getItem(storageKeyForBoard(boardId));
  if (!raw) {
    return { ok: true, assigneeIds: [] };
  }

  try {
    const parsed = JSON.parse(raw) as { assigneeIds?: unknown };
    const assigneeIds = Array.isArray(parsed.assigneeIds)
      ? parsed.assigneeIds
          .map((id) => Number(id))
          .filter((id) => Number.isFinite(id) && id > 0)
      : [];
    return { ok: true, assigneeIds };
  } catch {
    return {
      ok: false,
      issue: "forward-deploy",
      error: `v2 uses JSON.parse — legacy value ${JSON.stringify(raw)} is not valid JSON.`,
    };
  }
}

function saveV2(boardId: string, assigneeIds: number[], storage: Storage): void {
  const key = storageKeyForBoard(boardId);
  if (assigneeIds.length === 0) {
    storage.removeItem(key);
    return;
  }
  storage.setItem(
    key,
    JSON.stringify({ assigneeIds, matchMode: "any" }),
  );
}

export function loadAssigneeFilter(
  boardId: string,
  storage: Storage = localStorage,
): AssigneeFilterLoadResult {
  return getAssigneeFilterStorageVersion() === 2
    ? loadV2(boardId, storage)
    : loadV1(boardId, storage);
}

export function saveAssigneeFilter(
  boardId: string,
  assigneeIds: number[],
  storage: Storage = localStorage,
): void {
  if (getAssigneeFilterStorageVersion() === 2) {
    saveV2(boardId, assigneeIds, storage);
  } else {
    saveV1(boardId, assigneeIds, storage);
  }
}
