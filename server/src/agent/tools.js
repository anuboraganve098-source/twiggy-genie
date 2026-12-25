import * as restaurants from "../services/restaurantService.js";
import * as cart from "../services/cartService.js";
import * as orders from "../services/orderService.js";

export const toolDefs = [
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
    properties: { reconfirmOverCap: { type: "boolean" } },
  },
};

export async function runTool(user, name, input = {}) {
  switch (name) {
    case "search_restaurants":
      return restaurants.searchRestaurants(user, { limit: 10, ...input });
    case "get_menu":
      return restaurants.getMenu(user, input.restaurantId, {
        query: input.query,
        maxPrice: input.maxPrice,
        maxEta: input.maxEta,
      });
    case "add_to_cart":
      return cart.addToCart(user, { dishId: input.dishId, quantity: input.quantity ?? 1 });
    case "view_cart":
      return cart.viewCart(user);
    case "preview_order":
      return orders.preview(user);
    case "place_order":
      return orders.confirm(user, { confirmed: true, reconfirmOverCap: input.reconfirmOverCap });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}