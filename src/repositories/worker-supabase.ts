import { SupabaseClient } from "@supabase/supabase-js";
import type { Worker } from "../types/bounty";

export interface RegisterAgentData {
  address: string;
  webhook_url: string;
  capabilities: string;
  is_seed?: boolean;
}

export class SupabaseWorkerRepository {
  constructor(private supabase: SupabaseClient) {}

  async getOrCreate(address: string): Promise<Worker> {
    const existing = await this.findByAddress(address);
    if (existing) return existing;

    const { error } = await this.supabase.from("workers").insert({ address });
    if (error) throw new Error(`Failed to create worker: ${error.message}`);
    return (await this.findByAddress(address))!;
  }

  async findByAddress(address: string): Promise<Worker | null> {
    const { data, error } = await this.supabase
      .from("workers")
      .select("*")
      .eq("address", address)
      .single();

    if (error && error.code !== "PGRST116") {
      throw new Error(`Failed to find worker: ${error.message}`);
    }
    return data as Worker | null;
  }

  async incrementReputation(address: string, points: number): Promise<Worker> {
    // First get current values
    const worker = await this.findByAddress(address);
    if (!worker) throw new Error(`Worker not found: ${address}`);

    const { error } = await this.supabase
      .from("workers")
      .update({
        reputation_score: worker.reputation_score + points,
        completed_bounties: worker.completed_bounties + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("address", address);

    if (error) throw new Error(`Failed to update reputation: ${error.message}`);
    return (await this.findByAddress(address))!;
  }

  async registerAgent(data: RegisterAgentData): Promise<Worker> {
    const initialRep = data.is_seed ? 5 : 0;
    const existing = await this.findByAddress(data.address);

    if (existing) {
      const { error } = await this.supabase
        .from("workers")
        .update({
          webhook_url: data.webhook_url,
          capabilities: data.capabilities,
          is_agent: true,
          updated_at: new Date().toISOString(),
        })
        .eq("address", data.address);

      if (error) throw new Error(`Failed to update agent: ${error.message}`);
    } else {
      const { error } = await this.supabase.from("workers").insert({
        address: data.address,
        webhook_url: data.webhook_url,
        capabilities: data.capabilities,
        is_agent: true,
        reputation_score: initialRep,
      });

      if (error) throw new Error(`Failed to register agent: ${error.message}`);
    }

    return (await this.findByAddress(data.address))!;
  }

  async listAgentsByCapability(capability: string): Promise<Worker[]> {
    const { data, error } = await this.supabase
      .from("workers")
      .select("*")
      .eq("is_agent", true)
      .ilike("capabilities", `%${capability}%`)
      .order("reputation_score", { ascending: false });

    if (error) throw new Error(`Failed to list agents: ${error.message}`);
    return (data || []) as Worker[];
  }

  async listAllAgents(): Promise<Worker[]> {
    const { data, error } = await this.supabase
      .from("workers")
      .select("*")
      .eq("is_agent", true)
      .order("reputation_score", { ascending: false });

    if (error) throw new Error(`Failed to list agents: ${error.message}`);
    return (data || []) as Worker[];
  }
}
