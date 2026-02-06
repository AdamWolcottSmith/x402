import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { app } from "../src/index";
import { closeDb } from "../src/db";

describe("Workers API", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
  });

  afterAll(() => {
    closeDb();
  });

  test("GET /reputation/:address returns default for unknown address", async () => {
    const res = await app.request("/reputation/0xUnknown");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.address).toBe("0xUnknown");
    expect(data.score).toBe(0);
    expect(data.tier).toBe("new");
  });

  test("GET /reputation/:address returns worker reputation", async () => {
    // Create a bounty and complete it to give a worker some reputation
    const bountyRes = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        title: "Test Reputation Bounty",
        description: "A bounty to test reputation API",
        category: "research",
        reward_usdc: 50,
        deadline: "2026-02-20T00:00:00Z",
      }),
    });
    const bounty = await bountyRes.json();

    const submitRes = await app.request(`/bounties/${bounty.id}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result",
      }),
    });
    const submission = await submitRes.json();

    await app.request(`/bounties/${bounty.id}/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        submission_id: submission.id,
      }),
    });

    const res = await app.request("/reputation/0xWorker1");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.address).toBe("0xWorker1");
    expect(data.completed_bounties).toBe(1);
    expect(data.score).toBeGreaterThan(0);
  });

  test("POST /agents registers an agent", async () => {
    const res = await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent1234",
        webhook_url: "https://agent.example.com/webhook",
        capabilities: "research,content",
        is_seed: true,
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.is_agent).toBe(true);
    expect(data.reputation_score).toBe(5); // seed agents start at 5
  });

  test("GET /agents lists registered agents", async () => {
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent1234",
        webhook_url: "https://a1.com/webhook",
        capabilities: "research",
      }),
    });
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent5678",
        webhook_url: "https://a2.com/webhook",
        capabilities: "data",
      }),
    });

    const res = await app.request("/agents");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBe(2);
  });

  test("GET /agents filters by capability", async () => {
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent1234",
        webhook_url: "https://a1.com/webhook",
        capabilities: "research,content",
      }),
    });
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent5678",
        webhook_url: "https://a2.com/webhook",
        capabilities: "data",
      }),
    });

    const res = await app.request("/agents?capability=research");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBe(1);
    expect(data[0].address).toBe("0xAgent1234");
  });
});
