import path from "node:path";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { Writable } from "stream";
import { createHash } from "node:crypto";
import dotenv from "dotenv";

import express from "express";
import cors from "cors";
import users from "./mocks/users.json" with { type: "json" };
import board from "./mocks/board.json" with { type: "json" };
import boards from "./mocks/boards.json" with { type: "json" };

import { MockEventEmitter } from "./mock-event-emitter.js";
import { BoardPayload, Card, User } from "./types.js";
import { filterBoard, findCardById, variableDelay } from "./utils.js";
import {
  endHTML,
  getClientAssets,
  serialize,
  startHTML,
} from "./html-helper.js";
import {
  CLIENT_ASSETS_DIR,
  MOCKS_DIR,
  PROJECT_ROOT,
  SSR_ENTRY_PATH,
} from "./paths.js";
import {
  getSessionUserId,
  isAuthEnabled,
  registerAuthRoutes,
  requireAuth,
  setupAuth,
  toPublicUser,
} from "./auth/setup.js";
import { authLog, sessionDebugMeta } from "./auth/log.js";
import {
  findUserById,
  updateUserProfile,
} from "./db.js";
import { ensureUserProvisioned } from "./boards/seed.js";
import {
  canAccessBoard,
  getBoardMembers,
  listBoardsForUser,
  saveBoardPayload,
} from "./boards/repository.js";
import {
  createCardInPayload,
  deleteCardFromPayload,
  findCardInBoard,
  loadBoardForUser,
  moveCardInPayload,
  mutateBoardForUser,
  parseBoardId,
  patchCardInPayload,
} from "./boards/operations.js";

dotenv.config({ path: path.join(PROJECT_ROOT, ".env.local") });
dotenv.config({ path: path.join(PROJECT_ROOT, ".env") });

authLog("Env files loaded", {
  projectRoot: PROJECT_ROOT,
  envLocalPath: path.join(PROJECT_ROOT, ".env.local"),
  hasGoogleClientId: Boolean(process.env.GOOGLE_CLIENT_ID),
  hasGoogleClientSecret: Boolean(process.env.GOOGLE_CLIENT_SECRET),
  hasSessionSecret: Boolean(process.env.SESSION_SECRET),
  appUrl: process.env.APP_URL ?? "(default)",
});

const { renderApp } = await import(pathToFileURL(SSR_ENTRY_PATH).href);

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

function resetMockData() {
  const boardPath = path.join(MOCKS_DIR, "board.json");
  const usersPath = path.join(MOCKS_DIR, "users.json");

  const freshBoard = JSON.parse(
    readFileSync(boardPath, "utf-8"),
  ) as BoardPayload;
  const freshUsers = JSON.parse(readFileSync(usersPath, "utf-8")) as User[];

  // Clear and repopulate the board object
  Object.keys(board).forEach(
    (key) => delete (board as Record<string, unknown>)[key],
  );
  Object.assign(board, freshBoard);

  // Clear and repopulate the users array
  (users as User[]).length = 0;
  (users as User[]).push(...freshUsers);
}

const mockEventEmitter = new MockEventEmitter();

const isProduction = process.env.NODE_ENV === "production";

const app = express();

// Render / Cloudflare terminate TLS — required for secure session cookies.
if (isProduction) {
  app.set("trust proxy", 1);
}

if (!isProduction) {
  app.use(cors());
}

app.use(express.json({ limit: "100kb" }));

setupAuth(app);
registerAuthRoutes(app);

/** Require login for API routes when Google auth is configured (skip auth + health). */
app.use((req, res, next) => {
  if (!req.path.startsWith("/api")) {
    next();
    return;
  }
  if (req.path.startsWith("/api/auth")) {
    next();
    return;
  }
  if (req.path === "/api/me") {
    next();
    return;
  }
  if (process.env.NODE_ENV !== "production" && req.path === "/api/test/reset") {
    next();
    return;
  }
  requireAuth(req, res, next);
});

app.set("etag", false);

app.use(
  "/assets",
  express.static(CLIENT_ASSETS_DIR, {
    maxAge: "1d",
    immutable: true,
  }),
);

export const securityHeaders = {
  "Content-Security-Policy": [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'", // Needed for CSS-in-JS
    "img-src 'self' data: https:",
    "connect-src 'self' https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://api.statsig.com https://featuregates.org https://statsigapi.net https://events.statsigapi.net https://api.statsigcdn.com https://featureassets.org https://assetsconfigcdn.org https://prodregistryv2.org https://cloudflare-dns.com https://beyondwickedmapping.org",
  ].join("; "),
};

