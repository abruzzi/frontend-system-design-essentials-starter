import { LayoutGrid } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import { useAuth } from "../shared/auth/AuthProvider.tsx";
import { Navigate } from "react-router-dom";

export const LoginPage = () => {
  const { status, authEnabled } = useAuth();
  const [params] = useSearchParams();
  const error = params.get("error");

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-neutral-50">
        <p className="text-neutral-600">Loading…</p>
      </div>
    );
  }

  if (status === "authenticated" || !authEnabled) {
    return <Navigate to="/your-work" replace />;
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-neutral-50 px-4">
      <div className="w-full max-w-md bg-white rounded-xl border border-neutral-200 shadow-sm p-8">
        <div className="flex items-center justify-center gap-2 text-indigo-600 mb-6">
          <LayoutGrid className="h-8 w-8" />
          <span className="text-xl font-semibold text-neutral-900">Board</span>
        </div>

        <h1 className="text-2xl font-bold text-neutral-900 text-center mb-2">
          Sign in to continue
        </h1>
        <p className="text-sm text-neutral-600 text-center mb-8">
          Use your Google account to access your boards and settings.
        </p>

        {error && (
          <p className="mb-4 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            Sign-in failed. Please try again.
            {params.get("reason") && (
              <span className="block mt-1 font-mono text-xs">
                reason: {params.get("reason")}
              </span>
            )}
          </p>
        )}

        <a
          href="/api/auth/google"
          className="flex w-full items-center justify-center gap-3 rounded-md border border-neutral-300 bg-white px-4 py-3 text-sm font-medium text-neutral-800 hover:bg-neutral-50 transition-colors"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden>
            <path
              fill="#4285F4"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="#34A853"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="#FBBC05"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="#EA4335"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          Sign in with Google
        </a>

        <p className="mt-6 text-center text-xs text-neutral-500">
          First time? We create your account when you sign in.
        </p>
      </div>
    </div>
  );
};
