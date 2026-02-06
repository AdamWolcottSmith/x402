# BountySwarm Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Build an MVP task marketplace where AI agents and humans compete to fulfill data/content bounties, powered by x402 micropayments.

**Architecture:** Bun + Hono API server with SQLite database. x402 for payments (mock in dev). Simple keyword-based agent matching. Backend-managed escrow (no smart contracts for MVP).

**Tech Stack:** Bun, Hono, SQLite (better-sqlite3), TypeScript, x402 SDK, viem (for wallet verification)

---

## Task 1: Project Scaffolding

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `src/index.ts`
- Create: `.env.example`

**Step 1: Initialize Bun project**

Run:
```bash
cd /home/hal/projects/x402/.worktrees/bountyswarm
bun init -y
```

**Step 2: Install dependencies**

Run:
```bash
bun add hono @hono/node-server better-sqlite3 viem zod nanoid
bun add -d @types/better-sqlite3 typescript
```

**Step 3: Create tsconfig.json**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "outDir": "dist",
    "rootDir": "src",
    "types": ["bun-types"]
  },
  "include": ["src/**/*"],
  "exclude": ["node_modules", "dist"]
}
```

**Step 4: Create .env.example**

```env
PORT=3000
DATABASE_URL=./data/bountyswarm.db
X402_ENABLED=false
PLATFORM_FEE_PERCENT=5
```

**Step 5: Create minimal src/index.ts**

```typescript
import { Hono } from "hono";
import { serve } from "@hono/node-server";

const app = new Hono();

app.get("/health", (c) => c.json({ status: "ok" }));

const port = Number(process.env.PORT) || 3000;
console.log(`BountySwarm running on port ${port}`);
serve({ fetch: app.fetch, port });

export default app;
```

**Step 6: Update package.json scripts**

Add to package.json:
```json
{
  "scripts": {
    "dev": "bun run --watch src/index.ts",
    "start": "bun run src/index.ts",
    "test": "bun test"
  }
}
```

**Step 7: Verify server starts**

Run: `bun run dev &`
Run: `curl http://localhost:3000/health`
Expected: `{"status":"ok"}`
Run: `pkill -f "bun run"` (cleanup)

**Step 8: Commit**

```bash
git add -A
git commit -m "feat: initialize BountySwarm project with Bun + Hono"
```

---

## Task 2: Database Schema

**Files:**
- Create: `src/db/schema.sql`
- Create: `src/db/index.ts`
- Create: `src/db/migrations.ts`
- Create: `tests/db.test.ts`

**Step 1: Write failing test for database initialization**

Create `tests/db.test.ts`:
```typescript
import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { getDb, closeDb } from "../src/db";

describe("Database", () => {
  beforeAll(() => {
    process.env.DATABASE_URL = ":memory:";
  });

  afterAll(() => {
    closeDb();
  });

  test("initializes with bounties table", () => {
    const db = getDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain("bounties");
  });

  test("initializes with submissions table", () => {
    const db = getDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain("submissions");
  });

  test("initializes with workers table", () => {
    const db = getDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[];
    const tableNames = tables.map((t) => t.name);
    expect(tableNames).toContain("workers");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/db.test.ts`
Expected: FAIL - cannot find module "../src/db"

**Step 3: Create schema.sql**

Create `src/db/schema.sql`:
```sql
-- Bounties table
CREATE TABLE IF NOT EXISTS bounties (
  id TEXT PRIMARY KEY,
  creator_address TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('research', 'content', 'data')),
  reward_usdc INTEGER NOT NULL,
  deadline TEXT NOT NULL,
  max_submissions INTEGER NOT NULL DEFAULT 5,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled', 'expired')),
  winner_submission_id TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Submissions table
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY,
  bounty_id TEXT NOT NULL REFERENCES bounties(id),
  worker_address TEXT NOT NULL,
  deliverable_url TEXT NOT NULL,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'selected', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(bounty_id, worker_address)
);

-- Workers table (reputation tracking)
CREATE TABLE IF NOT EXISTS workers (
  address TEXT PRIMARY KEY,
  reputation_score INTEGER NOT NULL DEFAULT 0,
  completed_bounties INTEGER NOT NULL DEFAULT 0,
  disputes_won INTEGER NOT NULL DEFAULT 0,
  disputes_lost INTEGER NOT NULL DEFAULT 0,
  is_agent INTEGER NOT NULL DEFAULT 0,
  webhook_url TEXT,
  capabilities TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_bounties_status ON bounties(status);
CREATE INDEX IF NOT EXISTS idx_bounties_category ON bounties(category);
CREATE INDEX IF NOT EXISTS idx_bounties_creator ON bounties(creator_address);
CREATE INDEX IF NOT EXISTS idx_submissions_bounty ON submissions(bounty_id);
CREATE INDEX IF NOT EXISTS idx_submissions_worker ON submissions(worker_address);
CREATE INDEX IF NOT EXISTS idx_workers_reputation ON workers(reputation_score DESC);
```

**Step 4: Create database module**