// Apply headers
app.use((req, res, next) => {
  Object.entries(securityHeaders).forEach(([key, value]) => {
    res.setHeader(key, value);
  });
  next();
});

app.get("/health", (_req, res) => {
  res.status(200).json({ ok: true, authEnabled: isAuthEnabled() });
});

// Current signed-in user (401 when auth enabled and no session)
app.get("/api/me", (req, res) => {
  authLog("GET /api/me", sessionDebugMeta(req));

  if (!isAuthEnabled()) {
    const devUser = (users as User[]).find((u) => u.id === 2);
    if (!devUser) {
      return res.status(500).json({ error: "Dev user not found" });
    }
    authLog("GET /api/me — auth disabled, returning dev user");
    return res.json({
      ...devUser,
      email: "charlie.moore@example.com",
      authEnabled: false,
    });
  }

  const userId = getSessionUserId(req);
  const authenticated = req.isAuthenticated?.() ?? false;

  if (!userId || !authenticated) {
    authLog("GET /api/me — 401 unauthorized", {
      userId: userId ?? null,
      authenticated,
      ...sessionDebugMeta(req),
    });
    return res.status(401).json({ error: "Unauthorized", authEnabled: true });
  }

  const user = findUserById(userId);
  if (!user) {
    authLog("GET /api/me — user id in session but missing from DB", {
      userId,
    });
    return res.status(401).json({ error: "Unauthorized", authEnabled: true });
  }

  ensureUserProvisioned(userId);

  authLog("GET /api/me — OK", { userId: user.id, email: user.email });
  return res.json({ ...toPublicUser(user), authEnabled: true });
});

// Test reset endpoint - reloads mock data from JSON files (non-production only)
if (process.env.NODE_ENV !== "production") {
  app.post("/api/test/reset", (_req, res) => {
    try {
      resetMockData();
      res.status(200).json({ message: "Mock data reset successfully" });
    } catch (error) {
      console.error("Failed to reset mock data:", error);
      res.status(500).json({ error: "Failed to reset mock data" });
    }
  });
}

// SSR route handler for all pages
app.get(["/", "/your-work", "/board/:id", "/settings", "/login"], async (req, res) => {
  try {
    const url = req.originalUrl;

    // the rendering process is triggered here
    const streamObj = await renderApp(url);

    res.status(streamObj.didError() ? 500 : 200);
    res.setHeader("Content-Type", "text/html; charset=utf-8");

    const { head, bodyScript } = getClientAssets();

    res.write(startHTML(head));

    const responseWriter = new Writable({
      write(
        chunk: any,
        encoding: BufferEncoding,
        callback: (error?: Error | null) => void,
      ) {
        res.write(chunk);
        callback();
      },

      final(callback: (error?: Error | null) => void) {
        res.write(endHTML("", bodyScript));
        res.end();
        callback();
      },
    });

    streamObj.pipe(responseWriter);
  } catch (err) {
    console.error(err);
    res.status(500).send("SSR Error");
  }
});

// GET /api/boards - List all boards
app.get("/api/boards", async (req, res) => {
  await delay(300);

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }
    return res.json(listBoardsForUser(userId));
  }

  return res.json({
    owned: boards,
    collaborating: [],
  });
});

// GET /api/board/:id/members
app.get("/api/board/:id/members", (req, res) => {
  if (!isAuthEnabled()) {
    return res.json(users);
  }

  const userId = getSessionUserId(req);
  if (!userId) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const boardId = parseBoardId(String(req.params.id));
  if (!boardId) {
    return res.status(400).json({ error: "Invalid board id" });
  }

  if (!canAccessBoard(userId, boardId)) {
    return res.status(404).json({ error: "Board not found" });
  }

  return res.json(getBoardMembers(boardId));
});

// GET /api/activities - List recent activities of current user
app.get("/api/activities", async (_req, res) => {
  await delay(200);
  const now = Date.now();
  return res.json([
    { name: "Moved card TICKET-3 to Done", timestamp: now - 1000 * 60 * 12 },
    { name: "Finished task 'Update docs'", timestamp: now - 1000 * 60 * 60 * 3 },
  ]);
});


