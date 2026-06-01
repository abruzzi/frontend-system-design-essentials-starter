import { useEffect, useRef, useState } from "react";
import { useBoardContext } from "../../../shared/BoardContext.tsx";
import { useHydrated } from "../../../hooks/useHydrated.ts";
import {
  getAssigneeFilterStorageVersion,
  loadAssigneeFilter,
  saveAssigneeFilter,
  type AssigneeFilterLoadIssue,
} from "../boardAssigneeFilterStorage.ts";

export type AssigneeFilterLoadState =
  | { status: "idle" }
  | { status: "ok" }
  | { status: "error"; error: string; issue: AssigneeFilterLoadIssue };

function sameIds(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

export function usePersistedAssigneeFilter(boardId: string) {
  const hydrated = useHydrated();
  const { state, setAssigneeFilters } = useBoardContext();
  const selectedAssigneeIds = state.selectedAssigneeIds;
  const [loadState, setLoadState] = useState<AssigneeFilterLoadState>({
    status: "idle",
  });
  const storageVersion = getAssigneeFilterStorageVersion();
  const ready = useRef(false);
  /** Skip the next persist cycle right after hydrating from storage (Strict Mode runs effects twice). */
  const skipPersistAfterLoad = useRef(false);
  /** Load failed — do not write [] to localStorage and erase legacy data. */
  const loadFailed = useRef(false);
  const lastPersistedIds = useRef<number[]>([]);

  useEffect(() => {
    if (!hydrated || !boardId) return;

    const result = loadAssigneeFilter(boardId);
    skipPersistAfterLoad.current = true;

    if (!result.ok) {
      loadFailed.current = true;
      setAssigneeFilters([]);
      lastPersistedIds.current = [];
      setLoadState({
        status: "error",
        error: result.error,
        issue: result.issue,
      });
    } else {
      loadFailed.current = false;
      setAssigneeFilters(result.assigneeIds);
      lastPersistedIds.current = result.assigneeIds;
      setLoadState({ status: "ok" });
    }

    ready.current = true;
  }, [hydrated, boardId, storageVersion, setAssigneeFilters]);

  useEffect(() => {
    if (!hydrated || !boardId || !ready.current) return;

    if (skipPersistAfterLoad.current) {
      skipPersistAfterLoad.current = false;
      lastPersistedIds.current = selectedAssigneeIds;
      return;
    }

    if (sameIds(selectedAssigneeIds, lastPersistedIds.current)) {
      return;
    }

    if (loadFailed.current) {
      loadFailed.current = false;
    }

    lastPersistedIds.current = selectedAssigneeIds;
    saveAssigneeFilter(boardId, selectedAssigneeIds);
  }, [boardId, hydrated, selectedAssigneeIds, storageVersion]);

  return { loadState, storageVersion };
}
