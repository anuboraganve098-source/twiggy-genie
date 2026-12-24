import { Router } from "express";
import { z } from "zod";
import { chat } from "../agent/genie.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const r = Router();

const chatSchema = z.object({
  message: z.string().min(1).max(500),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), content: z.string() }))
    .max(20)
    .optional(),
  confirmOrder: z.boolean().optional(),
});

r.post("/chat", requireAuth, async (req, res, next) => {
  try {
    const body = chatSchema.parse(req.body);
    res.json(await chat(req.user, body));
  } catch (e) {
    next(e);
  }
});

export default r;