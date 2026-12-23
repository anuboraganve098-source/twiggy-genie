import { Router } from "express";
import { preview, confirm } from "../controllers/orderController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const r = Router();
r.post("/preview", requireAuth, preview);
r.post("/confirm", requireAuth, confirm);

export default r;