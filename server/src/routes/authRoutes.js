import { Router } from "express";
import * as c from "../controllers/authController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const r = Router();
r.post("/signup", c.signup);
r.post("/login", c.login);
r.get("/profile", requireAuth, c.getProfile);
r.put("/profile", requireAuth, c.updateProfile);

r.post("/restrictions", requireAuth, c.restrict);
r.delete("/restrictions", requireAuth, c.clearRestrictions);

export default r;