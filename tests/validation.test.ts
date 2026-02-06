import { describe, expect, test } from "bun:test";
import { validateCreateBounty, validateBountyFilters } from "../src/validation/bounty";

describe("Bounty Validation", () => {
  test("validates valid bounty creation", () => {
    const result = validateCreateBounty({
      title: "Research Base TVL",
      description: "Analyze TVL changes on Base L2",
      category: "research",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });
    expect(result.success).toBe(true);
  });

  test("rejects invalid category", () => {
    const result = validateCreateBounty({
      title: "Test Bounty Title",
      description: "This is a test bounty description that is long enough",
      category: "invalid",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  test("rejects negative reward", () => {
    const result = validateCreateBounty({
      title: "Test Bounty Title",
      description: "This is a test bounty description that is long enough",
      category: "research",
      reward_usdc: -5,
      deadline: "2026-02-10T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  test("rejects short title", () => {
    const result = validateCreateBounty({
      title: "Hi",
      description: "This is a test bounty description that is long enough",
      category: "research",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  test("rejects short description", () => {
    const result = validateCreateBounty({
      title: "Test Bounty Title",
      description: "Too short",
      category: "research",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  test("validates bounty filters", () => {
    const result = validateBountyFilters({
      category: "research",
      min_reward: 10,
      status: "open",
    });
    expect(result.success).toBe(true);
  });

  test("validates empty filters", () => {
    const result = validateBountyFilters({});
    expect(result.success).toBe(true);
  });
});
