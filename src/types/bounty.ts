export type BountyCategory = "research" | "content" | "data";
export type BountyStatus = "open" | "in_progress" | "completed" | "cancelled" | "expired";
export type SubmissionStatus = "pending" | "selected" | "approved" | "rejected";

export interface Bounty {
  id: string;
  creator_address: string;
  title: string;
  description: string;
  category: BountyCategory;
  reward_usdc: number;
  deadline: string;
  max_submissions: number;
  status: BountyStatus;
  winner_submission_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Submission {
  id: string;
  bounty_id: string;
  worker_address: string;
  deliverable_url: string;
  message: string | null;
  status: SubmissionStatus;
  created_at: string;
}

export interface Worker {
  address: string;
  reputation_score: number;
  completed_bounties: number;
  disputes_won: number;
  disputes_lost: number;
  is_agent: boolean | number;
  webhook_url: string | null;
  capabilities: string | null;
  created_at: string;
  updated_at: string;
}

export type ReputationTier = "new" | "trusted" | "expert" | "elite";

export function getReputationTier(score: number): ReputationTier {
  if (score > 100) return "elite";
  if (score > 50) return "expert";
  if (score > 10) return "trusted";
  return "new";
}
