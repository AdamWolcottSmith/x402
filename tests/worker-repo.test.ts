import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { WorkerRepository } from "../src/repositories/worker";
import { getDb, closeDb } from "../src/db";

describe("WorkerRepository", () => {
  let repo: WorkerRepository;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    repo = new WorkerRepository(getDb());
  });

  afterAll(() => {
    closeDb();
  });

  test("creates or gets a worker", () => {
    const worker = repo.getOrCreate("0xWorker1");
    expect(worker.address).toBe("0xWorker1");
    expect(worker.reputation_score).toBe(0);
  });

  test("returns existing worker on duplicate call", () => {
    repo.getOrCreate("0xWorker1");
    const worker = repo.getOrCreate("0xWorker1");
    expect(worker.address).toBe("0xWorker1");
  });

  test("increments reputation on bounty completion", () => {
    repo.getOrCreate("0xWorker1");
    const updated = repo.incrementReputation("0xWorker1", 10);
    expect(updated.reputation_score).toBe(10);
    expect(updated.completed_bounties).toBe(1);
  });

  test("registers agent with webhook", () => {
    const agent = repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://agent.example.com/webhook",
      capabilities: "research,data",
    });
    expect(agent.is_agent).toBe(true);
    expect(agent.webhook_url).toBe("https://agent.example.com/webhook");
  });

  test("lists agents by capability", () => {
    repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://a1.com/webhook",
      capabilities: "research,content",
    });
    repo.registerAgent({
      address: "0xAgent2",
      webhook_url: "https://a2.com/webhook",
      capabilities: "data,content",
    });

    const researchAgents = repo.listAgentsByCapability("research");
    expect(researchAgents.length).toBe(1);
    expect(researchAgents[0].address).toBe("0xAgent1");
  });

  test("seed agents start with reputation 5", () => {
    const agent = repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://agent.example.com/webhook",
      capabilities: "research",
      is_seed: true,
    });
    expect(agent.reputation_score).toBe(5);
  });

  test("lists all agents", () => {
    repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://a1.com/webhook",
      capabilities: "research",
    });
    repo.registerAgent({
      address: "0xAgent2",
      webhook_url: "https://a2.com/webhook",
      capabilities: "data",
    });

    const agents = repo.listAllAgents();
    expect(agents.length).toBe(2);
  });
});
