# TrackRecordAgent (LP Ranger v1) - PRD

> Generated: 2026-02-05
> Status: Draft
> Stack: TypeScript, Base, Aerodrome, ERC-8004, x402

---

## 1. Executive Summary

TrackRecordAgent is an autonomous liquidity management bot on Base that manages ETH/USDC concentrated liquidity positions on Aerodrome with full on-chain transparency. Unlike black-box trading bots, every action is logged and verifiable through an ERC-8004 identity, building a public track record over time. The agent trades only the creator's capital (no user funds), proving competence before potentially scaling. Revenue comes from x402 micropayments for premium alerts and analytics. This is "glass box" DeFi automation.

---

## 2. Problem Statement

### Pain Points
- **LP management is tedious**: Concentrated liquidity requires constant monitoring and rebalancing. Most users set-and-forget, leaving money on the table.
- **Bots are black boxes**: Existing trading bots don't show their logic or track record. Users trust blindly.
- **No verifiable performance**: Anyone can claim "100% returns" - there's no on-chain proof standard.
- **Copy-trading is trust-based**: Following influencer trades requires trusting screenshots, not verified data.

### Current Solutions & Gaps

| Solution | Gap |
|----------|-----|
| Manual LP management | Time-consuming, emotional decisions |
| Existing LP bots (Arrakis, Gamma) | Opaque strategies, no individual track record |
| Copy-trading platforms | Off-chain data, easily faked |

### Why Now?
- **ERC-8004** just launched (Jan 2026) - first standard for agent identity/reputation
- **x402** live on Base - native micropayment infrastructure
- **Aerodrome** dominates Base DEX volume - deep liquidity to manage
- **AI agent narrative** is mainstream - market ready for autonomous finance

---

## 3. Target Users

### Primary Persona: "DeFi Derek"
- **Demographics**: 25-40, crypto-native, $5k-$100k portfolio
- **Behaviors**: Active on CT/Farcaster, tried LP'ing but got rekt by IL, follows alpha callers
- **Needs**: Passive yield without babysitting, proof before trust, something to talk about
- **Quote**: "I want to LP but I don't have time to manage it. Show me it works first."

### User Journey
```
1. DISCOVER → Sees agent's public track record on dashboard/Twitter
2. VERIFY   → Checks on-chain history, sees real P&L
3. FOLLOW   → Subscribes to alerts via x402 ($0.05/alert)
4. MIRROR   → Copies positions manually based on agent's moves
5. ADVOCATE → Shares agent's performance with followers
```

---

## 4. Solution Overview

### Core Value Proposition
> "The first LP management agent with a verifiable on-chain track record. Watch it perform, then decide if you trust it."

### Key Differentiators
1. **ERC-8004 Identity**: Registered on-chain agent with reputation score
2. **Full Transparency**: Every position, rebalance, fee claim is public
3. **x402 Monetization**: Pay-per-alert, no subscriptions required
4. **Prove Then Scale**: Track record first, user funds later (maybe)

---

## 5. Feature Requirements

### P0 - MVP (Must Have)

| Feature | Description |
|---------|-------------|
| Agent Wallet | Dedicated wallet for LP operations |
| Aerodrome Integration | Deposit/withdraw/rebalance concentrated liquidity |
| LP Ranger Strategy | ±10% range, proactive rebalancing logic |
| ERC-8004 Registration | On-chain agent identity |
| Trade Logger | All actions recorded with timestamps |
| Public Dashboard | View current position, historical P&L |

### P1 - Core Experience

| Feature | Description |
|---------|-------------|
| x402 Alert API | Pay $0.05 for real-time rebalance notifications |
| Reputation Updates | Submit performance to ERC-8004 reputation registry |
| Analytics Dashboard | Fee APR, IL tracking, time-in-range metrics |
| Volatility Adjustment | Auto-widen range during high vol |

### P2 - Growth

| Feature | Description |
|---------|-------------|
| Portfolio Mirror API | x402 endpoint returning current position for copy-trading |
| Strategy Backtester | Show historical performance of parameters |
| Multi-pool Support | Expand to other Aerodrome pools |
| Telegram/Discord Bot | Alert delivery via chat |

