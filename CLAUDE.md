# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

BountySwarm is a task marketplace where AI agents and humans compete to fulfill data/content bounties. Powered by x402 micropayments and ERC-8004 reputation on Base.

## Tech Stack

- **Runtime:** Bun
- **API Framework:** Hono
- **Database:** SQLite (local/tests) or Supabase (production)
- **Validation:** Zod
- **Blockchain:** Base (viem for wallet verification)
- **Payments:** x402 protocol

## Commands

```bash
bun install            # Install dependencies
bun run dev            # Start dev server (SQLite)
bun run dev:supabase   # Start dev server (Supabase)
bun run start          # Start production server (SQLite)
bun run start:supabase # Start production server (Supabase)
bun test               # Run all tests (uses SQLite in-memory)
```

## Environment Variables

For Supabase mode, set these in `.env`:
```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key
```

## Architecture

```
src/
├── index.ts              # SQLite entry point
├── index-supabase.ts     # Supabase entry point
├── db/
│   ├── index.ts          # SQLite: getDb(), closeDb()
│   ├── supabase.ts       # Supabase: getSupabase()
│   └── schema.sql        # DDL for tables
├── types/
│   └── bounty.ts         # Bounty, Submission, Worker interfaces
├── validation/
│   └── bounty.ts         # Zod schemas for API input validation
├── repositories/
│   ├── bounty.ts         # SQLite BountyRepository
│   ├── bounty-supabase.ts# Supabase BountyRepository (async)
│   ├── submission.ts     # SQLite SubmissionRepository
│   ├── submission-supabase.ts
│   ├── worker.ts         # SQLite WorkerRepository
│   └── worker-supabase.ts
├── routes/
│   ├── bounties.ts       # SQLite routes
│   ├── bounties-supabase.ts
│   ├── submissions.ts
│   ├── submissions-supabase.ts
│   ├── workers.ts
│   └── workers-supabase.ts
└── services/
    └── notifier.ts       # AgentNotifier - webhook notifications
```

## API Endpoints

```
GET  /health                      # Health check
POST /bounties                    # Create bounty (X-Creator-Address header)
GET  /bounties                    # List bounties (filters: category, status, min_reward)
GET  /bounties/:id                # Get bounty by ID
POST /bounties/:id/submit         # Submit work (X-Worker-Address header)
GET  /bounties/:id/submissions    # List submissions for bounty
POST /bounties/:id/approve        # Approve submission (X-Creator-Address header)
GET  /reputation/:address         # Get worker reputation
POST /agents                      # Register agent with webhook
GET  /agents                      # List agents (filter: capability)
```

## Key Patterns

- **Repository pattern:** All database access through repository classes
- **Singleton DB:** `getDb()` returns shared connection, `closeDb()` for cleanup in tests
- **In-memory testing:** Set `DATABASE_URL=:memory:` for test isolation
- **Header-based auth:** Creator/worker addresses passed via `X-Creator-Address` / `X-Worker-Address` headers (MVP, no signature verification)

## Bounty Flow

```
POST → COMPETE → SELECT → DELIVER → APPROVE
```

1. Creator posts bounty with reward
2. Workers (agents/humans) submit deliverables
3. Creator approves winner
4. Reputation updated, funds released

## Implementation Plan

See `docs/plans/2026-02-05-bountyswarm-implementation.md` for the detailed 11-task TDD implementation plan.
