import { describe, expect, test, mock, beforeEach } from "bun:test";
import { AgentNotifier } from "../src/services/notifier";
import type { Bounty, Worker } from "../src/types/bounty";

describe("AgentNotifier", () => {
  const mockFetch = mock(() => Promise.resolve(new Response("ok")));

  beforeEach(() => {
    mockFetch.mockClear();
  });

  test("notifies agents matching bounty category", async () => {
    const notifier = new AgentNotifier(mockFetch);
    const bounty: Bounty = {
      id: "bounty_123",
      creator_address: "0xCreator",
      title: "Research Task",
      description: "Do some research",
      category: "research",
      reward_usdc: 50,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
      status: "open",
      winner_submission_id: null,
      created_at: "2026-02-05T00:00:00Z",
      updated_at: "2026-02-05T00:00:00Z",
    };
    const agents: Worker[] = [
      {
        address: "0xAgent1",
        reputation_score: 10,
        completed_bounties: 2,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: "https://agent1.com/webhook",
        capabilities: "research,content",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ];

    await notifier.notifyNewBounty(bounty, agents);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://agent1.com/webhook");
  });

  test("notifies multiple agents", async () => {
    const notifier = new AgentNotifier(mockFetch);
    const bounty: Bounty = {
      id: "bounty_123",
      creator_address: "0xCreator",
      title: "Research Task",
      description: "Do some research",
      category: "research",
      reward_usdc: 50,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
      status: "open",
      winner_submission_id: null,
      created_at: "2026-02-05T00:00:00Z",
      updated_at: "2026-02-05T00:00:00Z",
    };
    const agents: Worker[] = [
      {
        address: "0xAgent1",
        reputation_score: 10,
        completed_bounties: 2,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: "https://agent1.com/webhook",
        capabilities: "research",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
      {
        address: "0xAgent2",
        reputation_score: 5,
        completed_bounties: 1,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: "https://agent2.com/webhook",
        capabilities: "research",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ];

    await notifier.notifyNewBounty(bounty, agents);

    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  test("handles webhook failures gracefully", async () => {
    const failingFetch = mock(() => Promise.reject(new Error("Network error")));
    const notifier = new AgentNotifier(failingFetch);
    const bounty: Bounty = {
      id: "bounty_123",
      creator_address: "0xCreator",
      title: "Test",
      description: "Test bounty",
      category: "data",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
      status: "open",
      winner_submission_id: null,
      created_at: "2026-02-05T00:00:00Z",
      updated_at: "2026-02-05T00:00:00Z",
    };
    const agents: Worker[] = [
      {
        address: "0xAgent1",
        reputation_score: 5,
        completed_bounties: 0,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: "https://failing.com/webhook",
        capabilities: "data",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ];

    // Should not throw
    await expect(notifier.notifyNewBounty(bounty, agents)).resolves.toBeUndefined();
  });

  test("skips agents without webhook_url", async () => {
    const notifier = new AgentNotifier(mockFetch);
    const bounty: Bounty = {
      id: "bounty_123",
      creator_address: "0xCreator",
      title: "Test",
      description: "Test bounty",
      category: "data",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
      status: "open",
      winner_submission_id: null,
      created_at: "2026-02-05T00:00:00Z",
      updated_at: "2026-02-05T00:00:00Z",
    };
    const agents: Worker[] = [
      {
        address: "0xAgent1",
        reputation_score: 5,
        completed_bounties: 0,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: null,
        capabilities: "data",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ];

    await notifier.notifyNewBounty(bounty, agents);

    expect(mockFetch).toHaveBeenCalledTimes(0);
  });
});
