import { Hono } from "hono";
import { z } from "zod";
import { BountyRepository } from "../repositories/bounty";
import { SubmissionRepository } from "../repositories/submission";
import { WorkerRepository } from "../repositories/worker";
import { getDb } from "../db";

const submissions = new Hono();

const submitSchema = z.object({
  deliverable_url: z.string().url(),
  message: z.string().max(2000).optional(),
});

const approveSchema = z.object({
  submission_id: z.string(),
});

// POST /bounties/:id/submit
submissions.post("/:id/submit", async (c) => {
  const bountyId = c.req.param("id");
  const workerAddress = c.req.header("X-Worker-Address");

  if (!workerAddress) {
    return c.json({ error: "X-Worker-Address header required" }, 400);
  }

  const body = await c.req.json();
  const validation = submitSchema.safeParse(body);
  if (!validation.success) {
    return c.json({ error: "Validation failed", details: validation.error.issues }, 400);
  }

  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const submissionRepo = new SubmissionRepository(db);
  const workerRepo = new WorkerRepository(db);

  const bounty = bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }
  if (bounty.status !== "open") {
    return c.json({ error: "Bounty is not open for submissions" }, 400);
  }

  const count = submissionRepo.countByBounty(bountyId);
  if (count >= bounty.max_submissions) {
    return c.json({ error: "Maximum submissions reached" }, 400);
  }

  workerRepo.getOrCreate(workerAddress);

  try {
    const submission = submissionRepo.create({
      bounty_id: bountyId,
      worker_address: workerAddress,
      deliverable_url: validation.data.deliverable_url,
      message: validation.data.message,
    });
    return c.json(submission, 201);
  } catch (err) {
    if ((err as Error).message.includes("UNIQUE constraint")) {
      return c.json({ error: "You have already submitted to this bounty" }, 400);
    }
    throw err;
  }
});

// GET /bounties/:id/submissions
submissions.get("/:id/submissions", (c) => {
  const bountyId = c.req.param("id");
  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const submissionRepo = new SubmissionRepository(db);

  const bounty = bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }

  const results = submissionRepo.listByBounty(bountyId);
  return c.json(results);
});

// POST /bounties/:id/approve
submissions.post("/:id/approve", async (c) => {
  const bountyId = c.req.param("id");
  const creatorAddress = c.req.header("X-Creator-Address");

  if (!creatorAddress) {
    return c.json({ error: "X-Creator-Address header required" }, 400);
  }

  const body = await c.req.json();
  const validation = approveSchema.safeParse(body);
  if (!validation.success) {
    return c.json({ error: "Validation failed", details: validation.error.issues }, 400);
  }

  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const submissionRepo = new SubmissionRepository(db);
  const workerRepo = new WorkerRepository(db);

  const bounty = bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }
  if (bounty.creator_address !== creatorAddress) {
    return c.json({ error: "Only bounty creator can approve" }, 403);
  }
  if (bounty.status === "completed") {
    return c.json({ error: "Bounty already completed" }, 400);
  }

  const submission = submissionRepo.findById(validation.data.submission_id);
  if (!submission || submission.bounty_id !== bountyId) {
    return c.json({ error: "Submission not found" }, 404);
  }

  const updatedSubmission = submissionRepo.updateStatus(submission.id, "approved");
  const updatedBounty = bountyRepo.setWinner(bountyId, submission.id);

  const reputationPoints = 10 + Math.floor(bounty.reward_usdc / 10);
  const updatedWorker = workerRepo.incrementReputation(submission.worker_address, reputationPoints);

  return c.json({
    bounty: updatedBounty,
    submission: updatedSubmission,
    worker: updatedWorker,
    payout: {
      amount_usdc: bounty.reward_usdc,
      platform_fee_usdc: Math.floor(bounty.reward_usdc * 0.05),
      worker_receives_usdc: bounty.reward_usdc - Math.floor(bounty.reward_usdc * 0.05),
    },
  });
});

export default submissions;
