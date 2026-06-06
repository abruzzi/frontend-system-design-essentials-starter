export function isAuthEnabled(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.SESSION_SECRET,
  );
}

/** Base URL for OAuth redirects (no trailing slash). */
export function getAppBaseUrl(): string {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/$/, "");
  }
  const port = process.env.PORT || "4000";
  return `http://localhost:${port}`;
}

export function getGoogleCallbackUrl(): string {
  if (process.env.GOOGLE_CALLBACK_URL) {
    return process.env.GOOGLE_CALLBACK_URL;
  }
  return `${getAppBaseUrl()}/api/auth/google/callback`;
}

/**
 * Secure cookies require HTTPS. On http://localhost (even with NODE_ENV=production),
 * the browser will ignore Set-Cookie if secure=true — session never sticks.
 */
export function useSecureSessionCookie(): boolean {
  if (process.env.SESSION_COOKIE_SECURE === "true") return true;
  if (process.env.SESSION_COOKIE_SECURE === "false") return false;

  const base = getAppBaseUrl();
  if (
    base.startsWith("http://localhost") ||
    base.startsWith("http://127.0.0.1")
  ) {
    return false;
  }

  return base.startsWith("https://");
}
