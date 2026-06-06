function isAuthDebugEnabled(): boolean {
  if (process.env.AUTH_DEBUG === "false") return false;
  if (process.env.AUTH_DEBUG === "true") return true;
  return process.env.NODE_ENV !== "production";
}

export function authLog(message: string, meta?: Record<string, unknown>): void {
  if (!isAuthDebugEnabled()) return;

  if (meta && Object.keys(meta).length > 0) {
    console.log(`[auth] ${message}`, meta);
  } else {
    console.log(`[auth] ${message}`);
  }
}

export function authError(message: string, err?: unknown): void {
  if (!isAuthDebugEnabled()) return;
  console.error(`[auth] ${message}`, err ?? "");
}

/** Safe session snapshot for logs — no secrets. */
export function sessionDebugMeta(req: {
  isAuthenticated?: () => boolean;
  user?: { id?: number };
  session?: { id?: string; userId?: number };
  headers?: { cookie?: string };
}) {
  const hasCookie = Boolean(req.headers?.cookie?.includes("connect.sid"));
  return {
    sessionId: req.session?.id ? `${req.session.id.slice(0, 8)}…` : null,
    sessionUserId: req.session?.userId ?? null,
    passportUserId: req.user?.id ?? null,
    isAuthenticated: req.isAuthenticated?.() ?? false,
    hasConnectSidCookie: hasCookie,
  };
}