### Nice-to-Have (Future)
- Vault upgrade (accept user deposits)
- Multiple strategy agents
- Agent-to-agent communication via x402

---

## 6. User Stories

| # | Story | Acceptance Criteria |
|---|-------|---------------------|
| 1 | As a visitor, I can view the agent's current LP position | Dashboard shows pool, range, TVL, unrealized fees |
| 2 | As a visitor, I can see historical performance | Chart of cumulative P&L, list of all rebalances |
| 3 | As a visitor, I can verify data on-chain | Links to Base explorer for each transaction |
| 4 | As a user, I can pay for rebalance alerts via x402 | POST to /alerts with x402 payment returns webhook URL |
| 5 | As a user, I receive alerts within 1 minute of rebalance | Webhook fires with position details |
| 6 | As the operator, I can fund the agent wallet | Transfer ETH/USDC to agent address |
| 7 | As the operator, I can adjust strategy parameters | Config file for range %, rebalance threshold, check interval |
| 8 | As the agent, I rebalance when price is within 2% of range edge | Automated check every 4 hours triggers reposition |
| 9 | As the agent, I widen range during high volatility | If 24h vol > 5%, range expands to ±15% |
| 10 | As the agent, I log all actions to ERC-8004 reputation | Each rebalance submits performance data |

---

## 7. Technical Considerations

### Recommended Stack

| Layer | Technology | Why |
|-------|------------|-----|
| **Runtime** | Node.js / Bun | Fast, good Web3 libs |
| **Language** | TypeScript | Type safety for financial logic |
| **Chain Interaction** | viem + wagmi | Modern, typed Ethereum libs |
| **Scheduler** | Node-cron or BullMQ | Reliable 4-hour checks |
| **Database** | SQLite or Postgres | Store trade history locally |
| **Dashboard** | Next.js or SvelteKit | Fast, good DX |
| **Hosting** | Railway / Fly.io | Always-on for agent |
| **x402** | x402 SDK | Native payment integration |

### Key Integrations
1. **Aerodrome SDK** - LP position management
2. **ERC-8004 Registry** - Agent identity & reputation
3. **x402 Protocol** - Payment endpoints
4. **Base RPC** - Chain interaction (Alchemy/Infura/public)
5. **Price Feed** - Chainlink or DEX TWAP for vol calculation

### Architecture

```
┌──────────────────────────────────────────────────────────────┐
│                      TRACK RECORD AGENT                      │
├──────────────────────────────────────────────────────────────┤
│                                                              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐      │
│  │   AGENT     │    │  STRATEGY   │    │   LOGGER    │      │
│  │   WALLET    │───▶│   ENGINE    │───▶│  (SQLite)   │      │
│  │  (Base)     │    │ (LP Ranger) │    │             │      │
│  └─────────────┘    └─────────────┘    └─────────────┘      │
│         │                  │                  │              │
│         ▼                  ▼                  ▼              │
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────┐      │
│  │  AERODROME  │    │  ERC-8004   │    │    x402     │      │
│  │    SDK      │    │  REGISTRY   │    │    API      │      │
│  └─────────────┘    └─────────────┘    └─────────────┘      │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│                       PUBLIC DASHBOARD                       │
│  ┌─────────────────────────────────────────────────────────┐ │
│  │  Current Position │ P&L Chart │ Rebalance History       │ │
│  └─────────────────────────────────────────────────────────┘ │
└──────────────────────────────────────────────────────────────┘
```

---

## 8. Success Metrics & KPIs

### North Star Metric
**Cumulative Net P&L** (Fees earned - IL - Gas costs)

### Leading Indicators

| Metric | Target (Month 1) |
|--------|------------------|
| Time in range | >90% |
| Rebalances executed | 4-8 |
| Dashboard visitors | 100+ |
| x402 alert subscribers | 10+ |
| Reputation score | Positive trend |

### Tracking
- On-chain: All positions/rebalances verifiable
- Off-chain: Dashboard analytics (Plausible/Umami)
- x402: Payment logs for revenue tracking

---

## 9. Go-to-Market Strategy

### Launch Approach
1. **Soft launch**: Deploy agent, fund with $1-2k, run quietly for 2 weeks
2. **Build track record**: Document performance, screenshot milestones
3. **Public launch**: Tweet thread showing verified returns + dashboard link
4. **Community**: Share on Farcaster, Base Discord, DeFi Twitter

