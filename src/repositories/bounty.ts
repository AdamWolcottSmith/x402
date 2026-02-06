import { Database } from "bun:sqlite";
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

export class BountyRepository {
  constructor(private db: Database) {}

  create(data: CreateBountyData): Bounty {
    const id = nanoid();
    const stmt = this.db.prepare(`
      INSERT INTO bounties (id, creator_address, title, description, category, reward_usdc, deadline, max_submissions)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      data.creator_address,
      data.title,
      data.description,
      data.category,
      data.reward_usdc,
      data.deadline,
      data.max_submissions
    );
    return this.findById(id)!;
  }

  findById(id: string): Bounty | null {
    const stmt = this.db.query("SELECT * FROM bounties WHERE id = ?");
    const row = stmt.get(id) as Bounty | null;
    return row || null;
  }

  list(filters: BountyFilters = {}): Bounty[] {
    let query = "SELECT * FROM bounties WHERE 1=1";
    const params: (string | number)[] = [];

    if (filters.category) {
      query += " AND category = ?";
      params.push(filters.category);
    }
    if (filters.status) {
      query += " AND status = ?";
      params.push(filters.status);
    }
    if (filters.min_reward) {
      query += " AND reward_usdc >= ?";
      params.push(filters.min_reward);
    }
    if (filters.max_reward) {
      query += " AND reward_usdc <= ?";
      params.push(filters.max_reward);
    }
    if (filters.creator) {
      query += " AND creator_address = ?";
      params.push(filters.creator);
    }

    query += " ORDER BY created_at DESC";

    const stmt = this.db.query(query);
    return stmt.all(...params) as Bounty[];
  }

  updateStatus(id: string, status: BountyStatus): Bounty | null {
    const stmt = this.db.prepare(`
      UPDATE bounties SET status = ?, updated_at = datetime('now') WHERE id = ?
    `);
    stmt.run(status, id);
    return this.findById(id);
  }

  setWinner(bountyId: string, submissionId: string): Bounty | null {
    const stmt = this.db.prepare(`
      UPDATE bounties
      SET winner_submission_id = ?, status = 'completed', updated_at = datetime('now')
      WHERE id = ?
    `);
    stmt.run(submissionId, bountyId);
    return this.findById(bountyId);
  }
}
