import { Hono } from "hono";
import { SupabaseBountyRepository } from "../repositories/bounty-supabase";
import { SupabaseWorkerRepository } from "../repositories/worker-supabase";
import { validateCreateBounty, validateBountyFilters } from "../validation/bounty";
import { getSupabase } from "../db/supabase";
import { AgentNotifier } from "../services/notifier";

const bounties = new Hono();

bounties.post("/", async (c) => {
  const body = await c.req.json();
  const creatorAddress = c.req.header("X-Creator-Address");

  if (!creatorAddress) {
    return c.json({ error: "X-Creator-Address header required" }, 400);
  }

  const validation = validateCreateBounty(body);
  if (!validation.success) {
    return c.json({ error: "Validation failed", details: validation.error.issues }, 400);
  }

  const supabase = getSupabase();
  const bountyRepo = new SupabaseBountyRepository(supabase);
  const workerRepo = new SupabaseWorkerRepository(supabase);

  const bounty = await bountyRepo.create({
    ...validation.data,
    creator_address: creatorAddress,
  });

  // Notify agents matching this category
  const agents = await workerRepo.listAgentsByCapability(bounty.category);
  if (agents.length > 0) {
    const notifier = new AgentNotifier();
    notifier.notifyNewBounty(bounty, agents).catch(console.error);
  }

  return c.json(bounty, 201);
});

bounties.get("/", async (c) => {
  const filters = {
    category: c.req.query("category"),
    status: c.req.query("status"),
    min_reward: c.req.query("min_reward") ? Number(c.req.query("min_reward")) : undefined,
    max_reward: c.req.query("max_reward") ? Number(c.req.query("max_reward")) : undefined,
    creator: c.req.query("creator"),
  };

  const cleanFilters = Object.fromEntries(
    Object.entries(filters).filter(([_, v]) => v !== undefined)
  );

  const validation = validateBountyFilters(cleanFilters);
  if (!validation.success) {
    return c.json({ error: "Invalid filters", details: validation.error.issues }, 400);
  }

  const repo = new SupabaseBountyRepository(getSupabase());
  const results = await repo.list(validation.data);
  return c.json(results);
});

bounties.get("/:id", async (c) => {
  const id = c.req.param("id");
  const repo = new SupabaseBountyRepository(getSupabase());
  const bounty = await repo.findById(id);

  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }

  return c.json(bounty);
});

export default bounties;
