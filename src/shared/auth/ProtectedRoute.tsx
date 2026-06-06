import { Navigate, useLocation } from "react-router-dom";
import type { ReactNode } from "react";
import { useAuth } from "./AuthProvider.tsx";
import { PageLoadingFallback } from "../PageLoadingFallback.tsx";

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { status, authEnabled } = useAuth();
  const location = useLocation();

  if (status === "loading") {
    return <PageLoadingFallback />;
  }

  if (!authEnabled) {
    return children;
  }

  if (status === "unauthenticated") {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  return children;
}
