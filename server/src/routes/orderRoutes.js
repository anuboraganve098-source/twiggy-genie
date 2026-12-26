import { Router } from "express";
import { preview, confirm, list, cancel } from "../controllers/orderController.js";
import { requireAuth } from "../middleware/authMiddleware.js";


const r = Router();
r.get("/", requireAuth, list);
r.post("/preview", requireAuth, preview);
r.post("/confirm", requireAuth, confirm);
r.post("/:id/cancel", requireAuth, cancel);

export default r;