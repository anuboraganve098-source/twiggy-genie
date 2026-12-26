import Cart from "../models/Cart.js";
import Dish from "../models/Dish.js";
import Restaurant from "../models/Restaurant.js";
import { checkDish, cartNeedsReconfirm, ORDER_CAP } from "./guardrailService.js";

export async function addToCart(user, { dishId, quantity = 1 }) {
  const dish = await Dish.findById(dishId).lean();
  if (!dish) throw Object.assign(new Error("Dish not found"), { status: 404 });

  const restaurant = await Restaurant.findById(dish.restaurant).lean();
  const violations = checkDish(user, dish, restaurant);
  if (violations.length) {
    throw Object.assign(new Error("Dish not allowed"), { status: 400, violations });
  }

  let cart = await Cart.findOne({ user: user._id });
  if (!cart) cart = new Cart({ user: user._id, items: [] });

  if (cart.items.length && String(cart.restaurant) !== String(dish.restaurant)) {
    throw Object.assign(
      new Error("Your cart has items from another restaurant. Clear it first."),
      { status: 409, code: "MIXED_RESTAURANT" }
    );
  }

  cart.restaurant = dish.restaurant;
  const existing = cart.items.find((i) => String(i.dish) === String(dish._id));
  if (existing) existing.quantity += quantity;
  else cart.items.push({ dish: dish._id, name: dish.name, price: dish.price, quantity });

  await cart.save();
  return viewCart(user);
}

export async function viewCart(user) {
  const cart = await Cart.findOne({ user: user._id }).lean();
  if (!cart || !cart.items.length) {
    return { items: [], total: 0, needsReconfirm: false, cap: ORDER_CAP };
  }
  const total = cart.items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  return {
    restaurant: cart.restaurant,
    items: cart.items,
    total,
    cap: ORDER_CAP,
    needsReconfirm: cartNeedsReconfirm(total),
  };
}

export async function removeItem(user, dishId) {
  await Cart.updateOne({ user: user._id }, { $pull: { items: { dish: dishId } } });
  return viewCart(user);
}

export async function clearCart(user) {
  await Cart.deleteOne({ user: user._id });
  return viewCart(user);
}

// "Make it two": sets the exact quantity of a dish that is already in the cart.
export async function setQuantity(user, dishId, quantity) {
  const q = Number(quantity);
  if (!Number.isInteger(q) || q < 1 || q > 20) {
    throw Object.assign(new Error("Quantity must be from 1 to 20"), { status: 400 });
  }
  const r = await Cart.updateOne({ user: user._id, "items.dish": dishId }, { $set: { "items.$.quantity": q } });
  if (!r.matchedCount) throw Object.assign(new Error("That dish is not in the cart"), { status: 404 });
  return viewCart(user);
}
