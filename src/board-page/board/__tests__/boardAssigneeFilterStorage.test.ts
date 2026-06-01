import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  loadAssigneeFilter,
  saveAssigneeFilter,
  storageKeyForBoard,
} from "../boardAssigneeFilterStorage.ts";

const BOARD_ID = "1";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return [...store.keys()][index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("boardAssigneeFilterStorage", () => {
  let storage: Storage;

  beforeEach(() => {
    storage = createMemoryStorage();
    vi.unstubAllEnvs();
  });

  it("v1 saves and loads CSV", () => {
    vi.stubEnv("VITE_ASSIGNEE_FILTER_STORAGE_VERSION", "1");
    saveAssigneeFilter(BOARD_ID, [2, 3], storage);
    expect(storage.getItem(storageKeyForBoard(BOARD_ID))).toBe("2,3");
    expect(loadAssigneeFilter(BOARD_ID, storage)).toEqual({
      ok: true,
      assigneeIds: [2, 3],
    });
  });

  it("v2 fails when legacy CSV is still in the browser (forward deploy)", () => {
    storage.setItem(storageKeyForBoard(BOARD_ID), "2,3");
    vi.stubEnv("VITE_ASSIGNEE_FILTER_STORAGE_VERSION", "2");
    const result = loadAssigneeFilter(BOARD_ID, storage);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue).toBe("forward-deploy");
    }
  });

  it("v1 fails when v2 JSON is still in the browser (rollback)", () => {
    storage.setItem(
      storageKeyForBoard(BOARD_ID),
      JSON.stringify({ assigneeIds: [2, 3], matchMode: "any" }),
    );
    vi.stubEnv("VITE_ASSIGNEE_FILTER_STORAGE_VERSION", "1");
    const result = loadAssigneeFilter(BOARD_ID, storage);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.issue).toBe("rollback");
    }
  });
});
