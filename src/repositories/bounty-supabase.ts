import { SupabaseClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import type { Bounty, BountyCategory, BountyStatus } from "../types/bounty";

export interface CreateBountyData {
  creator_address: string;
  title: string;
  description: string;
  category: BountyCategory;
  reward_usdc: number;
  deadline: string;
  max_submissions: number;
}

export interface BountyFilters {
  category?: BountyCategory;
  status?: BountyStatus;
  min_reward?: number;
  max_reward?: number;
  creator?: string;
}

export class SupabaseBountyRepository {
  constructor(private supabase: SupabaseClient) {}

  async create(data: CreateBountyData): Promise<Bounty> {
    const id = nanoid();
    const { error } = await this.supabase.from("bounties").insert({
      id,
      creator_address: data.creator_address,
      title: data.title,
      description: data.description,
      category: data.category,
      reward_usdc: data.reward_usdc,
      deadline: data.deadline,
      max_submissions: data.max_submissions,
    });

    if (error) throw new Error(`Failed to create bounty: ${error.message}`);
    return (await this.findById(id))!;
  }

  async findById(id: string): Promise<Bounty | null> {
    const { data, error } = await this.supabase
      .from("bounties")
      .select("*")
      .eq("id", id)
      .single();

    if (error && error.code !== "PGRST116") {
      throw new Error(`Failed to find bounty: ${error.message}`);
    }
    return data as Bounty | null;
  }

  async list(filters: BountyFilters = {}): Promise<Bounty[]> {
    let query = this.supabase.from("bounties").select("*");

    if (filters.category) {
      query = query.eq("category", filters.category);
    }
    if (filters.status) {
      query = query.eq("status", filters.status);
    }
    if (filters.min_reward) {
      query = query.gte("reward_usdc", filters.min_reward);
    }
    if (filters.max_reward) {
      query = query.lte("reward_usdc", filters.max_reward);
    }
    if (filters.creator) {
      query = query.eq("creator_address", filters.creator);
    }

    const { data, error } = await query.order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to list bounties: ${error.message}`);
    return (data || []) as Bounty[];
  }

  async updateStatus(id: string, status: BountyStatus): Promise<Bounty | null> {
    const { error } = await this.supabase
      .from("bounties")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw new Error(`Failed to update bounty status: ${error.message}`);
    return this.findById(id);
  }

  async setWinner(bountyId: string, submissionId: string): Promise<Bounty | null> {
    const { error } = await this.supabase
      .from("bounties")
      .update({
        winner_submission_id: submissionId,
        status: "completed",
        updated_at: new Date().toISOString(),
      })
      .eq("id", bountyId);

    if (error) throw new Error(`Failed to set winner: ${error.message}`);
    return this.findById(bountyId);
  }
}
