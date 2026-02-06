import { Database } from "bun:sqlite";
import { nanoid } from "nanoid";
import type { Submission, SubmissionStatus } from "../types/bounty";

export interface CreateSubmissionData {
  bounty_id: string;
  worker_address: string;
  deliverable_url: string;
  message?: string;
}

export class SubmissionRepository {
  constructor(private db: Database) {}

  create(data: CreateSubmissionData): Submission {
    const id = `sub_${nanoid()}`;
    const stmt = this.db.prepare(`
      INSERT INTO submissions (id, bounty_id, worker_address, deliverable_url, message)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(id, data.bounty_id, data.worker_address, data.deliverable_url, data.message || null);
    return this.findById(id)!;
  }

  findById(id: string): Submission | null {
    const stmt = this.db.query("SELECT * FROM submissions WHERE id = ?");
    const row = stmt.get(id) as Submission | null;
    return row || null;
  }

  listByBounty(bountyId: string): Submission[] {
    const stmt = this.db.query("SELECT * FROM submissions WHERE bounty_id = ? ORDER BY created_at DESC");
    return stmt.all(bountyId) as Submission[];
  }

  listByWorker(workerAddress: string): Submission[] {
    const stmt = this.db.query("SELECT * FROM submissions WHERE worker_address = ? ORDER BY created_at DESC");
    return stmt.all(workerAddress) as Submission[];
  }

  countByBounty(bountyId: string): number {
    const stmt = this.db.query("SELECT COUNT(*) as count FROM submissions WHERE bounty_id = ?");
    const result = stmt.get(bountyId) as { count: number };
    return result.count;
  }

  updateStatus(id: string, status: SubmissionStatus): Submission | null {
    const stmt = this.db.prepare("UPDATE submissions SET status = ? WHERE id = ?");
    stmt.run(status, id);
    return this.findById(id);
  }
}
