import Cart from "../models/Cart.js";
import Dish from "../models/Dish.js";
import Order from "../models/Order.js";
import Restaurant from "../models/Restaurant.js";
import { checkDish, cartNeedsReconfirm, ORDER_CAP } from "./guardrailService.js";
import { travelMinutes, userLocation } from "./restaurantService.js";

const bad = (message, extra = {}) => Object.assign(new Error(message), { status: 400, ...extra });

const PREVIEW_MINUTES = 10;
// Changes whenever the items, quantities, prices or address change.
const previewKey = (user, cart) =>
  JSON.stringify([user.address, cart.items.map((i) => [i.dish, i.quantity, i.price])]);

// Rebuilds the order from the live cart and re-runs every safety check.
async function buildSummary(user) {
  if (!user.address) throw bad("Add a delivery address to your profile before ordering");

  const cart = await Cart.findOne({ user: user._id }).lean();
  if (!cart || !cart.items.length) throw bad("Your cart is empty");

  const restaurant = await Restaurant.findById(cart.restaurant).lean();
  if (!restaurant) throw bad("Restaurant not found");

  const dishes = await Dish.find({ _id: { $in: cart.items.map((i) => i.dish) } }).lean();
  const byId = new Map(dishes.map((d) => [String(d._id), d]));

  const problems = [];
  let maxPrep = 0;
  for (const item of cart.items) {
    const dish = byId.get(String(item.dish));
    if (!dish) {
      problems.push({ code: "DISH_UNAVAILABLE", message: `${item.name} is no longer available` });
      continue;
    }
    problems.push(...checkDish(user, dish, restaurant));
    maxPrep = Math.max(maxPrep, dish.prepMinutes);
  }

  const total = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return {
    cart,
    restaurant,
    total,
    etaMinutes: maxPrep + travelMinutes(user, restaurant),
    problems,
    needsReconfirm: cartNeedsReconfirm(total),
  };
}

export async function preview(user) {
  const s = await buildSummary(user);
  user.lastPreview = { key: previewKey(user, s.cart), at: new Date() };
  await user.save();
  return {
    restaurant: s.restaurant.name,
    items: s.cart.items,
    total: s.total,
    etaMinutes: s.etaMinutes,
    deliveryAddress: user.address,
    cap: ORDER_CAP,
    needsReconfirm: s.needsReconfirm,
    problems: s.problems,
    canPlace: s.problems.length === 0,
  };
}

export async function confirm(user, { confirmed, reconfirmOverCap }) {
  if (confirmed !== true) throw bad("Set confirmed to true to place the order");

  const s = await buildSummary(user);
  if (s.problems.length) throw bad("Order blocked by safety checks", { problems: s.problems });
  if (s.needsReconfirm && reconfirmOverCap !== true) {
    throw Object.assign(
      new Error(`Order is over ₹${ORDER_CAP}. Set reconfirmOverCap to true to place it.`),
      { status: 409, code: "OVER_CAP" }
    );
  }

  const seen = user.lastPreview;
  const fresh = seen?.at && Date.now() - seen.at.getTime() < PREVIEW_MINUTES * 60000;
  if (!fresh || seen.key !== previewKey(user, s.cart)) {
    throw bad("Preview the order first, then confirm it");
  }

  const order = await Order.create({
    user: user._id,
    restaurant: s.cart.restaurant,
    deliveryAddress: user.address,
    items: s.cart.items.map((i) => ({ dish: i.dish, name: i.name, price: i.price, quantity: i.quantity })),
    total: s.total,
    etaMinutes: s.etaMinutes,
    status: "placed",
  });
  await Cart.deleteOne({ user: user._id });
  return order;
}

export async function listMine(user) {
  const orders = await Order.find({ user: user._id }).sort({ createdAt: -1 }).limit(50).lean();
  const restaurants = await Restaurant.find({ _id: { $in: orders.map((o) => o.restaurant) } }, { name: 1, lat: 1, lng: 1 }).lean();
  const spots = new Map(restaurants.map((r) => [String(r._id), [r.lat, r.lng]]));
  const names = new Map(restaurants.map((r) => [String(r._id), r.name]));
  return orders.map((o) => ({
    id: String(o._id),
    from: spots.get(o.restaurant) ?? null,
    to: userLocation(user),
    restaurantName: names.get(o.restaurant) ?? o.restaurant,
    items: o.items,
    total: o.total,
    etaMinutes: o.etaMinutes,
    status: liveStatus(o),
    createdAt: o.createdAt,
  }));
}

export async function cancelOrder(user, orderId) {
  const order = await Order.findOne({ _id: orderId, user: user._id });
  if (!order) throw Object.assign(new Error("Order not found"), { status: 404 });
  if (order.status === "cancelled") throw bad("This order is already cancelled");

  // Same window as the "Placed" step in the app: the first quarter of the ETA.
  const minutes = (Date.now() - order.createdAt.getTime()) / 60000;
  if (order.status !== "placed" || minutes >= order.etaMinutes * 0.25) {
    throw bad("It is too late to cancel this order");
  }

  order.status = "cancelled";
  await order.save();
  return { id: String(order._id), status: order.status, total: order.total };
}

// No restaurant system updates orders, so progress is estimated from elapsed time.
function liveStatus(o) {
  if (o.status !== "placed") return o.status;
  const ratio = (Date.now() - new Date(o.createdAt).getTime()) / 60000 / Math.max(o.etaMinutes, 1);
  if (ratio >= 1) return "delivered";
  if (ratio >= 0.6) return "out_for_delivery";
  if (ratio >= 0.25) return "preparing";
  return "placed";
}

export async function trackOrder(user, orderId) {
  const filter = orderId ? { _id: orderId, user: user._id } : { user: user._id };
  const order = await Order.findOne(filter).sort({ createdAt: -1 }).lean();
  if (!order) throw Object.assign(new Error("Order not found"), { status: 404 });
  const status = liveStatus(order);
  const elapsed = (Date.now() - order.createdAt.getTime()) / 60000;
  const minutesLeft = ["delivered", "cancelled"].includes(status)
    ? 0
    : Math.max(0, Math.round(order.etaMinutes - elapsed));
  return { id: String(order._id), status, minutesLeft, total: order.total, items: order.items, estimated: true };
}
