import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export type CurrentUser = {
  id: number;
  name: string;
  description: string;
  avatar_url: string;
  email: string;
};

type AuthState =
  | { status: "loading" }
  | { status: "authenticated"; user: CurrentUser; authEnabled: boolean }
  | { status: "unauthenticated"; authEnabled: boolean };

type AuthContextValue = {
  status: AuthState["status"];
  user: CurrentUser | null;
  authEnabled: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

async function fetchMe(): Promise<Response> {
  return fetch("/api/me", { credentials: "same-origin" });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ status: "loading" });

  const refresh = useCallback(async () => {
    try {
      if (import.meta.env.DEV) {
        console.log("[auth:client] GET /api/me …");
      }
      const res = await fetchMe();
      if (import.meta.env.DEV) {
        console.log("[auth:client] GET /api/me →", res.status);
      }
      if (res.status === 401) {
        const body = (await res.json().catch(() => ({}))) as {
          authEnabled?: boolean;
        };
        if (import.meta.env.DEV) {
          console.log("[auth:client] unauthenticated", body);
        }
        setState({
          status: "unauthenticated",
          authEnabled: body.authEnabled ?? true,
        });
        return;
      }
      if (!res.ok) {
        throw new Error(`GET /api/me failed: ${res.status}`);
      }
      const user = (await res.json()) as CurrentUser & { authEnabled?: boolean };
      if (import.meta.env.DEV) {
        console.log("[auth:client] authenticated", {
          userId: user.id,
          email: user.email,
          authEnabled: user.authEnabled,
        });
      }
      setState({
        status: "authenticated",
        user,
        authEnabled: user.authEnabled ?? true,
      });
    } catch (err) {
      console.error("[auth:client] Failed to load session", err);
      setState({ status: "unauthenticated", authEnabled: true });
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
    });
    setState({ status: "unauthenticated", authEnabled: true });
    window.location.href = "/login";
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    if (state.status === "loading") {
      return {
        status: "loading",
        user: null,
        authEnabled: true,
        refresh,
        logout,
      };
    }
    if (state.status === "authenticated") {
      return {
        status: "authenticated",
        user: state.user,
        authEnabled: state.authEnabled,
        refresh,
        logout,
      };
    }
    return {
      status: "unauthenticated",
      user: null,
      authEnabled: state.authEnabled,
      refresh,
      logout,
    };
  }, [state, refresh, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return ctx;
}
