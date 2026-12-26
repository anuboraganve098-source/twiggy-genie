import { z } from "zod";
import * as svc from "../services/cartService.js";

const addSchema = z.object({
  dishId: z.string(),
  quantity: z.coerce.number().int().min(1).max(20).default(1),
});

export async function addItem(req, res) {
  res.status(201).json(await svc.addToCart(req.user, addSchema.parse(req.body)));
}

export async function getCart(req, res) {
  res.json(await svc.viewCart(req.user));
}

export async function removeItem(req, res) {
  res.json(await svc.removeItem(req.user, req.params.dishId));
}

export async function clearCart(req, res) {
  res.json(await svc.clearCart(req.user));
}
