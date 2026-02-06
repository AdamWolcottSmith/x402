import { Hono } from "hono";
import { z } from "zod";
import { SupabaseWorkerRepository } from "../repositories/worker-supabase";
import { getSupabase } from "../db/supabase";
import { getReputationTier } from "../types/bounty";

const workers = new Hono();

const registerAgentSchema = z.object({
  address: z.string().min(10),
  webhook_url: z.string().url(),
  capabilities: z.string(),
  is_seed: z.boolean().optional(),
});

// GET /reputation/:address
workers.get("/reputation/:address", async (c) => {
  const address = c.req.param("address");
  const repo = new SupabaseWorkerRepository(getSupabase());
  const worker = await repo.findByAddress(address);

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

  const repo = new SupabaseWorkerRepository(getSupabase());
  const agent = await repo.registerAgent(validation.data);

  return c.json({
    ...agent,
    is_agent: Boolean(agent.is_agent),
  }, 201);
});

// GET /agents
workers.get("/agents", async (c) => {
  const capability = c.req.query("capability");
  const repo = new SupabaseWorkerRepository(getSupabase());

  const agents = capability
    ? await repo.listAgentsByCapability(capability)
    : await repo.listAllAgents();

  return c.json(agents);
});

export default workers;