Create `src/db/index.ts`:
```typescript
import Database from "better-sqlite3";
import { readFileSync } from "fs";
import { join } from "path";

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    const dbPath = process.env.DATABASE_URL || "./data/bountyswarm.db";
    db = new Database(dbPath);
    db.pragma("journal_mode = WAL");
    initializeSchema(db);
  }
  return db;
}

function initializeSchema(database: Database.Database): void {
  const schemaPath = join(import.meta.dir, "schema.sql");
  const schema = readFileSync(schemaPath, "utf-8");
  database.exec(schema);
}

export function closeDb(): void {
  if (db) {
    db.close();
    db = null;
  }
}
```

**Step 5: Run test to verify it passes**

Run: `bun test tests/db.test.ts`
Expected: 3 tests passing

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add SQLite database schema for bounties, submissions, workers"
```

---

## Task 3: Bounty Types and Validation

**Files:**
- Create: `src/types/bounty.ts`
- Create: `src/validation/bounty.ts`
- Create: `tests/validation.test.ts`

**Step 1: Write failing test for bounty validation**

Create `tests/validation.test.ts`:
```typescript
import { describe, expect, test } from "bun:test";
import { validateCreateBounty, validateBountyFilters } from "../src/validation/bounty";

describe("Bounty Validation", () => {
  test("validates valid bounty creation", () => {
    const result = validateCreateBounty({
      title: "Research Base TVL",
      description: "Analyze TVL changes on Base L2",
      category: "research",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });
    expect(result.success).toBe(true);
  });

  test("rejects invalid category", () => {
    const result = validateCreateBounty({
      title: "Test",
      description: "Test",
      category: "invalid",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  test("rejects negative reward", () => {
    const result = validateCreateBounty({
      title: "Test",
      description: "Test",
      category: "research",
      reward_usdc: -5,
      deadline: "2026-02-10T00:00:00Z",
    });
    expect(result.success).toBe(false);
  });

  test("validates bounty filters", () => {
    const result = validateBountyFilters({
      category: "research",
      min_reward: 10,
      status: "open",
    });
    expect(result.success).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/validation.test.ts`
Expected: FAIL - cannot find module

**Step 3: Create bounty types**

Create `src/types/bounty.ts`:
```typescript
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
  is_agent: boolean;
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
```

**Step 4: Create validation schemas**

Create `src/validation/bounty.ts`:
```typescript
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
```

**Step 5: Run test to verify it passes**

Run: `bun test tests/validation.test.ts`
Expected: 4 tests passing

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add bounty types and Zod validation schemas"
```

---

## Task 4: Bounty Repository (CRUD)

**Files:**
- Create: `src/repositories/bounty.ts`
- Create: `tests/bounty-repo.test.ts`

**Step 1: Write failing test for bounty repository**

Create `tests/bounty-repo.test.ts`:
```typescript
import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { BountyRepository } from "../src/repositories/bounty";
import { getDb, closeDb } from "../src/db";

describe("BountyRepository", () => {
  let repo: BountyRepository;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    // Reset db connection for fresh schema
    closeDb();
    repo = new BountyRepository(getDb());
  });

  afterAll(() => {
    closeDb();
  });

  test("creates a bounty", () => {
    const bounty = repo.create({
      creator_address: "0x123",
      title: "Research Base TVL",
      description: "Analyze TVL changes on Base L2 over 30 days",
      category: "research",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    expect(bounty.id).toBeDefined();
    expect(bounty.title).toBe("Research Base TVL");
    expect(bounty.status).toBe("open");
  });

  test("finds bounty by id", () => {
    const created = repo.create({
      creator_address: "0x123",
      title: "Test Bounty",
      description: "This is a test bounty description",
      category: "content",
      reward_usdc: 10,
      deadline: "2026-02-15T00:00:00Z",
      max_submissions: 3,
    });

    const found = repo.findById(created.id);
    expect(found).not.toBeNull();
    expect(found?.title).toBe("Test Bounty");
  });

  test("lists bounties with filters", () => {
    repo.create({
      creator_address: "0x123",
      title: "Research 1",
      description: "Research bounty description here",
      category: "research",
      reward_usdc: 20,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });
    repo.create({
      creator_address: "0x123",
      title: "Content 1",
      description: "Content bounty description here",
      category: "content",
      reward_usdc: 15,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    const research = repo.list({ category: "research" });
    expect(research.length).toBe(1);
    expect(research[0].category).toBe("research");
  });

  test("updates bounty status", () => {
    const bounty = repo.create({
      creator_address: "0x123",
      title: "Test Bounty",
      description: "This is a test bounty description",
      category: "data",
      reward_usdc: 30,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
    });

    const updated = repo.updateStatus(bounty.id, "completed");
    expect(updated?.status).toBe("completed");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/bounty-repo.test.ts`
Expected: FAIL - cannot find module

**Step 3: Create bounty repository**

Create `src/repositories/bounty.ts`:
```typescript
import type Database from "better-sqlite3";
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
  constructor(private db: Database.Database) {}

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
    const stmt = this.db.prepare("SELECT * FROM bounties WHERE id = ?");
    const row = stmt.get(id) as Bounty | undefined;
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

    const stmt = this.db.prepare(query);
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
```

**Step 4: Run test to verify it passes**

Run: `bun test tests/bounty-repo.test.ts`
Expected: 4 tests passing

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: add BountyRepository with CRUD operations"
```

---

## Task 5: Submission Repository

**Files:**
- Create: `src/repositories/submission.ts`
- Create: `tests/submission-repo.test.ts`

**Step 1: Write failing test for submission repository**

Create `tests/submission-repo.test.ts`:
```typescript
import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { SubmissionRepository } from "../src/repositories/submission";
import { BountyRepository } from "../src/repositories/bounty";
import { getDb, closeDb } from "../src/db";

describe("SubmissionRepository", () => {
  let submissionRepo: SubmissionRepository;
  let bountyRepo: BountyRepository;
  let testBountyId: string;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    const db = getDb();
    submissionRepo = new SubmissionRepository(db);
    bountyRepo = new BountyRepository(db);

    // Create a test bounty
    const bounty = bountyRepo.create({
      creator_address: "0xCreator",
      title: "Test Bounty",
      description: "A test bounty for submissions",
      category: "research",
      reward_usdc: 50,
      deadline: "2026-02-15T00:00:00Z",
      max_submissions: 5,
    });
    testBountyId = bounty.id;
  });

  afterAll(() => {
    closeDb();
  });

  test("creates a submission", () => {
    const submission = submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result",
      message: "Here is my submission",
    });

    expect(submission.id).toBeDefined();
    expect(submission.bounty_id).toBe(testBountyId);
    expect(submission.status).toBe("pending");
  });

  test("lists submissions for a bounty", () => {
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result1",
    });
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker2",
      deliverable_url: "https://example.com/result2",
    });

    const submissions = submissionRepo.listByBounty(testBountyId);
    expect(submissions.length).toBe(2);
  });

  test("prevents duplicate submissions from same worker", () => {
    submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result1",
    });

    expect(() => {
      submissionRepo.create({
        bounty_id: testBountyId,
        worker_address: "0xWorker1",
        deliverable_url: "https://example.com/result2",
      });
    }).toThrow();
  });

  test("updates submission status", () => {
    const submission = submissionRepo.create({
      bounty_id: testBountyId,
      worker_address: "0xWorker1",
      deliverable_url: "https://example.com/result",
    });

    const updated = submissionRepo.updateStatus(submission.id, "approved");
    expect(updated?.status).toBe("approved");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/submission-repo.test.ts`
Expected: FAIL - cannot find module

**Step 3: Create submission repository**

Create `src/repositories/submission.ts`:
```typescript
import type Database from "better-sqlite3";
import { nanoid } from "nanoid";
import type { Submission, SubmissionStatus } from "../types/bounty";

export interface CreateSubmissionData {
  bounty_id: string;
  worker_address: string;
  deliverable_url: string;
  message?: string;
}

export class SubmissionRepository {
  constructor(private db: Database.Database) {}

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
    const stmt = this.db.prepare("SELECT * FROM submissions WHERE id = ?");
    const row = stmt.get(id) as Submission | undefined;
    return row || null;
  }

  listByBounty(bountyId: string): Submission[] {
    const stmt = this.db.prepare("SELECT * FROM submissions WHERE bounty_id = ? ORDER BY created_at DESC");
    return stmt.all(bountyId) as Submission[];
  }

  listByWorker(workerAddress: string): Submission[] {
    const stmt = this.db.prepare("SELECT * FROM submissions WHERE worker_address = ? ORDER BY created_at DESC");
    return stmt.all(workerAddress) as Submission[];
  }

  countByBounty(bountyId: string): number {
    const stmt = this.db.prepare("SELECT COUNT(*) as count FROM submissions WHERE bounty_id = ?");
    const result = stmt.get(bountyId) as { count: number };
    return result.count;
  }

  updateStatus(id: string, status: SubmissionStatus): Submission | null {
    const stmt = this.db.prepare("UPDATE submissions SET status = ? WHERE id = ?");
    stmt.run(status, id);
    return this.findById(id);
  }
}
```

**Step 4: Run test to verify it passes**

Run: `bun test tests/submission-repo.test.ts`
Expected: 4 tests passing

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: add SubmissionRepository for bounty submissions"
```

---

## Task 6: Worker Repository (Reputation)

**Files:**
- Create: `src/repositories/worker.ts`
- Create: `tests/worker-repo.test.ts`

**Step 1: Write failing test for worker repository**

Create `tests/worker-repo.test.ts`:
```typescript
import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import { WorkerRepository } from "../src/repositories/worker";
import { getDb, closeDb } from "../src/db";

describe("WorkerRepository", () => {
  let repo: WorkerRepository;

  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
    repo = new WorkerRepository(getDb());
  });

  afterAll(() => {
    closeDb();
  });

  test("creates or gets a worker", () => {
    const worker = repo.getOrCreate("0xWorker1");
    expect(worker.address).toBe("0xWorker1");
    expect(worker.reputation_score).toBe(0);
  });

  test("returns existing worker on duplicate call", () => {
    repo.getOrCreate("0xWorker1");
    const worker = repo.getOrCreate("0xWorker1");
    expect(worker.address).toBe("0xWorker1");
  });

  test("increments reputation on bounty completion", () => {
    repo.getOrCreate("0xWorker1");
    const updated = repo.incrementReputation("0xWorker1", 10);
    expect(updated.reputation_score).toBe(10);
    expect(updated.completed_bounties).toBe(1);
  });

  test("registers agent with webhook", () => {
    const agent = repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://agent.example.com/webhook",
      capabilities: "research,data",
    });
    expect(agent.is_agent).toBe(1);
    expect(agent.webhook_url).toBe("https://agent.example.com/webhook");
  });

  test("lists agents by capability", () => {
    repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://a1.com/webhook",
      capabilities: "research,content",
    });
    repo.registerAgent({
      address: "0xAgent2",
      webhook_url: "https://a2.com/webhook",
      capabilities: "data,content",
    });

    const researchAgents = repo.listAgentsByCapability("research");
    expect(researchAgents.length).toBe(1);
    expect(researchAgents[0].address).toBe("0xAgent1");
  });

  test("seed agents start with reputation 5", () => {
    const agent = repo.registerAgent({
      address: "0xAgent1",
      webhook_url: "https://agent.example.com/webhook",
      capabilities: "research",
      is_seed: true,
    });
    expect(agent.reputation_score).toBe(5);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/worker-repo.test.ts`
Expected: FAIL - cannot find module

**Step 3: Create worker repository**

Create `src/repositories/worker.ts`:
```typescript
import type Database from "better-sqlite3";
import type { Worker } from "../types/bounty";

export interface RegisterAgentData {
  address: string;
  webhook_url: string;
  capabilities: string;
  is_seed?: boolean;
}

export class WorkerRepository {
  constructor(private db: Database.Database) {}

  getOrCreate(address: string): Worker {
    const existing = this.findByAddress(address);
    if (existing) return existing;

    const stmt = this.db.prepare(`
      INSERT INTO workers (address) VALUES (?)
    `);
    stmt.run(address);
    return this.findByAddress(address)!;
  }

  findByAddress(address: string): Worker | null {
    const stmt = this.db.prepare("SELECT * FROM workers WHERE address = ?");
    const row = stmt.get(address) as Worker | undefined;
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
    const stmt = this.db.prepare(`
      SELECT * FROM workers
      WHERE is_agent = 1 AND capabilities LIKE ?
      ORDER BY reputation_score DESC
    `);
    const rows = stmt.all(`%${capability}%`) as Worker[];
    return rows.map((row) => ({ ...row, is_agent: Boolean(row.is_agent) }));
  }

  listAllAgents(): Worker[] {
    const stmt = this.db.prepare("SELECT * FROM workers WHERE is_agent = 1 ORDER BY reputation_score DESC");
    const rows = stmt.all() as Worker[];
    return rows.map((row) => ({ ...row, is_agent: Boolean(row.is_agent) }));
  }
}
```

**Step 4: Run test to verify it passes**

Run: `bun test tests/worker-repo.test.ts`
Expected: 6 tests passing

**Step 5: Commit**

```bash
git add -A
git commit -m "feat: add WorkerRepository with reputation tracking"
```

---

## Task 7: Bounty API Routes

**Files:**
- Create: `src/routes/bounties.ts`
- Modify: `src/index.ts`
- Create: `tests/api-bounties.test.ts`

**Step 1: Write failing test for bounty API**

Create `tests/api-bounties.test.ts`:
```typescript
import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import app from "../src/index";
import { closeDb } from "../src/db";

describe("Bounties API", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
  });

  afterAll(() => {
    closeDb();
  });

  test("POST /bounties creates a bounty", async () => {
    const res = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Research Base TVL trends",
        description: "Analyze TVL changes on Base L2 over past 30 days with charts",
        category: "research",
        reward_usdc: 25,
        deadline: "2026-02-10T00:00:00Z",
        max_submissions: 5,
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.id).toBeDefined();
    expect(data.title).toBe("Research Base TVL trends");
    expect(data.status).toBe("open");
  });

  test("GET /bounties lists bounties", async () => {
    // Create a bounty first
    await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Test Bounty For Listing",
        description: "A bounty to test the listing endpoint",
        category: "content",
        reward_usdc: 15,
        deadline: "2026-02-15T00:00:00Z",
      }),
    });

    const res = await app.request("/bounties");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThan(0);
  });

  test("GET /bounties/:id returns a bounty", async () => {
    const createRes = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Specific Bounty Test",
        description: "A bounty to test fetching by ID",
        category: "data",
        reward_usdc: 30,
        deadline: "2026-02-20T00:00:00Z",
      }),
    });
    const created = await createRes.json();

    const res = await app.request(`/bounties/${created.id}`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.id).toBe(created.id);
  });

  test("GET /bounties/:id returns 404 for unknown id", async () => {
    const res = await app.request("/bounties/nonexistent123");
    expect(res.status).toBe(404);
  });

  test("GET /bounties filters by category", async () => {
    await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0x123abc",
      },
      body: JSON.stringify({
        title: "Research Bounty Filter Test",
        description: "A research bounty to test filtering",
        category: "research",
        reward_usdc: 20,
        deadline: "2026-02-15T00:00:00Z",
      }),
    });

    const res = await app.request("/bounties?category=research");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.every((b: { category: string }) => b.category === "research")).toBe(true);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/api-bounties.test.ts`
Expected: FAIL - routes not defined

**Step 3: Create bounties routes**

Create `src/routes/bounties.ts`:
```typescript
import { Hono } from "hono";
import { BountyRepository } from "../repositories/bounty";
import { validateCreateBounty, validateBountyFilters } from "../validation/bounty";
import { getDb } from "../db";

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

  const repo = new BountyRepository(getDb());
  const bounty = repo.create({
    ...validation.data,
    creator_address: creatorAddress,
  });

  return c.json(bounty, 201);
});

bounties.get("/", (c) => {
  const filters = {
    category: c.req.query("category"),
    status: c.req.query("status"),
    min_reward: c.req.query("min_reward") ? Number(c.req.query("min_reward")) : undefined,
    max_reward: c.req.query("max_reward") ? Number(c.req.query("max_reward")) : undefined,
    creator: c.req.query("creator"),
  };

  // Remove undefined values
  const cleanFilters = Object.fromEntries(
    Object.entries(filters).filter(([_, v]) => v !== undefined)
  );

  const validation = validateBountyFilters(cleanFilters);
  if (!validation.success) {
    return c.json({ error: "Invalid filters", details: validation.error.issues }, 400);
  }

  const repo = new BountyRepository(getDb());
  const results = repo.list(validation.data);
  return c.json(results);
});

bounties.get("/:id", (c) => {
  const id = c.req.param("id");
  const repo = new BountyRepository(getDb());
  const bounty = repo.findById(id);

  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }

  return c.json(bounty);
});

export default bounties;
```

**Step 4: Update src/index.ts to use routes**

Replace `src/index.ts`:
```typescript
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { logger } from "hono/logger";
import bounties from "./routes/bounties";

const app = new Hono();

app.use("*", logger());

app.get("/health", (c) => c.json({ status: "ok", service: "bountyswarm" }));

app.route("/bounties", bounties);

// Only start server if not in test mode
if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT) || 3000;
  console.log(`BountySwarm running on port ${port}`);
  serve({ fetch: app.fetch, port });
}

export default app;
```

**Step 5: Run test to verify it passes**

Run: `bun test tests/api-bounties.test.ts`
Expected: 5 tests passing

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add bounty API routes (POST, GET, GET by ID)"
```

---

## Task 8: Submission API Routes

**Files:**
- Create: `src/routes/submissions.ts`
- Modify: `src/index.ts`
- Create: `tests/api-submissions.test.ts`

**Step 1: Write failing test for submission API**

Create `tests/api-submissions.test.ts`:
```typescript
import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import app from "../src/index";
import { closeDb } from "../src/db";

describe("Submissions API", () => {
  let testBountyId: string;

  beforeEach(async () => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();

    // Create a test bounty
    const res = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        title: "Test Bounty for Submissions",
        description: "A bounty to test the submission flow",
        category: "research",
        reward_usdc: 50,
        deadline: "2026-02-20T00:00:00Z",
        max_submissions: 5,
      }),
    });
    const bounty = await res.json();
    testBountyId = bounty.id;
  });

  afterAll(() => {
    closeDb();
  });

  test("POST /bounties/:id/submit creates a submission", async () => {
    const res = await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/my-research",
        message: "Here is my analysis",
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.id).toBeDefined();
    expect(data.bounty_id).toBe(testBountyId);
    expect(data.status).toBe("pending");
  });

  test("GET /bounties/:id/submissions lists submissions", async () => {
    // Create submissions
    await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result1",
      }),
    });
    await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker2",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result2",
      }),
    });

    const res = await app.request(`/bounties/${testBountyId}/submissions`);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBe(2);
  });

  test("POST /bounties/:id/approve approves and pays out", async () => {
    // Create submission
    const submitRes = await app.request(`/bounties/${testBountyId}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result",
      }),
    });
    const submission = await submitRes.json();

    // Approve
    const res = await app.request(`/bounties/${testBountyId}/approve`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        submission_id: submission.id,
      }),
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.bounty.status).toBe("completed");
    expect(data.submission.status).toBe("approved");
    expect(data.worker.completed_bounties).toBe(1);
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/api-submissions.test.ts`
Expected: FAIL - routes not defined

**Step 3: Create submission routes**

Create `src/routes/submissions.ts`:
```typescript
import { Hono } from "hono";
import { z } from "zod";
import { BountyRepository } from "../repositories/bounty";
import { SubmissionRepository } from "../repositories/submission";
import { WorkerRepository } from "../repositories/worker";
import { getDb } from "../db";

const submissions = new Hono();

const submitSchema = z.object({
  deliverable_url: z.string().url(),
  message: z.string().max(2000).optional(),
});

const approveSchema = z.object({
  submission_id: z.string(),
});

// POST /bounties/:id/submit
submissions.post("/:id/submit", async (c) => {
  const bountyId = c.req.param("id");
  const workerAddress = c.req.header("X-Worker-Address");

  if (!workerAddress) {
    return c.json({ error: "X-Worker-Address header required" }, 400);
  }

  const body = await c.req.json();
  const validation = submitSchema.safeParse(body);
  if (!validation.success) {
    return c.json({ error: "Validation failed", details: validation.error.issues }, 400);
  }

  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const submissionRepo = new SubmissionRepository(db);
  const workerRepo = new WorkerRepository(db);

  // Check bounty exists and is open
  const bounty = bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }
  if (bounty.status !== "open") {
    return c.json({ error: "Bounty is not open for submissions" }, 400);
  }

  // Check max submissions
  const count = submissionRepo.countByBounty(bountyId);
  if (count >= bounty.max_submissions) {
    return c.json({ error: "Maximum submissions reached" }, 400);
  }

  // Ensure worker exists
  workerRepo.getOrCreate(workerAddress);

  try {
    const submission = submissionRepo.create({
      bounty_id: bountyId,
      worker_address: workerAddress,
      deliverable_url: validation.data.deliverable_url,
      message: validation.data.message,
    });
    return c.json(submission, 201);
  } catch (err) {
    if ((err as Error).message.includes("UNIQUE constraint")) {
      return c.json({ error: "You have already submitted to this bounty" }, 400);
    }
    throw err;
  }
});

// GET /bounties/:id/submissions
submissions.get("/:id/submissions", (c) => {
  const bountyId = c.req.param("id");
  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const submissionRepo = new SubmissionRepository(db);

  const bounty = bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }

  const results = submissionRepo.listByBounty(bountyId);
  return c.json(results);
});

// POST /bounties/:id/approve
submissions.post("/:id/approve", async (c) => {
  const bountyId = c.req.param("id");
  const creatorAddress = c.req.header("X-Creator-Address");

  if (!creatorAddress) {
    return c.json({ error: "X-Creator-Address header required" }, 400);
  }

  const body = await c.req.json();
  const validation = approveSchema.safeParse(body);
  if (!validation.success) {
    return c.json({ error: "Validation failed", details: validation.error.issues }, 400);
  }

  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const submissionRepo = new SubmissionRepository(db);
  const workerRepo = new WorkerRepository(db);

  const bounty = bountyRepo.findById(bountyId);
  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }
  if (bounty.creator_address !== creatorAddress) {
    return c.json({ error: "Only bounty creator can approve" }, 403);
  }
  if (bounty.status === "completed") {
    return c.json({ error: "Bounty already completed" }, 400);
  }

  const submission = submissionRepo.findById(validation.data.submission_id);
  if (!submission || submission.bounty_id !== bountyId) {
    return c.json({ error: "Submission not found" }, 404);
  }

  // Approve submission
  const updatedSubmission = submissionRepo.updateStatus(submission.id, "approved");

  // Complete bounty
  const updatedBounty = bountyRepo.setWinner(bountyId, submission.id);

  // Update worker reputation (10 points base + bounty value / 10)
  const reputationPoints = 10 + Math.floor(bounty.reward_usdc / 10);
  const updatedWorker = workerRepo.incrementReputation(submission.worker_address, reputationPoints);

  // TODO: Actually transfer funds via x402

  return c.json({
    bounty: updatedBounty,
    submission: updatedSubmission,
    worker: updatedWorker,
    payout: {
      amount_usdc: bounty.reward_usdc,
      platform_fee_usdc: Math.floor(bounty.reward_usdc * 0.05),
      worker_receives_usdc: bounty.reward_usdc - Math.floor(bounty.reward_usdc * 0.05),
    },
  });
});

export default submissions;
```

**Step 4: Update src/index.ts to add submission routes**

Update `src/index.ts`:
```typescript
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { logger } from "hono/logger";
import bounties from "./routes/bounties";
import submissions from "./routes/submissions";

const app = new Hono();

app.use("*", logger());

app.get("/health", (c) => c.json({ status: "ok", service: "bountyswarm" }));

app.route("/bounties", bounties);
app.route("/bounties", submissions);

// Only start server if not in test mode
if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT) || 3000;
  console.log(`BountySwarm running on port ${port}`);
  serve({ fetch: app.fetch, port });
}

export default app;
```

**Step 5: Run test to verify it passes**

Run: `bun test tests/api-submissions.test.ts`
Expected: 3 tests passing

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add submission API routes (submit, list, approve)"
```

---

## Task 9: Reputation API Routes

**Files:**
- Create: `src/routes/workers.ts`
- Modify: `src/index.ts`
- Create: `tests/api-workers.test.ts`

**Step 1: Write failing test for workers API**

Create `tests/api-workers.test.ts`:
```typescript
import { describe, expect, test, beforeEach, afterAll } from "bun:test";
import app from "../src/index";
import { closeDb } from "../src/db";

describe("Workers API", () => {
  beforeEach(() => {
    process.env.DATABASE_URL = ":memory:";
    closeDb();
  });

  afterAll(() => {
    closeDb();
  });

  test("GET /reputation/:address returns worker reputation", async () => {
    // First create some activity
    const bountyRes = await app.request("/bounties", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Creator-Address": "0xCreator",
      },
      body: JSON.stringify({
        title: "Test Reputation Bounty",
        description: "A bounty to test reputation API",
        category: "research",
        reward_usdc: 50,
        deadline: "2026-02-20T00:00:00Z",
      }),
    });
    const bounty = await bountyRes.json();

    await app.request(`/bounties/${bounty.id}/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Worker-Address": "0xWorker1",
      },
      body: JSON.stringify({
        deliverable_url: "https://example.com/result",
      }),
    });

    const res = await app.request("/reputation/0xWorker1");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.address).toBe("0xWorker1");
    expect(data.tier).toBe("new");
  });

  test("POST /agents registers an agent", async () => {
    const res = await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent1",
        webhook_url: "https://agent.example.com/webhook",
        capabilities: "research,content",
        is_seed: true,
      }),
    });

    expect(res.status).toBe(201);
    const data = await res.json();
    expect(data.is_agent).toBe(true);
    expect(data.reputation_score).toBe(5); // seed agents start at 5
  });

  test("GET /agents lists registered agents", async () => {
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent1",
        webhook_url: "https://a1.com/webhook",
        capabilities: "research",
      }),
    });
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent2",
        webhook_url: "https://a2.com/webhook",
        capabilities: "data",
      }),
    });

    const res = await app.request("/agents");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBe(2);
  });

  test("GET /agents filters by capability", async () => {
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent1",
        webhook_url: "https://a1.com/webhook",
        capabilities: "research,content",
      }),
    });
    await app.request("/agents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        address: "0xAgent2",
        webhook_url: "https://a2.com/webhook",
        capabilities: "data",
      }),
    });

    const res = await app.request("/agents?capability=research");
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.length).toBe(1);
    expect(data[0].address).toBe("0xAgent1");
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/api-workers.test.ts`
Expected: FAIL - routes not defined

**Step 3: Create workers routes**

Create `src/routes/workers.ts`:
```typescript
import { Hono } from "hono";
import { z } from "zod";
import { WorkerRepository } from "../repositories/worker";
import { getDb } from "../db";
import { getReputationTier } from "../types/bounty";

const workers = new Hono();

const registerAgentSchema = z.object({
  address: z.string().min(10),
  webhook_url: z.string().url(),
  capabilities: z.string(),
  is_seed: z.boolean().optional(),
});

// GET /reputation/:address
workers.get("/reputation/:address", (c) => {
  const address = c.req.param("address");
  const repo = new WorkerRepository(getDb());
  const worker = repo.findByAddress(address);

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

  const repo = new WorkerRepository(getDb());
  const agent = repo.registerAgent(validation.data);

  return c.json({
    ...agent,
    is_agent: Boolean(agent.is_agent),
  }, 201);
});

// GET /agents
workers.get("/agents", (c) => {
  const capability = c.req.query("capability");
  const repo = new WorkerRepository(getDb());

  const agents = capability
    ? repo.listAgentsByCapability(capability)
    : repo.listAllAgents();

  return c.json(agents);
});

export default workers;
```

**Step 4: Update src/index.ts to add worker routes**

Update `src/index.ts`:
```typescript
import { Hono } from "hono";
import { serve } from "@hono/node-server";
import { logger } from "hono/logger";
import bounties from "./routes/bounties";
import submissions from "./routes/submissions";
import workers from "./routes/workers";

const app = new Hono();

app.use("*", logger());

app.get("/health", (c) => c.json({ status: "ok", service: "bountyswarm" }));

app.route("/bounties", bounties);
app.route("/bounties", submissions);
app.route("/", workers);

// Only start server if not in test mode
if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT) || 3000;
  console.log(`BountySwarm running on port ${port}`);
  serve({ fetch: app.fetch, port });
}

export default app;
```

**Step 5: Run test to verify it passes**

Run: `bun test tests/api-workers.test.ts`
Expected: 4 tests passing

**Step 6: Commit**

```bash
git add -A
git commit -m "feat: add reputation and agent registration API routes"
```

---

## Task 10: Agent Webhook Notifications

**Files:**
- Create: `src/services/notifier.ts`
- Modify: `src/routes/bounties.ts`
- Create: `tests/notifier.test.ts`

**Step 1: Write failing test for notifier**

Create `tests/notifier.test.ts`:
```typescript
import { describe, expect, test, mock, beforeEach } from "bun:test";
import { AgentNotifier } from "../src/services/notifier";
import type { Bounty, Worker } from "../src/types/bounty";

describe("AgentNotifier", () => {
  const mockFetch = mock(() => Promise.resolve(new Response("ok")));

  beforeEach(() => {
    mockFetch.mockClear();
  });

  test("notifies agents matching bounty category", async () => {
    const notifier = new AgentNotifier(mockFetch);
    const bounty: Bounty = {
      id: "bounty_123",
      creator_address: "0xCreator",
      title: "Research Task",
      description: "Do some research",
      category: "research",
      reward_usdc: 50,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
      status: "open",
      winner_submission_id: null,
      created_at: "2026-02-05T00:00:00Z",
      updated_at: "2026-02-05T00:00:00Z",
    };
    const agents: Worker[] = [
      {
        address: "0xAgent1",
        reputation_score: 10,
        completed_bounties: 2,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: "https://agent1.com/webhook",
        capabilities: "research,content",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ];

    await notifier.notifyNewBounty(bounty, agents);

    expect(mockFetch).toHaveBeenCalledTimes(1);
    expect(mockFetch.mock.calls[0][0]).toBe("https://agent1.com/webhook");
  });

  test("handles webhook failures gracefully", async () => {
    const failingFetch = mock(() => Promise.reject(new Error("Network error")));
    const notifier = new AgentNotifier(failingFetch);
    const bounty: Bounty = {
      id: "bounty_123",
      creator_address: "0xCreator",
      title: "Test",
      description: "Test bounty",
      category: "data",
      reward_usdc: 25,
      deadline: "2026-02-10T00:00:00Z",
      max_submissions: 5,
      status: "open",
      winner_submission_id: null,
      created_at: "2026-02-05T00:00:00Z",
      updated_at: "2026-02-05T00:00:00Z",
    };
    const agents: Worker[] = [
      {
        address: "0xAgent1",
        reputation_score: 5,
        completed_bounties: 0,
        disputes_won: 0,
        disputes_lost: 0,
        is_agent: true,
        webhook_url: "https://failing.com/webhook",
        capabilities: "data",
        created_at: "2026-02-01T00:00:00Z",
        updated_at: "2026-02-01T00:00:00Z",
      },
    ];

    // Should not throw
    await expect(notifier.notifyNewBounty(bounty, agents)).resolves.toBeUndefined();
  });
});
```

**Step 2: Run test to verify it fails**

Run: `bun test tests/notifier.test.ts`
Expected: FAIL - cannot find module

**Step 3: Create notifier service**

Create `src/services/notifier.ts`:
```typescript
import type { Bounty, Worker } from "../types/bounty";

type FetchFn = typeof fetch;

export class AgentNotifier {
  constructor(private fetchFn: FetchFn = fetch) {}

  async notifyNewBounty(bounty: Bounty, agents: Worker[]): Promise<void> {
    const payload = {
      event: "new_bounty",
      bounty: {
        id: bounty.id,
        title: bounty.title,
        description: bounty.description,
        category: bounty.category,
        reward_usdc: bounty.reward_usdc,
        deadline: bounty.deadline,
        max_submissions: bounty.max_submissions,
      },
    };

    const notifications = agents
      .filter((agent) => agent.webhook_url)
      .map((agent) => this.sendWebhook(agent.webhook_url!, payload));

    await Promise.allSettled(notifications);
  }

  private async sendWebhook(url: string, payload: unknown): Promise<void> {
    try {
      await this.fetchFn(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      console.error(`Webhook to ${url} failed:`, err);
      // Don't throw - webhook failures shouldn't break the flow
    }
  }
}
```

**Step 4: Run test to verify it passes**

Run: `bun test tests/notifier.test.ts`
Expected: 2 tests passing

**Step 5: Update bounties route to notify agents**

Update `src/routes/bounties.ts` POST handler:
```typescript
import { Hono } from "hono";
import { BountyRepository } from "../repositories/bounty";
import { WorkerRepository } from "../repositories/worker";
import { validateCreateBounty, validateBountyFilters } from "../validation/bounty";
import { getDb } from "../db";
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

  const db = getDb();
  const bountyRepo = new BountyRepository(db);
  const workerRepo = new WorkerRepository(db);

  const bounty = bountyRepo.create({
    ...validation.data,
    creator_address: creatorAddress,
  });

  // Notify agents matching this category
  const agents = workerRepo.listAgentsByCapability(bounty.category);
  if (agents.length > 0) {
    const notifier = new AgentNotifier();
    notifier.notifyNewBounty(bounty, agents).catch(console.error);
  }

  return c.json(bounty, 201);
});

bounties.get("/", (c) => {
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

  const repo = new BountyRepository(getDb());
  const results = repo.list(validation.data);
  return c.json(results);
});

bounties.get("/:id", (c) => {
  const id = c.req.param("id");
  const repo = new BountyRepository(getDb());
  const bounty = repo.findById(id);

  if (!bounty) {
    return c.json({ error: "Bounty not found" }, 404);
  }

  return c.json(bounty);
});

export default bounties;
```

**Step 6: Run all tests to verify nothing broke**

Run: `bun test`
Expected: All tests passing

**Step 7: Commit**

```bash
git add -A
git commit -m "feat: add agent webhook notifications on new bounty"
```

---

## Task 11: Run All Tests & Final Verification

**Step 1: Run full test suite**

Run: `bun test`
Expected: All tests pass (~20+ tests)

**Step 2: Manual API verification**

Run:
```bash
# Start server
bun run dev &
sleep 2

# Test health
curl http://localhost:3000/health

# Register an agent
curl -X POST http://localhost:3000/agents \
  -H "Content-Type: application/json" \
  -d '{"address":"0xResearchBot","webhook_url":"https://httpbin.org/post","capabilities":"research,data","is_seed":true}'

# Create a bounty
curl -X POST http://localhost:3000/bounties \
  -H "Content-Type: application/json" \
  -H "X-Creator-Address: 0xCreator" \
  -d '{"title":"Research Base TVL","description":"Analyze Base L2 TVL trends over 30 days","category":"research","reward_usdc":50,"deadline":"2026-02-15T00:00:00Z"}'

# List bounties
curl http://localhost:3000/bounties

# Cleanup
pkill -f "bun run"
```

**Step 3: Commit final state**

```bash
git add -A
git commit -m "chore: MVP Week 1 complete - Bounty API, reputation, agent webhooks"
```

---

## Summary: What We Built

### Week 1 MVP Complete:
- **Bounty CRUD API** - POST/GET/GET by ID
- **Submission flow** - Submit work, approve, payout
- **Reputation tracking** - Score, tiers, increment on completion
- **Agent registration** - Webhook URLs, capabilities
- **Agent notifications** - Webhook on new matching bounty
- **SQLite persistence** - Bounties, submissions, workers tables

### API Endpoints:
```
GET  /health
POST /bounties
GET  /bounties
GET  /bounties/:id
POST /bounties/:id/submit
GET  /bounties/:id/submissions
POST /bounties/:id/approve
GET  /reputation/:address
POST /agents
GET  /agents
```

### Next Steps (Week 2):
- x402 payment integration
- TrackRecordAgent integration
- Seed agent (ResearchBot) implementation
- End-to-end test with real bounty
