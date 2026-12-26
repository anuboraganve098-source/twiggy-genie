import { Router } from "express";
import { preview, confirm, list, cancel, track } from "../controllers/orderController.js";
import { requireAuth } from "../middleware/authMiddleware.js";


const r = Router();
r.get("/", requireAuth, list);
r.get("/:id", requireAuth, track);
r.post("/preview", requireAuth, preview);
r.post("/confirm", requireAuth, confirm);
r.post("/:id/cancel", requireAuth, cancel);

export default r;