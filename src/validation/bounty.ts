import { z } from "zod";

const bountyCategories = ["research", "content", "data"] as const;
const bountyStatuses = ["open", "in_progress", "completed", "cancelled", "expired"] as const;

export const createBountySchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().min(20).max(5000),
  category: z.enum(bountyCategories),
  reward_usdc: z.number().positive().max(10000),
  deadline: z.string().datetime(),
  max_submissions: z.number().int().positive().max(20).default(5),
});

export const bountyFiltersSchema = z.object({
  category: z.enum(bountyCategories).optional(),
  min_reward: z.number().positive().optional(),
  max_reward: z.number().positive().optional(),
  status: z.enum(bountyStatuses).optional(),
  creator: z.string().optional(),
});

export type CreateBountyInput = z.infer<typeof createBountySchema>;
export type BountyFilters = z.infer<typeof bountyFiltersSchema>;

export function validateCreateBounty(data: unknown) {
  return createBountySchema.safeParse(data);
}

export function validateBountyFilters(data: unknown) {
  return bountyFiltersSchema.safeParse(data);
}
