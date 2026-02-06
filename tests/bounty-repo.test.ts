import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { BountyRepository } from "../src/repositories/bounty";
import { getDb, closeDb } from "../src/db";

describe("BountyRepository", () => {
  let repo: BountyRepository;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    repo = new BountyRepository(getDb());
  });

  afterAll(() => {
    closeDb();
  });

  test("creates a bounty", () => {
    const bounty = repo.create({
      creator_address: "0x123",
      title: "Research Base TVL",
      description: "Analyze TVL changes on Base L2 over 30 days",
      category: "research",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    expect(bounty.id).toBeDefined();
    expect(bounty.title).toBe("Research Base TVL");
    expect(bounty.status).toBe("open");
  });

  test("finds bounty by id", () => {
    const created = repo.create({
      creator_address: "0x123",
      title: "Test Bounty",
      description: "This is a test bounty description",
      category: "content",
      reward_usdc: 10,
      deadline: "2026-02-15T00:00:00Z",
      max_submissions: 3,
    });

    const found = repo.findById(created.id);
    expect(found).not.toBeNull();
    expect(found?.title).toBe("Test Bounty");
  });

  test("returns null for non-existent bounty", () => {
    const found = repo.findById("nonexistent");
    expect(found).toBeNull();
  });

  test("lists bounties with filters", () => {
    repo.create({
      creator_address: "0x123",
      title: "Research 1",
      description: "Research bounty description here",
      category: "research",
      reward_usdc: 20,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });
    repo.create({
      creator_address: "0x123",
      title: "Content 1",
      description: "Content bounty description here",
      category: "content",
      reward_usdc: 15,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    const research = repo.list({ category: "research" });
    expect(research.length).toBe(1);
    expect(research[0].category).toBe("research");
  });

  test("updates bounty status", () => {
    const bounty = repo.create({
      creator_address: "0x123",
      title: "Test Bounty",
      description: "This is a test bounty description",
      category: "data",
      reward_usdc: 30,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    const updated = repo.updateStatus(bounty.id, "completed");
    expect(updated?.status).toBe("completed");
  });

  test("sets winner on bounty", () => {
    const bounty = repo.create({
      creator_address: "0x123",
      title: "Test Bounty",
      description: "This is a test bounty description",
      category: "data",
      reward_usdc: 30,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    const updated = repo.setWinner(bounty.id, "sub_123");
    expect(updated?.winner_submission_id).toBe("sub_123");
    expect(updated?.status).toBe("completed");
  });
});
