import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { app } from "../src/index";
import { closeDb } from "../src/db";

describe("Submissions API", () => {
  let testBountyId: string;

  beforeEach(async () => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();

    const res = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        title: "Test Bounty for Submissions",
        description: "A bounty to test the submission flow",
        category: "research",
        reward_usdc: 50,
        deadline: "2026-02-20T00:00:00Z",
        max_submissions: 5,
      }),
    });
    const bounty = await res.json();
    testBountyId = bounty.id;
  });

  afterAll(() => {
    closeDb();
  });

  test("POST /bounties/:id/submit creates a submission", async () => {
    const res = await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/my-research",
        message: "Here is my analysis",
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.id).toBeDefined();
    expect(data.bounty_id).toBe(testBountyId);
    expect(data.status).toBe("pending");
  });

  test("GET /bounties/:id/submissions lists submissions", async () => {
    await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result1",
      }),
    });
    await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker2",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result2",
      }),
    });

    const res = await app.request(`/bounties/${testBountyId}/submissions`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBe(2);
  });

  test("POST /bounties/:id/approve approves and pays out", async () => {
    const submitRes = await app.request(`/bounties/${testBountyId}/submit`, {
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

    const res = await app.request(`/bounties/${testBountyId}/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        submission_id: submission.id,
      }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.bounty.status).toBe("completed");
    expect(data.submission.status).toBe("approved");
    expect(data.worker.completed_bounties).toBe(1);
    expect(data.payout.worker_receives_usdc).toBe(48); // 50 - floor(50*0.05) = 50 - 2
  });

  test("POST /bounties/:id/approve rejects non-creator", async () => {
    const submitRes = await app.request(`/bounties/${testBountyId}/submit`, {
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

    const res = await app.request(`/bounties/${testBountyId}/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xNotCreator",
      },
      body: JSON.stringify({
        submission_id: submission.id,
      }),
    });

    expect(res.status).toBe(403);
  });
});
