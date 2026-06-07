import { delay, http, HttpResponse } from "msw";
import users from "./users.json";
import board from "./board.json";

type User = {
  id: number;
  name: string;
  description: string;
  avatar_url: string;
};

type UserLite = { id: number; name: string; avatar_url: string };
type Card = { id: string; title: string; assignee?: UserLite };
type Column = { id: string; title: string; cards: Card[] };
type BoardPayload = { columns: Column[] };
type Activity = { name: string; timestamp: number | string };

function variableDelay(q: string): number {
  const base = q.startsWith("inst") ? 150 : q.startsWith("ins") ? 650 : 300;
  const jitter = Math.floor(Math.random() * 120); // 0-119ms
  return base + jitter;
}

function findCardById(boardData: BoardPayload, id: string) {
  for (const col of boardData.columns) {
    const card = col.cards.find((c) => c.id.toLowerCase() === id.toLowerCase());
    if (card) return { card, column: { id: col.id, title: col.title } };
  }
  return null;
}

function filterBoard(
  data: BoardPayload,
  q: string,
  assigneeIds: number[] = [],
): BoardPayload {
  const filteredColumns: Column[] = data.columns.map((col) => ({
    ...col,
    cards: col.cards.filter((c) => {
      // Text search filter
      let matchesTextSearch = true;
      if (q) {
        const needle = q.trim().toLowerCase();
        const inTitle = c.title.toLowerCase().includes(needle);
        const inId = c.id.toLowerCase().includes(needle);
        const inAssignee =
          c.assignee?.name?.toLowerCase().includes(needle) ?? false;
        matchesTextSearch = inTitle || inId || inAssignee;
      }

      // Assignee filter
      let matchesAssigneeFilter = true;
      if (assigneeIds.length > 0) {
        matchesAssigneeFilter = c.assignee
          ? assigneeIds.includes(c.assignee.id)
          : false;
      }

      return matchesTextSearch && matchesAssigneeFilter;
    }),
  }));

  return { columns: filteredColumns };
}

