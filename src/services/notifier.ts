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
