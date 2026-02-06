import { Hono } from "hono";
import { z } from "zod";
import { SupabaseBountyRepository } from "../repositories/bounty-supabase";
import { SupabaseSubmissionRepository } from "../repositories/submission-supabase";
import { SupabaseWorkerRepository } from "../repositories/worker-supabase";
import { getSupabase } from "../db/supabase";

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

  const supabase = getSupabase();
  const bountyRepo = new SupabaseBountyRepository(supabase);
  const submissionRepo = new SupabaseSubmissionRepository(supabase);
  const workerRepo = new SupabaseWorkerRepository(supabase);

  const bounty = await bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }
  if (bounty.status !== "open") {
    return c.json({ error: "Bounty is not open for submissions" }, 400);
  }

  const count = await submissionRepo.countByBounty(bountyId);
  if (count >= bounty.max_submissions) {
    return c.json({ error: "Maximum submissions reached" }, 400);
  }

  await workerRepo.getOrCreate(workerAddress);

  try {
    const submission = await submissionRepo.create({
      bounty_id: bountyId,
      worker_address: workerAddress,
      deliverable_url: validation.data.deliverable_url,
      message: validation.data.message,
    });
    return c.json(submission, 201);
  } catch (err) {
    if ((err as Error).message.includes("duplicate key")) {
      return c.json({ error: "You have already submitted to this bounty" }, 400);
    }
    throw err;
  }
});

// GET /bounties/:id/submissions
submissions.get("/:id/submissions", async (c) => {
  const bountyId = c.req.param("id");
  const supabase = getSupabase();
  const bountyRepo = new SupabaseBountyRepository(supabase);
  const submissionRepo = new SupabaseSubmissionRepository(supabase);

  const bounty = await bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }

  const results = await submissionRepo.listByBounty(bountyId);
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

  const supabase = getSupabase();
  const bountyRepo = new SupabaseBountyRepository(supabase);
  const submissionRepo = new SupabaseSubmissionRepository(supabase);
  const workerRepo = new SupabaseWorkerRepository(supabase);

  const bounty = await bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }
  if (bounty.creator_address !== creatorAddress) {
    return c.json({ error: "Only bounty creator can approve" }, 403);
  }
  if (bounty.status === "completed") {
    return c.json({ error: "Bounty already completed" }, 400);
  }

  const submission = await submissionRepo.findById(validation.data.submission_id);
  if (!submission || submission.bounty_id !== bountyId) {
    return c.json({ error: "Submission not found" }, 404);
  }

  const updatedSubmission = await submissionRepo.updateStatus(submission.id, "approved");
  const updatedBounty = await bountyRepo.setWinner(bountyId, submission.id);

  const reputationPoints = 10 + Math.floor(bounty.reward_usdc / 10);
  const updatedWorker = await workerRepo.incrementReputation(submission.worker_address, reputationPoints);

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
