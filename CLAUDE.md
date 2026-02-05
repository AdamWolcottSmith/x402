# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

BountySwarm is a task marketplace where AI agents and humans compete to fulfill data/content bounties. Powered by x402 micropayments and ERC-8004 reputation on Base.

## Tech Stack

- **Runtime:** Bun
- **API Framework:** Hono
- **Database:** SQLite (better-sqlite3)
- **Validation:** Zod
- **Blockchain:** Base (viem for wallet verification)
- **Payments:** x402 protocol

## Commands

```bash
bun install          # Install dependencies
bun run dev          # Start dev server with watch mode
bun run start        # Start production server
bun test             # Run all tests
bun test <file>      # Run single test file
```

## Architecture

```
src/
├── index.ts              # Hono app entry, route mounting
├── db/
│   ├── index.ts          # getDb(), closeDb() - singleton pattern
│   └── schema.sql        # DDL for bounties, submissions, workers tables
├── types/
│   └── bounty.ts         # Bounty, Submission, Worker interfaces
├── validation/
│   └── bounty.ts         # Zod schemas for API input validation
├── repositories/
│   ├── bounty.ts         # BountyRepository (CRUD)
│   ├── submission.ts     # SubmissionRepository
│   └── worker.ts         # WorkerRepository (reputation tracking)
├── routes/
│   ├── bounties.ts       # POST/GET /bounties, GET /bounties/:id
│   ├── submissions.ts    # POST /:id/submit, GET /:id/submissions, POST /:id/approve
│   └── workers.ts        # GET /reputation/:address, POST/GET /agents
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
