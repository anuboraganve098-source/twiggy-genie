import { Router } from "express";
import { search, menu } from "../controllers/restaurantController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const r = Router();
r.get("/", requireAuth, search);
r.get("/:id/menu", requireAuth, menu);
export default r;