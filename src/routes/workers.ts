import { Hono } from "hono";
import { z } from "zod";
import { WorkerRepository } from "../repositories/worker";
import { getDb } from "../db";
import { getReputationTier } from "../types/bounty";

const workers = new Hono();

const registerAgentSchema = z.object({
  address: z.string().min(10),
  webhook_url: z.string().url(),
  capabilities: z.string(),
  is_seed: z.boolean().optional(),
});

// GET /reputation/:address
workers.get("/reputation/:address", (c) => {
  const address = c.req.param("address");
  const repo = new WorkerRepository(getDb());
  const worker = repo.findByAddress(address);

  if (!worker) {
    return c.json({
      address,
      score: 0,
      tier: "new",
      completed_bounties: 0,
      disputes_won: 0,
      disputes_lost: 0,
    });
  }

  return c.json({
    address: worker.address,
    score: worker.reputation_score,
    tier: getReputationTier(worker.reputation_score),
    completed_bounties: worker.completed_bounties,
    disputes_won: worker.disputes_won,
    disputes_lost: worker.disputes_lost,
    is_agent: worker.is_agent,
  });
});

// POST /agents
workers.post("/agents", async (c) => {
  const body = await c.req.json();
  const validation = registerAgentSchema.safeParse(body);

  if (!validation.success) {
    return c.json({ error: "Validation failed", details: validation.error.issues }, 400);
  }

  const repo = new WorkerRepository(getDb());
  const agent = repo.registerAgent(validation.data);

  return c.json({
    ...agent,
    is_agent: Boolean(agent.is_agent),
  }, 201);
});

// GET /agents
workers.get("/agents", (c) => {
  const capability = c.req.query("capability");
  const repo = new WorkerRepository(getDb());

  const agents = capability
    ? repo.listAgentsByCapability(capability)
    : repo.listAllAgents();

  return c.json(agents);
});

export default workers;
