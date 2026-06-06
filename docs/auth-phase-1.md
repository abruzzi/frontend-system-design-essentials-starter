# Auth Phase 1 — deployment checklist

Branch: `feature/auth-phase-1`

## What shipped

- Google OAuth sign-in / sign-up (same flow)
- Session cookie + SQLite (`server/data/app.db`) for users and sessions
- `GET /api/me`, `POST /api/auth/logout`
- Protected app routes → `/login` when auth is enabled
- Settings: real email from Google, sign out
- **Board APIs unchanged** — still mock JSON; TICKET-1 failures preserved

## Auth off vs on

| Env | Behavior |
|-----|----------|
| Missing `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, or `SESSION_SECRET` | Auth **disabled** — behaves like before (dev user id 2) |
| All three set | Auth **required** for `/api/*` (except `/api/auth/*`, `/api/me`) |

## Local setup (SSR on port 4000)

```bash
APP_URL=http://localhost:4000
```

Google Console:

- Origin: `http://localhost:4000`
- Redirect: `http://localhost:4000/api/auth/google/callback`

## Render setup

1. Merge / deploy branch.
2. Environment variables:
   - `GOOGLE_CLIENT_ID`
   - `GOOGLE_CLIENT_SECRET`
   - `SESSION_SECRET`
   - `APP_URL=https://frontend-system-design-essentials-starter.onrender.com`
   - `NODE_ENV=production`
3. Google Console redirect URI must match production callback.
4. SQLite lives in `server/data/` — **ephemeral disk** on Render free tier resets on redeploy (users re-created on login). OK for course demo.

## Verify

1. Visit `/your-work` → redirect to `/login`
2. Sign in with Google → land on Your Work
3. Open board, edit card — demo failures still work (`TICKET-1`, `[demo-fail]` titles when `ENABLE_DEMO_FAILURES=true`)
4. Settings → sign out

## Phase 2 (next changeset)

- Workspace + board-scoped SQLite data
- `/your-work` owned vs collaborating sections
- Seed boards on signup
