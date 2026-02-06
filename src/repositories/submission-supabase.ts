import { SupabaseClient } from "@supabase/supabase-js";
import { nanoid } from "nanoid";
import type { Submission, SubmissionStatus } from "../types/bounty";

export interface CreateSubmissionData {
  bounty_id: string;
  worker_address: string;
  deliverable_url: string;
  message?: string;
}

export class SupabaseSubmissionRepository {
  constructor(private supabase: SupabaseClient) {}

  async create(data: CreateSubmissionData): Promise<Submission> {
    const id = `sub_${nanoid()}`;
    const { error } = await this.supabase.from("submissions").insert({
      id,
      bounty_id: data.bounty_id,
      worker_address: data.worker_address,
      deliverable_url: data.deliverable_url,
      notes: data.message || null,
    });

    if (error) throw new Error(`Failed to create submission: ${error.message}`);
    return (await this.findById(id))!;
  }

  async findById(id: string): Promise<Submission | null> {
    const { data, error } = await this.supabase
      .from("submissions")
      .select("*")
      .eq("id", id)
      .single();

    if (error && error.code !== "PGRST116") {
      throw new Error(`Failed to find submission: ${error.message}`);
    }
    return data as Submission | null;
  }

  async listByBounty(bountyId: string): Promise<Submission[]> {
    const { data, error } = await this.supabase
      .from("submissions")
      .select("*")
      .eq("bounty_id", bountyId)
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to list submissions: ${error.message}`);
    return (data || []) as Submission[];
  }

  async listByWorker(workerAddress: string): Promise<Submission[]> {
    const { data, error } = await this.supabase
      .from("submissions")
      .select("*")
      .eq("worker_address", workerAddress)
      .order("created_at", { ascending: false });

    if (error) throw new Error(`Failed to list submissions: ${error.message}`);
    return (data || []) as Submission[];
  }

  async countByBounty(bountyId: string): Promise<number> {
    const { count, error } = await this.supabase
      .from("submissions")
      .select("*", { count: "exact", head: true })
      .eq("bounty_id", bountyId);

    if (error) throw new Error(`Failed to count submissions: ${error.message}`);
    return count || 0;
  }

  async updateStatus(id: string, status: SubmissionStatus): Promise<Submission | null> {
    const { error } = await this.supabase
      .from("submissions")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", id);

    if (error) throw new Error(`Failed to update submission status: ${error.message}`);
    return this.findById(id);
  }
}
