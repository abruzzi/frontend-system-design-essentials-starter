import { describe, it, expect, beforeEach, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import {
  BoardProvider,
  EMPTY_BOARD_STATE,
} from "../../../shared/BoardContext.tsx";
import { usePersistedAssigneeFilter } from "../hooks/usePersistedAssigneeFilter.ts";
import { storageKeyForBoard } from "../boardAssigneeFilterStorage.ts";

vi.mock("../../../hooks/useHydrated.ts", () => ({
  useHydrated: () => true,
}));

function TestWrapper({ children }: { children: ReactNode }) {
  return (
    <BoardProvider initialState={EMPTY_BOARD_STATE}>{children}</BoardProvider>
  );
}

describe("usePersistedAssigneeFilter", () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.unstubAllEnvs();
    vi.stubEnv("VITE_ASSIGNEE_FILTER_STORAGE_VERSION", "2");

    vi.stubGlobal("localStorage", {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        storage.set(key, value);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
      clear: () => storage.clear(),
      get length() {
        return storage.size;
      },
      key: () => null,
    });
  });

  it("does not erase legacy CSV from localStorage when v2 load fails", async () => {
    storage.set(storageKeyForBoard("1"), "2,3");

    renderHook(() => usePersistedAssigneeFilter("1"), {
      wrapper: TestWrapper,
    });

    await waitFor(() => {
      expect(storage.has(storageKeyForBoard("1"))).toBe(true);
      expect(storage.get(storageKeyForBoard("1"))).toBe("2,3");
    });
  });
});
