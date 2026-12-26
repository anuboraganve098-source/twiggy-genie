import { z } from "zod";
import * as svc from "../services/restaurantService.js";

const num = z.coerce.number();
const searchSchema = z.object({
  city: z.string().optional(),
  cuisine: z.string().optional(),
  query: z.string().optional(),
  maxPrice: num.positive().optional(),
  maxEta: num.positive().optional(),
  minSpice: num.int().min(1).max(5).optional(),
  maxSpice: num.int().min(1).max(5).optional(),
  limit: num.int().min(1).max(25).default(10),
  minRating: num.min(0).max(5).optional(),
  veg: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
});
const menuSchema = searchSchema.pick({ query: true, maxPrice: true, maxEta: true });

export async function search(req, res) {
  res.json(await svc.searchRestaurants(req.user, searchSchema.parse(req.query)));
}

export async function menu(req, res) {
  res.json(await svc.getMenu(req.user, req.params.id, menuSchema.parse(req.query)));
}