// PATCH /api/users/:id — profile (session user when auth enabled)
app.patch("/api/users/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ error: "Invalid user id" });
  }

  const body = req.body as Partial<User>;
  const payload: Partial<User> = {
    ...(body.name !== undefined && { name: body.name }),
    ...(body.description !== undefined && { description: body.description }),
    ...(body.avatar_url !== undefined && { avatar_url: body.avatar_url }),
  };

  if (isAuthEnabled()) {
    const sessionUserId = getSessionUserId(req);
    if (!sessionUserId || sessionUserId !== id) {
      return res.status(403).json({ error: "Forbidden" });
    }

    const updated = updateUserProfile(id, payload);
    if (!updated) {
      return res.status(404).json({ error: `User ${id} not found` });
    }
    return res.json(toPublicUser(updated));
  }

  const index = (users as User[]).findIndex((u) => u.id === id);
  if (index === -1) {
    return res.status(404).json({ error: `User ${id} not found` });
  }

  (users as User[])[index] = { ...(users as User[])[index], ...payload };
  return res.json((users as User[])[index]);
});

// GET /api/users/:id
app.get("/api/users/:id", (req, res) => {
  const id = String(req.params.id);
  const user = (users as User[]).find((u) => String(u.id) === id);
  if (!user) {
    return res.status(404).json({ error: `User ${id} not found` });
  }
  return res.json(user);
});

// GET /api/users
app.get("/api/users", async (req, res) => {
  const url = new URL(req.protocol + "://" + req.get("host") + req.originalUrl);
  const q = (url.searchParams.get("query") || "").trim().toLowerCase();
  const page = Number(url.searchParams.get("page") ?? "0");
  const pageSize = Number(url.searchParams.get("pageSize") ?? "5");
  const boardIdParam = url.searchParams.get("boardId");

  if (isAuthEnabled() && boardIdParam) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(boardIdParam);
    if (!boardId || !canAccessBoard(userId, boardId)) {
      return res.status(404).json({ error: "Board not found" });
    }

    const members = getBoardMembers(boardId);
    const source = q
      ? members.filter((u) => u.name.toLowerCase().includes(q))
      : members;
    const total = source.length;
    const start = page * pageSize;
    const end = start + pageSize;
    const items = source.slice(start, end);

    await delay(2000);
    return res.json({
      items,
      pageInfo: {
        total,
        page,
        pageSize,
        hasMore: end < total,
      },
    });
  }

  const source: User[] = q
    ? (users as User[]).filter((u) => u.name.toLowerCase().includes(q))
    : (users as User[]);

  const total = source.length;
  const start = page * pageSize;
  const end = start + pageSize;
  const items = source.slice(start, end);

  await delay(2000);

  return res.json({
    items,
    pageInfo: {
      total,
      page,
      pageSize,
      hasMore: end < total,
    },
  });
});

// GET /api/board/:id
app.get("/api/board/:id", async (req, res) => {
  const url = new URL(req.protocol + "://" + req.get("host") + req.originalUrl);
  const q = url.searchParams.get("q") ?? "";

  // Parse assigneeIds parameter - can be comma-separated list of user IDs
  const assigneeIdsParam = url.searchParams.get("assigneeIds");
  const assigneeIds: number[] = assigneeIdsParam
    ? assigneeIdsParam
        .split(",")
        .map((id) => parseInt(id.trim(), 10))
        .filter((id) => !isNaN(id))
    : [];

  let boardData: BoardPayload;

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(String(req.params.id));
    if (!boardId) {
      return res.status(400).json({ error: "Invalid board id" });
    }

    const loaded = loadBoardForUser(userId, boardId);
    if ("error" in loaded) {
      const status = loaded.error === "forbidden" ? 403 : 404;
      return res.status(status).json({ error: "Board not found" });
    }
    boardData = loaded.payload;
  } else {
    boardData = board as BoardPayload;
  }

  const filtered = filterBoard(boardData, q, assigneeIds);

  // Generate ETag from content
  const etag = `"${createHash("md5").update(JSON.stringify(filtered), "utf8").digest("hex")}"`;

  // Check if client has same version
  if (req.headers["if-none-match"] === etag) {
    return res.status(304).end(); // Not Modified
  }

  res.set("ETag", etag);
  res.set("Cache-Control", "public, max-age=60, stale-while-revalidate=30");

  const ms = variableDelay(q);
  await delay(ms);

  return res.json(filtered);
});

// GET /api/cards/:id
app.get("/api/cards/:id", (req, res) => {
  const id = String(req.params.id);

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(String(req.query.boardId ?? ""));
    if (!boardId) {
      return res.status(400).json({ error: "boardId is required" });
    }

    if (!canAccessBoard(userId, boardId)) {
      return res.status(404).json({ error: "Board not found" });
    }

    const match = findCardInBoard(boardId, id);
    if (!match) {
      return res.status(404).json({ error: `Card ${id} not found` });
    }
    return res.json({ ticket: match.card, column: match.column });
  }

  const match = findCardById(board as BoardPayload, id);
  if (!match) {
    return res.status(404).json({ error: `Card ${id} not found` });
  }
  return res.json({ ticket: match.card, column: match.column });
});

