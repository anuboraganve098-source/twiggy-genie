import "dotenv/config";
import express from "express";
import cors from "cors";
import { connectDB } from "./config/database.js";
import authRoutes from "./routes/authRoutes.js";
import restaurantRoutes from "./routes/restaurantRoutes.js";
import cartRoutes from "./routes/cartRoutes.js";
import { notFound, errorHandler } from "./middleware/errorMiddleware.js";
import orderRoutes from "./routes/orderRoutes.js";
import genieRoutes from "./routes/genieRoutes.js";
import { requireAuth } from "./middleware/authMiddleware.js";
import { evalToken } from "./controllers/authController.js";
import { handleMcp } from "./mcpHttp.js";
import { startSimulator } from "./services/orderService.js";

export const app = express();
app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => res.json({ ok: true }));
app.post("/api/eval/token", evalToken);
app.post("/mcp", requireAuth, handleMcp);
app.all("/mcp", (req, res) => res.status(405).json({ error: "Use POST" }));
app.use("/api/auth", authRoutes);
app.use("/api/restaurants", restaurantRoutes);
app.use("/api/cart", cartRoutes);

app.use("/api/orders", orderRoutes);
app.use("/api/genie", genieRoutes);
app.use(notFound);
app.use(errorHandler);

if (process.env.NODE_ENV !== "test") {
  await connectDB();
  startSimulator();
  const port = process.env.PORT || 5000;
  app.listen(port, () => console.log("API on", port));
}