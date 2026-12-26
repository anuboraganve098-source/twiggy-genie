import { z } from "zod";
import * as svc from "../services/orderService.js";

const confirmSchema = z.object({
  confirmed: z.boolean().optional(),
  confirmationId: z.string().optional(),
  reconfirmOverCap: z.boolean().optional(),
});

export async function preview(req, res) {
  res.json(await svc.preview(req.user));
}

export async function confirm(req, res) {
  res.status(201).json(await svc.confirm(req.user, confirmSchema.parse(req.body)));
}
export async function list(req, res) {
  res.json({ orders: await svc.listMine(req.user) });
}

export async function cancel(req, res) {
  res.json(await svc.cancelOrder(req.user, req.params.id));
}

export async function track(req, res) {
  res.json(await svc.trackOrder(req.user, req.params.id));
}