// DELETE /api/cards/:id
app.delete("/api/cards/:id", (req, res) => {
  const id = String(req.params.id);

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(String(req.query.boardId ?? ""));
    if (!boardId) {
      return res.status(400).json({ error: "boardId is required" });
    }

    if (!canAccessBoard(userId, boardId)) {
      return res.status(404).json({ error: "Board not found" });
    }

    if (!findCardInBoard(boardId, id)) {
      return res.status(404).json({ error: `Card ${id} not found` });
    }

    const result = mutateBoardForUser(userId, boardId, (payload) => {
      deleteCardFromPayload(payload, id);
    });

    if ("error" in result) {
      const status = result.error === "forbidden" ? 403 : 404;
      return res.status(status).json({ error: "Board not found" });
    }

    return res.status(204).end();
  }

  const data = board as BoardPayload;
  let removed = false;

  for (const col of data.columns) {
    const idx = col.cards.findIndex(
      (c) => c.id.toLowerCase() === id.toLowerCase(),
    );
    if (idx !== -1) {
      col.cards.splice(idx, 1);
      removed = true;
      break;
    }
  }

  if (!removed) {
    return res.status(404).json({ error: `Card ${id} not found` });
  }

  return res.status(204).end();
});

// POST /api/cards
app.post("/api/cards", async (req, res) => {
  const payload = req.body as {
    title: string;
    columnId: string;
    boardId?: string;
  };

  if (!payload.title || !payload.columnId) {
    return res.status(400).json({ error: "Title and columnId are required" });
  }

  // Optional demo hook: intentionally fail card creation to test error tracking (e.g. Sentry).
  // Disabled by default. Enable by setting ENABLE_DEMO_FAILURES=true on the server and using
  // a title that starts with "[demo-fail]".
  if (
    process.env.ENABLE_DEMO_FAILURES === "true" &&
    payload.title.trim().toLowerCase().startsWith("[demo-fail]")
  ) {
    return res.status(500).json({ error: "Demo failure: create card" });
  }

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(String(payload.boardId ?? ""));
    if (!boardId) {
      return res.status(400).json({ error: "boardId is required" });
    }

    const loaded = loadBoardForUser(userId, boardId);
    if ("error" in loaded) {
      const status = loaded.error === "forbidden" ? 403 : 404;
      return res.status(status).json({ error: "Board not found" });
    }

    const created = createCardInPayload(loaded.payload, {
      title: payload.title,
      columnId: payload.columnId,
    });

    if ("error" in created) {
      return res
        .status(404)
        .json({ error: `Column ${payload.columnId} not found` });
    }

    saveBoardPayload(boardId, loaded.payload);
    await delay(200);
    return res.status(201).json(created.card);
  }

  // Find the column to add the card to
  const boardData = board as BoardPayload;
  const column = boardData.columns.find((col) => col.id === payload.columnId);

  if (!column) {
    return res
      .status(404)
      .json({ error: `Column ${payload.columnId} not found` });
  }

  const totalCards = boardData.columns.reduce(
    (sum, col) => sum + col.cards.length,
    0,
  );
  const newCardId = `TICKET-${totalCards + 1}`;

  // Create the new card
  const newCard: Card = {
    id: newCardId,
    title: payload.title.trim(),
  };

  // Add the card to the column
  column.cards.push(newCard);

  // Add delay for realism
  await delay(200);

  return res.status(201).json(newCard);
});

