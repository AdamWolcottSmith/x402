import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { SubmissionRepository } from "../src/repositories/submission";
import { BountyRepository } from "../src/repositories/bounty";
import { getDb, closeDb } from "../src/db";

describe("SubmissionRepository", () => {
  let submissionRepo: SubmissionRepository;
  let bountyRepo: BountyRepository;
  let testBountyId: string;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    const db = getDb();
    submissionRepo = new SubmissionRepository(db);
    bountyRepo = new BountyRepository(db);

    const bounty = bountyRepo.create({
      creator_address: "0xCreator",
      title: "Test Bounty",
      description: "A test bounty for submissions",
      category: "research",
      reward_usdc: 50,
      deadline: "2026-02-15T00:00:00Z",
      max_submissions: 5,
    });
    testBountyId = bounty.id;
  });

  afterAll(() => {
    closeDb();
  });

  test("creates a submission", () => {
    const submission = submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result",
      message: "Here is my submission",
    });

    expect(submission.id).toBeDefined();
    expect(submission.id.startsWith("sub_")).toBe(true);
    expect(submission.bounty_id).toBe(testBountyId);
    expect(submission.status).toBe("pending");
  });

  test("lists submissions for a bounty", () => {
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result1",
    });
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker2",
      deliverable_url: "https://example.com/result2",
    });

    const submissions = submissionRepo.listByBounty(testBountyId);
    expect(submissions.length).toBe(2);
  });

  test("counts submissions for a bounty", () => {
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result1",
    });
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker2",
      deliverable_url: "https://example.com/result2",
    });

    const count = submissionRepo.countByBounty(testBountyId);
    expect(count).toBe(2);
  });

  test("prevents duplicate submissions from same worker", () => {
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result1",
    });

    expect(() => {
      submissionRepo.create({
        bounty_id: testBountyId,
        worker_address: "0xWorker1",
        deliverable_url: "https://example.com/result2",
      });
    }).toThrow();
  });

  test("updates submission status", () => {
    const submission = submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result",
    });

    const updated = submissionRepo.updateStatus(submission.id, "approved");
    expect(updated?.status).toBe("approved");
  });
});
