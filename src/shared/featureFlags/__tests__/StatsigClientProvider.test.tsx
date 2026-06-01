import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatsigClientProvider } from "../StatsigClientProvider.tsx";

const useClientAsyncInitMock = vi.fn(() => ({
  client: { checkGate: () => false },
}));

vi.mock("@statsig/react-bindings", () => ({
  StatsigProvider: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="statsig-provider">{children}</div>
  ),
  useClientAsyncInit: (...args: unknown[]) => useClientAsyncInitMock(...args),
}));

describe("StatsigClientProvider", () => {
  it("renders children without Statsig when the client key is missing", () => {
    vi.stubEnv("VITE_STATSIG_CLIENT_KEY", "");

    render(
      <StatsigClientProvider>
        <span>board app</span>
      </StatsigClientProvider>,
    );

    expect(screen.getByText("board app")).toBeVisible();
    expect(screen.queryByTestId("statsig-provider")).not.toBeInTheDocument();
    expect(useClientAsyncInitMock).not.toHaveBeenCalled();
  });

  it("wraps children with Statsig when the client key is set", () => {
    vi.stubEnv("VITE_STATSIG_CLIENT_KEY", "client-test-key");

    render(
      <StatsigClientProvider>
        <span>board app</span>
      </StatsigClientProvider>,
    );

    expect(screen.getByTestId("statsig-provider")).toBeVisible();
    expect(screen.getByText("board app")).toBeVisible();
    expect(useClientAsyncInitMock).toHaveBeenCalledWith(
      "client-test-key",
      expect.objectContaining({ userID: expect.any(String) }),
    );
  });
});
