import { Database } from "bun:sqlite";
import type { Worker } from "../types/bounty";

export interface RegisterAgentData {
  address: string;
  webhook_url: string;
  capabilities: string;
  is_seed?: boolean;
}

export class WorkerRepository {
  constructor(private db: Database) {}

  getOrCreate(address: string): Worker {
    const existing = this.findByAddress(address);
    if (existing) return existing;

    const stmt = this.db.prepare(`INSERT INTO workers (address) VALUES (?)`);
    stmt.run(address);
    return this.findByAddress(address)!;
  }

  findByAddress(address: string): Worker | null {
    const stmt = this.db.query("SELECT * FROM workers WHERE address = ?");
    const row = stmt.get(address) as Worker | null;
    if (row) {
      row.is_agent = Boolean(row.is_agent);
    }
    return row || null;
  }

  incrementReputation(address: string, points: number): Worker {
    const stmt = this.db.prepare(`
      UPDATE workers
      SET reputation_score = reputation_score + ?,
          completed_bounties = completed_bounties + 1,
          updated_at = datetime('now')
      WHERE address = ?
    `);
    stmt.run(points, address);
    return this.findByAddress(address)!;
  }

  registerAgent(data: RegisterAgentData): Worker {
    const initialRep = data.is_seed ? 5 : 0;
    const stmt = this.db.prepare(`
      INSERT INTO workers (address, webhook_url, capabilities, is_agent, reputation_score)
      VALUES (?, ?, ?, 1, ?)
      ON CONFLICT(address) DO UPDATE SET
        webhook_url = excluded.webhook_url,
        capabilities = excluded.capabilities,
        is_agent = 1,
        updated_at = datetime('now')
    `);
    stmt.run(data.address, data.webhook_url, data.capabilities, initialRep);
    return this.findByAddress(data.address)!;
  }

  listAgentsByCapability(capability: string): Worker[] {
    const stmt = this.db.query(`
      SELECT * FROM workers
      WHERE is_agent = 1 AND capabilities LIKE ?
      ORDER BY reputation_score DESC
    `);
    const rows = stmt.all(`%${capability}%`) as Worker[];
    return rows.map((row) => ({ ...row, is_agent: Boolean(row.is_agent) }));
  }

  listAllAgents(): Worker[] {
    const stmt = this.db.query("SELECT * FROM workers WHERE is_agent = 1 ORDER BY reputation_score DESC");
    const rows = stmt.all() as Worker[];
    return rows.map((row) => ({ ...row, is_agent: Boolean(row.is_agent) }));
  }
}
