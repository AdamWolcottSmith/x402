import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { app } from "../src/index";
import { closeDb } from "../src/db";

describe("Bounties API", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
  });

  afterAll(() => {
    closeDb();
  });

  test("POST /bounties creates a bounty", async () => {
    const res = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Research Base TVL trends",
        description: "Analyze TVL changes on Base L2 over past 30 days with charts",
        category: "research",
        reward_usdc: 25,
        deadline: "2026-02-10T00:00:00Z",
        max_submissions: 5,
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.id).toBeDefined();
    expect(data.title).toBe("Research Base TVL trends");
    expect(data.status).toBe("open");
  });

  test("POST /bounties requires X-Creator-Address header", async () => {
    const res = await app.request("/bounties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "Test Bounty",
        description: "A test bounty description here",
        category: "research",
        reward_usdc: 25,
        deadline: "2026-02-10T00:00:00Z",
      }),
    });

    expect(res.status).toBe(400);
  });

  test("GET /bounties lists bounties", async () => {
    await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Test Bounty For Listing",
        description: "A bounty to test the listing endpoint",
        category: "content",
        reward_usdc: 15,
        deadline: "2026-02-15T00:00:00Z",
      }),
    });

    const res = await app.request("/bounties");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThan(0);
  });

  test("GET /bounties/:id returns a bounty", async () => {
    const createRes = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Specific Bounty Test",
        description: "A bounty to test fetching by ID",
        category: "data",
        reward_usdc: 30,
        deadline: "2026-02-20T00:00:00Z",
      }),
    });
    const created = await createRes.json();

    const res = await app.request(`/bounties/${created.id}`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe(created.id);
  });

  test("GET /bounties/:id returns 404 for unknown id", async () => {
    const res = await app.request("/bounties/nonexistent123");
    expect(res.status).toBe(404);
  });

  test("GET /bounties filters by category", async () => {
    await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Research Bounty Filter Test",
        description: "A research bounty to test filtering",
        category: "research",
        reward_usdc: 20,
        deadline: "2026-02-15T00:00:00Z",
      }),
    });

    const res = await app.request("/bounties?category=research");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.every((b: { category: string }) => b.category === "research")).toBe(true);
  });
});
