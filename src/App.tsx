import "./App.css";
import { Routes, Route } from "react-router-dom";
import { lazy, Suspense } from "react";
import * as Sentry from "@sentry/react";
import {
  BoardProvider,
  EMPTY_BOARD_STATE,
} from "./shared/BoardContext.tsx";
import { QueryProvider } from "./shared/QueryProvider.tsx";
import { AuthProvider } from "./shared/auth/AuthProvider.tsx";
import { ProtectedRoute } from "./shared/auth/ProtectedRoute.tsx";
import { AppLayout } from "./shared/AppLayout.tsx";
import { PageLoadingFallback } from "./shared/PageLoadingFallback.tsx";
import { LoginPage } from "./login/LoginPage.tsx";

const SentryRoutes = Sentry.withSentryReactRouterV7Routing(Routes);

const YourWorkPage = lazy(() =>
  import("./your-work/YourWorkPage.tsx").then((mod) => ({
    default: mod.YourWorkPage,
  })),
);

const BoardPage = lazy(() =>
  import("./board-page/BoardPage.tsx").then((mod) => ({
    default: mod.BoardPage,
  })),
);

const SettingsPage = lazy(() =>
  import("./settings/SettingsPage.tsx").then((mod) => ({
    default: mod.SettingsPage,
  })),
);

const App = () => (
  <QueryProvider>
    <AuthProvider>
      <BoardProvider initialState={EMPTY_BOARD_STATE}>
        <Suspense fallback={<PageLoadingFallback />}>
          <SentryRoutes>
            <Route path="/login" element={<LoginPage />} />
            <Route
              path="/your-work"
              element={
                <ProtectedRoute>
                  <AppLayout>
                    <YourWorkPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/board/:id"
              element={
                <ProtectedRoute>
                  <AppLayout>
                    <BoardPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <AppLayout>
                    <SettingsPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout>
                    <YourWorkPage />
                  </AppLayout>
                </ProtectedRoute>
              }
            />
          </SentryRoutes>
        </Suspense>
      </BoardProvider>
    </AuthProvider>
  </QueryProvider>
);

export default App;