// PATCH /api/cards/:id
app.patch("/api/cards/:id", async (req, res) => {
  const id = String(req.params.id);
  const payload = req.body as Partial<Card> & { boardId?: string };

  // Add delay for realism
  await delay(1000);

  if (id === "TICKET-1") {
    return res.status(500).json({ error: "Internal server error" });
  }

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(
      String(payload.boardId ?? req.query.boardId ?? ""),
    );
    if (!boardId) {
      return res.status(400).json({ error: "boardId is required" });
    }

    let updatedCard: Card | undefined;
    const result = mutateBoardForUser(userId, boardId, (boardData) => {
      updatedCard = patchCardInPayload(boardData, id, payload);
    });

    if ("error" in result) {
      const status = result.error === "forbidden" ? 403 : 404;
      return res.status(status).json({ error: "Board not found" });
    }

    if (!updatedCard) {
      return res.status(404).json({ error: `Card ${id} not found` });
    }

    if (payload.title || payload.description) {
      mockEventEmitter.emit("card-updated", updatedCard);
    } else {
      mockEventEmitter.emit("card-assigned", updatedCard);
    }

    return res.json(updatedCard);
  }

  const data = board as BoardPayload;

  for (const col of data.columns) {
    const cardIndex = col.cards.findIndex(
      (c) => c.id.toLowerCase() === id.toLowerCase(),
    );

    if (cardIndex !== -1) {
      // Update the card with new data
      const updatedCard = { ...col.cards[cardIndex], ...payload };
      col.cards[cardIndex] = updatedCard;

      // Emit update event for title or description changes
      if (payload.title || payload.description) {
        mockEventEmitter.emit("card-updated", updatedCard);
      } else {
        mockEventEmitter.emit("card-assigned", updatedCard);
      }

      return res.json(updatedCard);
    }
  }

  return res.status(404).json({ error: `Card ${id} not found` });
});

// PATCH /api/cards/:id/move
app.patch("/api/cards/:id/move", async (req, res) => {
  const id = String(req.params.id);
  const payload = req.body as {
    fromColumnId: string;
    toColumnId: string;
    fromIndex: number;
    toIndex: number;
    boardId?: string;
  };

  await delay(500);

  // Optional demo hook: intentionally fail a move to test error tracking (e.g. Sentry).
  // Disabled by default. Enable by setting ENABLE_DEMO_FAILURES=true on the server and
  // moving card "TICKET-1".
  if (
    process.env.ENABLE_DEMO_FAILURES === "true" &&
    id.toLowerCase() === "ticket-1"
  ) {
    return res.status(500).json({ error: "Demo failure: move card" });
  }

  if (isAuthEnabled()) {
    const userId = getSessionUserId(req);
    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const boardId = parseBoardId(String(payload.boardId ?? ""));
    if (!boardId) {
      return res.status(400).json({ error: "boardId is required" });
    }

    let movedCard: Card | undefined;
    const result = mutateBoardForUser(userId, boardId, (boardData) => {
      movedCard = moveCardInPayload(boardData, id, payload);
    });

    if ("error" in result) {
      const status = result.error === "forbidden" ? 403 : 404;
      return res.status(status).json({ error: "Board not found" });
    }

    if (!movedCard) {
      return res.status(404).json({ error: "Card not found" });
    }

    return res.json(movedCard);
  }

  const data = board as BoardPayload;

  const fromColumn = data.columns.find((col) => col.id === payload.fromColumnId);
  const toColumn = data.columns.find((col) => col.id === payload.toColumnId);

  if (!fromColumn || !toColumn) {
    return res.status(404).json({ error: "Column not found" });
  }

  // Find the card
  const cardToMove = fromColumn.cards[payload.fromIndex];
  if (!cardToMove || cardToMove.id !== id) {
    return res.status(404).json({ error: "Card not found" });
  }

  // Remove from source
  fromColumn.cards.splice(payload.fromIndex, 1);

  // Add to destination
  toColumn.cards.splice(payload.toIndex, 0, cardToMove);

  return res.json(cardToMove);
});

// GET /api/board/:id/events  (SSE)
app.get("/api/board/:id/events", async (req, res) => {
  const boardId = req.params.id;

  // SSE headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  // helper to send one event
  const sendEvent = (eventType: string, data: any) => {
    res.write(`event: ${eventType}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  // initial connection event
  sendEvent("connected", { boardId });

  // listeners (same event name as your emitter usage)
  const handleCardAssigned = (data: any) => {
    sendEvent("card-assigned", data);
  };

  const handleCardUpdated = (data: any) => {
    sendEvent("card-updated", data);
  };

  mockEventEmitter.on("card-assigned", handleCardAssigned);
  mockEventEmitter.on("card-updated", handleCardUpdated);

  // heartbeats (keeps proxies happy)
  const heartbeat = setInterval(() => res.write(`: keep-alive\n\n`), 15_000);

  // cleanup on disconnect
  req.on("close", () => {
    clearInterval(heartbeat);
    mockEventEmitter.off("card-assigned", handleCardAssigned);
    mockEventEmitter.off("card-updated", handleCardUpdated);
    res.end();
  });
});

/** ---------------- Start server ---------------- */
const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(
    `Server listening on port ${PORT} (NODE_ENV=${process.env.NODE_ENV ?? "development"})`,
  );
});
