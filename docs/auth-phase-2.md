# Auth Phase 2 — board-scoped data

Branch: `feature/board-phase-2`

## What shipped

- SQLite tables: `workspaces`, `boards`, `board_members`
- Board payload stored as JSON (same shape as mock `board.json`)
- New user signup provisions a workspace + seeded "Product Development" board
- Existing users without boards are provisioned on login / `GET /api/me`
- `GET /api/boards` returns `{ owned, collaborating }`
- `/your-work` shows **My boards** and **Boards I'm collaborating on** (Shared pill)
- Board APIs scoped by board id + access check when auth is enabled
- `GET /api/board/:id/members` for assignee avatars
- `GET /api/users?boardId=` returns board members when auth is on
- Card mutations include `boardId` (POST body or query param)
- Demo failures preserved (`TICKET-1` PATCH 500, `[demo-fail]` create, move TICKET-1)

## Auth off vs on

| Env | Behavior |
|-----|----------|
| Auth disabled | Mock JSON boards; `/api/boards` wraps mock list as `{ owned, collaborating: [] }` |
| Auth enabled | Per-user SQLite boards; access enforced on all board/card routes |

## Data model

- **Workspace** — owned by admin user (hidden from UI; management bucket)
- **Board** — belongs to workspace; payload is Kanban JSON
- **BoardMember** — collaborators (same role; no RBAC yet)
- Admin sees workspace boards under **My boards**
- Collaborators (member but not workspace admin) see boards under **Boards I'm collaborating on**

## Verify locally

1. Auth env vars set (see `docs/auth-phase-1.md`)
2. `npm run start:prod` on port 4000
3. Sign in with Google → **Your Work** shows one seeded board under **My boards**
4. Open board → assignee avatars from board members
5. Create/edit/move cards — persisted in SQLite (`server/data/app.db`)
6. Sign out / sign in as another user → separate workspace + board

## Notes

- Invites not implemented yet (collaborating section empty until manual DB seeding)
- Delete `server/data/app.db` to reset all users and boards
