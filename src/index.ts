import { Hono } from "hono";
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

const port = Number(process.env.PORT) || 3000;

// Only start server if not in test mode
if (process.env.NODE_ENV !== "test") {
  console.log(`BountySwarm running on port ${port}`);
}

export default {
  port,
  fetch: app.fetch,
};

// Also export app for testing
export { app };