export const handlers = [
  http.get("/api/me", () => {
    const devUser = users.find((u) => u.id === 2)!;
    return HttpResponse.json({
      ...devUser,
      email: "charlie.moore@example.com",
      authEnabled: false,
    });
  }),

  http.patch("/api/users/:id", async ({ params, request }) => {
    const id = String(params.id);
    const payload = (await request.json()) as Partial<User>;

    const index = users.findIndex((u) => String(u.id) === id);
    if (index === -1) {
      return HttpResponse.json(
        { error: `User ${id} not found` },
        { status: 404 },
      );
    }

    users[index] = { ...users[index], ...payload };
    return HttpResponse.json(users[index]);
  }),

  http.get("/api/users/:id", ({ params }) => {
    const id = String(params.id);

    const user = (users as User[]).find((u) => String(u.id) === id);
    if (!user) {
      return HttpResponse.json(
        { error: `User ${id} not found` },
        { status: 404 },
      );
    }

    return HttpResponse.json(user);
  }),

  http.get("/api/users", async ({ request }) => {
    const url = new URL(request.url);
    const q = (url.searchParams.get("query") || "").trim().toLowerCase();
    const page = Number(url.searchParams.get("page") ?? "0");
    const pageSize = Number(url.searchParams.get("pageSize") ?? "5");

    const source: User[] = q
      ? (users as User[]).filter((u) => u.name.toLowerCase().includes(q))
      : (users as User[]);

    const total = source.length;
    const start = page * pageSize;
    const end = start + pageSize;
    const items = source.slice(start, end);

    return HttpResponse.json({
      items,
      pageInfo: {
        total,
        page,
        pageSize,
        hasMore: end < total,
      },
    });
  }),

  http.get("/api/boards", async () => {
    await delay(300);
    return HttpResponse.json({
      owned: [
        {
          id: "1",
          name: "Product Development",
          description: "Main product development board",
          cardCount: 12,
          lastUpdated: "2024-01-15T10:30:00Z",
        },
        {
          id: "2",
          name: "Marketing Campaign",
          description: "Q1 marketing initiatives and campaigns",
          cardCount: 8,
          lastUpdated: "2024-01-14T15:20:00Z",
        },
        {
          id: "3",
          name: "Bug Fixes",
          description: "Critical bug fixes and hotfixes",
          cardCount: 5,
          lastUpdated: "2024-01-15T09:15:00Z",
        },
        {
          id: "4",
          name: "Infrastructure",
          description: "DevOps and infrastructure improvements",
          cardCount: 15,
          lastUpdated: "2024-01-13T14:45:00Z",
        },
      ],
      collaborating: [],
    });
  }),

  http.get("/api/board/:id/members", () => {
    return HttpResponse.json(users);
  }),

  http.get("/api/activities", async () => {
    await delay(200);
    const now = Date.now();
    const activities: Activity[] = [
      { name: "Moved card TICKET-3 to Done", timestamp: now - 1000 * 60 * 12 },
      { name: "Finished task 'Update docs'", timestamp: now - 1000 * 60 * 60 * 3 },
    ];
    return HttpResponse.json(activities);
  }),

  http.get("/api/board/:id", async ({ request }) => {
    const url = new URL(request.url);
    const q = url.searchParams.get("q") ?? "";

    // Parse assigneeIds parameter - can be comma-separated list of user IDs
    const assigneeIdsParam = url.searchParams.get("assigneeIds");
    const assigneeIds: number[] = assigneeIdsParam
      ? assigneeIdsParam
          .split(",")
          .map((id) => parseInt(id.trim(), 10))
          .filter((id) => !isNaN(id))
      : [];

    const filtered = filterBoard(board as BoardPayload, q, assigneeIds);

    const ms = variableDelay(q);

    await delay(ms);

    return HttpResponse.json(filtered);
  }),

  http.get("/api/cards/:id", ({ params }) => {
    const id = String(params.id);
    const match = findCardById(board as BoardPayload, id);
    if (!match) {
      return HttpResponse.json(
        { error: `Card ${id} not found` },
        { status: 404 },
      );
    }
    return HttpResponse.json({
      ticket: match.card,
      column: match.column,
    });
  }),

  http.delete("/api/cards/:id", ({ params }) => {
    const id = String(params.id);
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
      return HttpResponse.json(
        { error: `Card ${id} not found` },
        { status: 404 },
      );
    }

    return new HttpResponse({}, { status: 204 });
  }),

  http.post("/api/cards", async ({ request }) => {
    const payload = (await request.json()) as {
      title: string;
      columnId: string;
    };

    if (!payload.title || !payload.columnId) {
      return HttpResponse.json(
        { error: "Title and columnId are required" },
        { status: 400 },
      );
    }

    // Find the column to add the card to
    const boardData = board as BoardPayload;
    const column = boardData.columns.find((col) => col.id === payload.columnId);

    if (!column) {
      return HttpResponse.json(
        { error: `Column ${payload.columnId} not found` },
        { status: 404 },
      );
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

    return HttpResponse.json(newCard, { status: 201 });
  }),

  http.patch("/api/cards/:id", async ({ params, request }) => {
    const id = String(params.id);
    const payload = (await request.json()) as Partial<Card>;
    const data = board as BoardPayload;

    // Add delay for realism
    await delay(1000);

    if (id === "TICKET-1") {
      return HttpResponse.json(
        { error: `Internal server error` },
        { status: 500 },
      );
    }

    for (const col of data.columns) {
      const cardIndex = col.cards.findIndex(
        (c) => c.id.toLowerCase() === id.toLowerCase(),
      );

      if (cardIndex !== -1) {
        // Update the card with new data
        col.cards[cardIndex] = { ...col.cards[cardIndex], ...payload };
        return HttpResponse.json(col.cards[cardIndex]);
      }
    }

    return HttpResponse.json(
      { error: `Card ${id} not found` },
      { status: 404 },
    );
  }),
];
