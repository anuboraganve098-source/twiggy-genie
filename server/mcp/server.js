import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const API = process.env.TWIGGY_API || "http://localhost:5000/api";
const TOKEN = process.env.TWIGGY_TOKEN;

async function api(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const ok = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj, null, 2) }] });
const fail = (e) => ({ isError: true, content: [{ type: "text", text: e.message }] });

const server = new McpServer({ name: "twiggy-genie", version: "1.0.0" });

server.tool(
  "search_restaurants",
  "Search open restaurants and dishes that match the user's diet and allergies.",
  {
    query: z.string().optional(),
    cuisine: z.string().optional(),
    city: z.string().optional(),
    maxPrice: z.number().optional(),
    maxEta: z.number().optional(),
    limit: z.number().int().min(1).max(25).optional(),
  },
  async (args) => {
    try {
      const params = new URLSearchParams(
        Object.entries(args)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v)])
      );
      return ok(await api("GET", `/restaurants?${params}`));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "get_menu",
  "Get the dishes at one restaurant that match the user's diet and allergies.",
  {
    restaurantId: z.string(),
    query: z.string().optional(),
    maxPrice: z.number().optional(),
    maxEta: z.number().optional(),
  },
  async ({ restaurantId, ...args }) => {
    try {
      const params = new URLSearchParams(
        Object.entries(args)
          .filter(([, v]) => v !== undefined)
          .map(([k, v]) => [k, String(v)])
      );
      return ok(await api("GET", `/restaurants/${restaurantId}/menu?${params}`));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "add_to_cart",
  "Add a dish to the user's cart. Only one restaurant can be in the cart at a time.",
  {
    dishId: z.string(),
    quantity: z.number().int().min(1).max(20).optional(),
  },
  async (args) => {
    try {
      return ok(await api("POST", "/cart/items", args));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "view_cart",
  "Show the items in the user's cart, the total, and whether the total is over the order cap.",
  {},
  async () => {
    try {
      return ok(await api("GET", "/cart"));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "preview_order",
  "Show a summary of the cart before ordering: items, total, ETA, delivery address, and any problems. This does not place an order.",
  {},
  async () => {
    try {
      return ok(await api("POST", "/orders/preview"));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "place_order",
  "Place the order. The user is asked to approve it directly, so never approve on their behalf.",
  {},
  async () => {
    try {
      if (!server.server.getClientCapabilities()?.elicitation) {
        throw new Error("This app cannot ask for your approval. Place the order in the Twiggy Genie web app: open the cart and tap Review order.");
      }
      const s = await api("POST", "/orders/preview");
      if (!s.canPlace) throw new Error(s.problems.map((p) => p.message).join("; "));

      const items = s.items.map((i) => `${i.quantity} x ${i.name}`).join(", ");
      const warning = s.needsReconfirm ? ` This is over Rs ${s.cap}.` : "";
      const answer = await server.server.elicitInput(
        {
          message: `Place this order from ${s.restaurant}? ${items}. Total Rs ${s.total}, about ${s.etaMinutes} minutes, to ${s.deliveryAddress}.${warning}`,
          requestedSchema: {
            type: "object",
            properties: { approve: { type: "boolean", title: "Yes, place the order" } },
            required: ["approve"],
          },
        },
        { timeout: 300000 }
      );
      if (answer.action !== "accept" || answer.content?.approve !== true) {
        return ok({ placed: false, message: "The user did not approve the order." });
      }
      return ok(await api("POST", "/orders/confirm", { confirmed: true, reconfirmOverCap: s.needsReconfirm }));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "remove_from_cart",
  "Remove one dish from the cart, only when the user asks.",
  { dishId: z.string() },
  async ({ dishId }) => {
    try {
      return ok(await api("DELETE", `/cart/items/${encodeURIComponent(dishId)}`));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "clear_cart",
  "Empty the cart. Only call this after the user asks or agrees.",
  {},
  async () => {
    try {
      return ok(await api("DELETE", "/cart"));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool("list_orders", "List the user's recent orders with ids and status.", {}, async () => {
  try {
    return ok(await api("GET", "/orders"));
  } catch (e) {
    return fail(e);
  }
});

server.tool(
  "cancel_order",
  "Cancel an order. Only call this after the user confirms.",
  { orderId: z.string() },
  async ({ orderId }) => {
    try {
      return ok(await api("POST", `/orders/${encodeURIComponent(orderId)}/cancel`));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "add_restrictions",
  "Call first whenever the user mentions an allergy, an ingredient to avoid, or a stricter diet.",
  { allergens: z.array(z.string()).optional(), diet: z.enum(["veg", "eggetarian", "jain"]).optional() },
  async (args) => {
    try {
      return ok(await api("POST", "/auth/restrictions", args));
    } catch (e) {
      return fail(e);
    }
  }
);

server.tool(
  "track_order",
  "Get the status and minutes left for an order. Leave orderId empty for the latest order.",
  { orderId: z.string().optional() },
  async ({ orderId }) => {
    try {
      const id = orderId || (await api("GET", "/orders")).orders[0]?.id;
      if (!id) throw new Error("No orders yet");
      return ok(await api("GET", `/orders/${encodeURIComponent(id)}`));
    } catch (e) {
      return fail(e);
    }
  }
);

await server.connect(new StdioServerTransport());
console.error("Twiggy Genie MCP server running");