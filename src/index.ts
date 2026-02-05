import { Hono } from "hono";

const app = new Hono();

app.get("/health", (c) => c.json({ status: "ok" }));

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
