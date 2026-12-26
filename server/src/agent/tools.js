import * as restaurants from "../services/restaurantService.js";
import * as cart from "../services/cartService.js";
import * as orders from "../services/orderService.js";

import { addRestrictions, effectiveRules } from "../services/guardrailService.js";

export const toolDefs = [
  {
    name: "set_quantity",
    description: "Change how many of a dish already in the cart, e.g. 'make it two'. Call view_cart first to get the dishId.",
    input_schema: { type: "object", properties: { dishId: { type: "string" }, quantity: { type: "number" } }, required: ["dishId", "quantity"] },
  },
  {
    name: "add_restrictions",
    description: "Call first whenever the user mentions an allergy, an ingredient to avoid, or a stricter diet.",
    input_schema: {
      type: "object",
      properties: {
        allergens: { type: "array", items: { type: "string" } },
        diet: { type: "string", description: "veg, eggetarian or jain" },
      },
    },
  },
  {
    name: "search_restaurants",
    description: "Search open restaurants and dishes that match the user's diet and allergies. Use this before recommending anything.",
    input_schema: {
      type: "object",
      properties: {
       query: { type: "string", description: "Dish name such as dosa, or sweet / dessert to list sweets" },
       cuisine: { type: "string", description: "Restaurant cuisine name only, such as North Indian. Never use it for diet." },
        minSpice: { type: "number", description: "Minimum spice level from 1 (mild) to 5 (very hot). Use this for spicy or hot requests." },
        city: { type: "string" },
        minRating: { type: "number", description: "Minimum restaurant rating, 0 to 5" },
        veg: { type: "boolean", description: "Only vegetarian dishes" },
        maxPrice: { type: "number", description: "Max price per dish in rupees" },
        maxEta: { type: "number", description: "Max minutes until delivery" },
        limit: { type: "number" },
      },
    },
  },
  {
    name: "get_menu",
    description: "Get the safe dishes at one restaurant.",
    input_schema: {
      type: "object",
      properties: {
        restaurantId: { type: "string" },
       query: { type: "string", description: "Dish name such as dosa, or sweet / dessert to list sweets" },
        maxPrice: { type: "number" },
        maxEta: { type: "number" },
      },
      required: ["restaurantId"],
    },
  },
  {
    name: "add_to_cart",
    description: "Add a dish to the user's cart. A cart can only hold dishes from one restaurant.",
    input_schema: {
      type: "object",
      properties: {
        dishId: { type: "string" },
        quantity: { type: "number" },
      },
      required: ["dishId"],
    },
  },
  {
    name: "view_cart",
    description: "Show the cart, its total, and whether the total is over the ₹2,000 cap.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "remove_from_cart",
    description: "Remove one dish from the cart, only when the user asks.",
    input_schema: { type: "object", properties: { dishId: { type: "string" } }, required: ["dishId"] },
  },
  {
    name: "clear_cart",
    description: "Empty the cart. Only call this after the user asks or agrees.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "list_orders",
    description: "List the user's recent orders with their ids and status.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "track_order",
    description: "Get the status and minutes left for an order. Leave orderId empty for the latest order.",
    input_schema: { type: "object", properties: { orderId: { type: "string" } } },
  },
  {
    name: "cancel_order",
    description: "Cancel one order. Call list_orders first to get the id, and only cancel after the user confirms.",
    input_schema: { type: "object", properties: { orderId: { type: "string" } }, required: ["orderId"] },
  },
  {
    name: "preview_order",
    description: "Show the order summary for the user to confirm. This does not place the order.",
    input_schema: { type: "object", properties: {} },
  },
];

export const placeOrderDef = {
  name: "place_order",
  description: "Place the order. Only call this after the user has explicitly confirmed the summary from preview_order.",
  input_schema: {
    type: "object",
    properties: { confirmationId: { type: "string", description: "Id returned by preview_order" }, reconfirmOverCap: { type: "boolean" } },
    required: ["confirmationId"],
  },
};

export async function runTool(user, name, input = {}) {
  switch (name) {
    case "add_restrictions":
      return addRestrictions(user, input);
       case "search_restaurants": {
      const result = await restaurants.searchRestaurants(user, { limit: 10, ...input });
      const query = String(input.query ?? "").toLowerCase();
      const clash = effectiveRules(user).allergies.find((a) => query.includes(a.replace("_", " ")));
      return clash
        ? { ...result, note: `The user is allergic to ${clash}. Say you can't offer this because of that allergy, and suggest a safe alternative.` }
        : result;
    }   
     case "get_menu":
      return restaurants.getMenu(user, input.restaurantId, {
        query: input.query,
        maxPrice: input.maxPrice,
        maxEta: input.maxEta,
      });
    case "add_to_cart":
      return cart.addToCart(user, { dishId: input.dishId, quantity: input.quantity ?? 1 });
    case "set_quantity":
      return cart.setQuantity(user, input.dishId, input.quantity);
    case "view_cart":
      return cart.viewCart(user);
    case "remove_from_cart":
      return cart.removeItem(user, input.dishId);
    case "clear_cart":
      return cart.clearCart(user);
    case "list_orders":
      return orders.listMine(user);
    case "track_order":
      return orders.trackOrder(user, input.orderId);
    case "cancel_order":
      return orders.cancelOrder(user, input.orderId);
    case "preview_order":
      return orders.preview(user);
    case "place_order":
      return orders.confirm(user, { confirmationId: input.confirmationId, reconfirmOverCap: input.reconfirmOverCap });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}