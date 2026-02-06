import { Hono } from "hono";
import { logger } from "hono/logger";
import { cors } from "hono/cors";
import bounties from "./routes/bounties-supabase";
import submissions from "./routes/submissions-supabase";
import workers from "./routes/workers-supabase";

const app = new Hono();

app.use("*", logger());
app.use("*", cors());

app.get("/health", (c) => c.json({ status: "ok", service: "bountyswarm", database: "supabase" }));

app.route("/bounties", bounties);
app.route("/bounties", submissions);
app.route("/", workers);

const port = Number(process.env.PORT) || 3000;

console.log(`BountySwarm (Supabase) running on port ${port}`);

export default {
  port,
  fetch: app.fetch,
};

export { app };
