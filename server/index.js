/**
 * City Pulse backend server entrypoint.
 *
 * This Express app:
 * - loads environment variables
 * - enables CORS for frontend access
 * - parses incoming JSON bodies
 * - mounts backend route modules for notifications and clients
 * - provides a health check endpoint
 * - handles errors in a unified json response format
 */
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import clientsRouter from "./routes/clients.js";
import notificationsRouter from "./routes/notifications.js";
import sendRouter from "./routes/send.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get("/health", (_req, res) => {
  res.json({ ok: true, service: "city-pulse-server" });
});

app.use("/notifications", notificationsRouter);
app.use("/clients", clientsRouter);
app.use("/send", sendRouter);

app.use((error, _req, res, _next) => {
  const status = error.status || 500;
  res.status(status).json({
    message: error.message || "Unexpected server error",
    details: error.payload || null
  });
});

app.listen(PORT, () => {
  console.log(`City Pulse server running on port ${PORT}`);
});

export default app;