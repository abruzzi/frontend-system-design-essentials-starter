import type { Express, RequestHandler } from "express";
import session from "express-session";
import passport from "passport";
import { Strategy as GoogleStrategy } from "passport-google-oauth20";
import {
  createUser,
  findUserByGoogleId,
  findUserById,
  toPublicUser,
} from "../db.js";
import { ensureUserProvisioned, provisionNewUser } from "../boards/seed.js";
import {
  getAppBaseUrl,
  getGoogleCallbackUrl,
  isAuthEnabled,
  useSecureSessionCookie,
} from "./config.js";
import { authError, authLog, sessionDebugMeta } from "./log.js";
import { SqliteSessionStore } from "./session-store.js";

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

declare global {
  namespace Express {
    interface User {
      id: number;
    }
  }
}

export function logAuthStartup(): void {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const secureCookie = useSecureSessionCookie();
  authLog("Startup config", {
    authEnabled: isAuthEnabled(),
    hasGoogleClientId: Boolean(clientId),
    googleClientIdPrefix: clientId ? `${clientId.slice(0, 12)}…` : null,
    hasGoogleClientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET),
    hasSessionSecret: Boolean(process.env.SESSION_SECRET),
    appUrl: getAppBaseUrl(),
    callbackUrl: getGoogleCallbackUrl(),
    nodeEnv: process.env.NODE_ENV ?? "development",
    secureCookie,
  });

  if (
    process.env.NODE_ENV === "production" &&
    !secureCookie &&
    getAppBaseUrl().startsWith("http://")
  ) {
    console.warn(
      "[auth] Session cookie secure=false for local HTTP — required for http://localhost with start:prod. Use HTTPS on Render (secure=true).",
    );
  }
}

export function setupAuth(app: Express): void {
  logAuthStartup();

  if (!isAuthEnabled()) {
    console.warn(
      "[auth] Disabled — set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, and SESSION_SECRET to enable.",
    );
    return;
  }

  authLog("Enabling session + Google OAuth");

  const secureCookie = useSecureSessionCookie();

  app.use(
    session({
      store: new SqliteSessionStore(),
      secret: process.env.SESSION_SECRET!,
      resave: false,
      saveUninitialized: false,
      proxy: secureCookie,
      cookie: {
        httpOnly: true,
        secure: secureCookie,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
    }),
  );

  app.use(passport.initialize());
  app.use(passport.session());

  passport.serializeUser((user, done) => {
    authLog("serializeUser", { userId: user.id });
    done(null, user.id);
  });

  passport.deserializeUser((id: number, done) => {
    const user = findUserById(id);
    if (!user) {
      authError("deserializeUser — user not found in DB", { id });
      done(null, false);
      return;
    }
    authLog("deserializeUser OK", { userId: user.id, email: user.email });
    done(null, { id: user.id });
  });

  passport.use(
    new GoogleStrategy(
      {
        clientID: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        callbackURL: getGoogleCallbackUrl(),
      },
      (_accessToken, _refreshToken, profile, done) => {
        try {
          const googleId = profile.id;
          const email = profile.emails?.[0]?.value;
          const name = profile.displayName || email || "User";
          const avatarUrl =
            profile.photos?.[0]?.value ||
            "https://www.gravatar.com/avatar/?d=mp";

          authLog("Google profile received", {
            googleId,
            email,
            name,
          });

          if (!email) {
            authError("Google account has no email", { googleId });
            done(new Error("Google account has no email"));
            return;
          }

          let user = findUserByGoogleId(googleId);
          if (!user) {
            user = createUser({ googleId, email, name, avatarUrl });
            provisionNewUser(user.id);
            authLog("Created new user", { userId: user.id, email });
          } else {
            ensureUserProvisioned(user.id);
            authLog("Existing user signed in", { userId: user.id, email });
          }

          done(null, { id: user.id });
        } catch (err) {
          authError("GoogleStrategy handler failed", err);
          done(err as Error);
        }
      },
    ),
  );
}

export const requireAuth: RequestHandler = (req, res, next) => {
  if (!isAuthEnabled()) {
    next();
    return;
  }

  if (req.isAuthenticated?.() && req.user) {
    next();
    return;
  }

  if (req.session?.userId) {
    authLog("requireAuth — session.userId fallback", {
      path: req.path,
      ...sessionDebugMeta(req),
    });
    next();
    return;
  }

  authLog("requireAuth — blocked 401", {
    method: req.method,
    path: req.originalUrl,
    ...sessionDebugMeta(req),
  });
  res.status(401).json({ error: "Unauthorized" });
};

export function registerAuthRoutes(app: Express): void {
  if (!isAuthEnabled()) {
    return;
  }

  app.get(
    "/api/auth/google",
    (req, _res, next) => {
      authLog("GET /api/auth/google — redirect to Google", {
        ...sessionDebugMeta(req),
      });
      next();
    },
    passport.authenticate("google", {
      scope: ["profile", "email"],
      session: true,
    }),
  );

  app.get("/api/auth/google/callback", (req, res, next) => {
    authLog("GET /api/auth/google/callback — incoming", {
      query: req.query,
      ...sessionDebugMeta(req),
    });
    passport.authenticate(
      "google",
      { session: true },
      (err: Error | null, user: Express.User | false, info: unknown) => {
        if (err) {
          authError("OAuth callback error", err);
          return res.redirect(
            `${getAppBaseUrl()}/login?error=auth_failed&reason=server_error`,
          );
        }
        if (!user) {
          authError("OAuth callback — no user", { info });
          return res.redirect(
            `${getAppBaseUrl()}/login?error=auth_failed&reason=no_user`,
          );
        }
        req.logIn(user, (loginErr) => {
          if (loginErr) {
            authError("req.logIn failed", loginErr);
            return res.redirect(
              `${getAppBaseUrl()}/login?error=auth_failed&reason=login_failed`,
            );
          }
          req.session.save((saveErr) => {
            if (saveErr) {
              authError("session.save after OAuth failed", saveErr);
              return res.redirect(
                `${getAppBaseUrl()}/login?error=auth_failed&reason=session_save_failed`,
              );
            }
            authLog("OAuth success — session saved", {
              userId: user.id,
              ...sessionDebugMeta(req),
              redirectTo: `${getAppBaseUrl()}/your-work`,
            });
            res.redirect(`${getAppBaseUrl()}/your-work`);
          });
        });
      },
    )(req, res, next);
  });

  app.post("/api/auth/logout", (req, res) => {
    authLog("POST /api/auth/logout", sessionDebugMeta(req));
    req.logout((err) => {
      if (err) {
        authError("Logout failed", err);
        res.status(500).json({ error: "Logout failed" });
        return;
      }
      req.session.destroy(() => {
        res.clearCookie("connect.sid");
        authLog("Session destroyed");
        res.status(204).end();
      });
    });
  });
}

export function getSessionUserId(req: {
  user?: { id: number };
  session?: { userId?: number };
}): number | undefined {
  return req.user?.id ?? req.session?.userId;
}

export { isAuthEnabled, toPublicUser };
