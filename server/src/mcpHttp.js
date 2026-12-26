import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { toolDefs, placeOrderDef, runTool } from "./agent/tools.js";

// Same tool list and code as the Genie web agent.
const defs = [...toolDefs, placeOrderDef];
const field = (type) => ({ type });
const outputs = {
  search_restaurants: { count: field("number"), restaurants: field("array") },
  get_menu: { restaurant: field("object"), dishes: field("array") },
  add_to_cart: { items: field("array"), total: field("number") },
  view_cart: { items: field("array"), total: field("number") },
  preview_order: { confirmationId: field("string"), items: field("array"), total: field("number"), canPlace: field("boolean") },
  place_order: { _id: field("string"), status: field("string"), total: field("number") },
  track_order: { id: field("string"), status: field("string"), minutesLeft: field("number") },
  cancel_order: { id: field("string"), status: field("string") },
};

export async function handleMcp(req, res) {
  const server = new Server({ name: "twiggy-genie", version: "1.0.0" }, { capabilities: { tools: {} } });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: defs.map((d) => ({
      name: d.name,
      description: d.description,
      inputSchema: d.input_schema,
      outputSchema: { type: "object", properties: outputs[d.name] ?? {} },
    })),
  }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const result = await runTool(req.user, params.name, params.arguments ?? {});
      const plain = JSON.parse(JSON.stringify(result));
      const data = Array.isArray(plain) ? { results: plain } : plain;
      return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: data };
    } catch (e) {
      const detail = { error: e.message, code: e.code, problems: e.problems, violations: e.violations };
      return { isError: true, content: [{ type: "text", text: JSON.stringify(detail) }] };
    }
  });

  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => server.close());
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
}
