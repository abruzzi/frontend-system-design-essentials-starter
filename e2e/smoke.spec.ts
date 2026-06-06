import { test, expect } from "@playwright/test";

test.describe("Smoke Tests", () => {
  test("health check - app loads", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("body")).toBeVisible();
  });

  test("login page or board visible on home", async ({ page }) => {
    await page.goto("/");
    const signIn = page.getByRole("link", { name: /sign in with google/i });
    const yourWork = page.getByRole("link", { name: /your work/i });
    await expect(signIn.or(yourWork)).toBeVisible({ timeout: 15_000 });
  });

  test("API - health endpoint responds", async ({ request }) => {
    const response = await request.get("/health");
    expect(response.ok()).toBeTruthy();
    const body = (await response.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  test("API - me or boards responds", async ({ request }) => {
    const me = await request.get("/api/me");
    expect([200, 401]).toContain(me.status());

    if (me.status() === 200) {
      const board = await request.get("/api/board/1");
      expect(board.ok()).toBeTruthy();
      return;
    }

    const board = await request.get("/api/board/1");
    expect([401, 200]).toContain(board.status());
  });

  test("critical path - can view board or login", async ({ page }) => {
    await page.goto("/board/1");
    const signIn = page.getByRole("link", { name: /sign in with google/i });
    const article = page.locator("article").first();
    await expect(signIn.or(article)).toBeVisible({ timeout: 15_000 });
    if (await article.isVisible()) {
      await expect(page.locator("article")).not.toHaveCount(0);
    }
  });
});