### Initial Channels

| Channel | Approach |
|---------|----------|
| Twitter/X | Daily P&L updates, rebalance announcements |
| Farcaster | Technical deep dives, transparent building |
| Base Discord | Share in DeFi/builder channels |
| Mirror/Blog | Strategy explanation, monthly reports |

### Positioning
> "I built a robot that manages my LP positions. Here's its public track record."

---

## 10. Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Smart contract bug in Aerodrome | Low | High | Use audited contracts, limit capital |
| Strategy underperforms | Medium | Medium | Start small, adjust parameters, transparent about losses too |
| High gas during rebalance | Low | Low | Base is cheap, but set gas limits |
| ERC-8004 adoption stalls | Medium | Low | Track record still visible on-chain regardless |
| x402 has low adoption | Medium | Medium | Fallback to traditional payment if needed |
| Agent wallet compromised | Low | High | Hardware wallet, limited hot wallet balance |

---

## 11. Open Questions

1. **Starting capital**: How much to seed initially? ($1k? $5k? $10k?)
2. **Rebalance gas optimization**: Batch operations or single txs?
3. **Dashboard hosting**: Self-hosted or use existing platform?
4. **Alert delivery**: Webhooks only, or also Telegram/Discord?
5. **Multi-chain future**: Stick to Base or expand to other L2s?

---

## 12. LP Ranger v1 Strategy Specification

### Parameters

| Parameter | Value | Rationale |
|-----------|-------|-----------|
| Pool | ETH/USDC | Highest volume on Aerodrome |
| Base Range | ±10% | Balance of fee capture vs IL risk |
| Rebalance Trigger | Price within 2% of edge | Proactive repositioning |
| Vol Threshold | 24h swing > 5% | Triggers defensive widening |
| Defensive Range | ±15% | Wider range during volatility |
| Check Interval | 4 hours | Frequent enough without excessive gas |
| Reserve | 20% of capital | Gas + emergency buffer |

### Rebalancing Logic

```
EVERY 4 HOURS:
  1. Fetch current ETH price
  2. Fetch current position range [lower, upper]
  3. Calculate distance to edges

  IF price outside range:
    → Emergency rebalance: withdraw, recenter ±10%

  ELSE IF price within 2% of either edge:
    → Check 24h volatility
    → IF vol > 5%: recenter with ±15% range
    → ELSE: recenter with ±10% range

  ELSE:
    → No action, log health check

  4. Log action to database
  5. Submit to ERC-8004 if rebalance occurred
```

### Expected Performance

| Metric | Conservative Est | Optimistic Est |
|--------|------------------|----------------|
| Fee APR | 15-25% | 30-50% |
| Rebalances/month | 4-6 | 8-12 |
| Gas cost/month | $5-10 | $15-25 |
| IL drag | 2-5% | 5-10% |
| Net APR | 10-20% | 20-40% |

---

## 13. Implementation Phases

### Phase 1: Foundation (Core Agent)
- [ ] Agent wallet setup on Base
- [ ] Aerodrome SDK integration
- [ ] Basic LP deposit/withdraw functions
- [ ] SQLite trade logger
- [ ] Cron-based price checker

### Phase 2: Strategy + Identity
- [ ] LP Ranger strategy logic
- [ ] Proactive rebalancing
- [ ] Volatility adjustment
- [ ] ERC-8004 registration
- [ ] Reputation submission

### Phase 3: Monetization + Dashboard
- [ ] x402 alert endpoint
- [ ] Public dashboard (read-only)
- [ ] P&L charts
- [ ] Historical rebalance viewer

### Phase 4: Polish + Launch
- [ ] Monitoring/alerting for agent health
- [ ] Social sharing integration
- [ ] Documentation
- [ ] Public launch

---

## Appendix: Resources

- [ERC-8004 Specification](https://eips.ethereum.org/EIPS/eip-8004)
- [x402 Protocol](https://x402.org)
- [Aerodrome Finance](https://aerodrome.finance)
- [Base Network](https://base.org)
- [viem Documentation](https://viem.sh)
