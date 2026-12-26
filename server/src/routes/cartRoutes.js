import { Router } from "express";
import { addItem, getCart, removeItem, clearCart } from "../controllers/cartController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const r = Router();
r.get("/", requireAuth, getCart);
r.post("/items", requireAuth, addItem);
r.delete("/items/:dishId", requireAuth, removeItem);
r.delete("/", requireAuth, clearCart);

export default r;