import { Router } from "express";
import { addItem, getCart } from "../controllers/cartController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const r = Router();
r.get("/", requireAuth, getCart);
r.post("/items", requireAuth, addItem);

export default r;