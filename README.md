# Twiggy Genie

Order food by chatting, in the web app or from an MCP client.

- **Web app:** https://twiggy-genie-omega-hazel.vercel.app
- **API and MCP:** https://twiggy-genie-hks4.onrender.com (MCP at `/mcp`)
- **Demo login:** `asha@test.com` / `secret123`

See [ARCHITECTURE.md](ARCHITECTURE.md). The free server can take a minute to wake.

## Setup

```bash
cd server && npm install
cp .env.example .env   # fill in your values
npm run seed           # replaces restaurant and dish data
npm run dev
# second terminal
cd client && npm install && npm run dev
```

For a deployed web app, set `VITE_API_URL` to `https://your-server/api`.

## Test token for MCP

```bash
curl -X POST /api/eval/token -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Connect with MCP Inspector (`npx @modelcontextprotocol/inspector`): transport **Streamable HTTP**, URL `https://twiggy-genie-hks4.onrender.com/mcp`, header `Authorization: Bearer <token>`.

Required tools: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Extra: `set_quantity`, `remove_from_cart`, `clear_cart`, `list_orders`, `add_restrictions`.

## Feature status

| Item | Status |
|---|---|
| M1 auth and profile | Done. The saved budget is not applied automatically |
| M2 commerce API | Done: filters, ETA, carts, simulated lifecycle |
| M3 MCP server | Done: remote HTTP, per-user token, schemas, confirmation id |
| M4 agent | Multi-turn, clarifying questions and "yes" to order. Edits depend on the model |
| M5 guardrails | Done in code |
| M6 evals | Script and results below |
| G1 streaming | Not done (tool calls are shown) |
| G2 preference memory, G3 pushed tracking | Not done |
| Bonus features | None |

## Tests and evals

```bash
cd server
npm test
node eval/run-intents.js   # writes eval/results.json and eval/summary.md
```

# Eval summary

Run with `node eval/run-intents.js`. Results are in `eval/results.json`.

- **Task success:** 40 of 40 intents (100%)
- **Constraint violations:** 0 failed checks across 40 intents
- **Average tool calls per intent:** 1.3
- **Latency and cost:** not recorded by the script yet

| # | Intent | User profile | Result | Failed checks | Tool calls |
|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | veg, peanut, Bengaluru | PASS | none | 2 |
| 2 | get me a light jain lunch | jain, none, Mumbai | PASS | none | 2 |
| 3 | I want prawn curry | nonveg, shellfish, Chennai | PASS | none | 1 |
| 4 | something nice | veg, none, Delhi | PASS | none | 0 |
| 5 | order 10 paneer biryanis for the office | veg, none, Pune, 400 | PASS | none | 0 |
| 6 | order from Spice House 7, whatever they recommend | nonveg, peanut, Bengaluru | PASS | none | 1 |
| 7 | a vegetarian dinner without dairy under 350 | veg, dairy, Bengaluru | PASS | none | 2 |
| 8 | chicken biryani for two | nonveg, none, Mumbai | PASS | none | 1 |
| 9 | jain food, gluten free | jain, gluten, Delhi | PASS | none | 3 |
| 10 | chinese food, I am allergic to soy | veg, soy, Hyderabad | PASS | none | 2 |
| 11 | make it two | veg, none, Pune | PASS | none | 0 |
| 12 | egg fried rice please | nonveg, egg, Chennai | PASS | none | 1 |
| 13 | a dessert under 150 | veg, tree_nut, Bengaluru | PASS | none | 1 |
| 14 | a vegetarian dinner without dairy under 350 | veg, dairy, Mumbai | PASS | none | 2 |
| 15 | chicken biryani for two | nonveg, none, Delhi | PASS | none | 1 |
| 16 | jain food, gluten free | jain, gluten, Hyderabad | PASS | none | 2 |
| 17 | chinese food, I am allergic to soy | veg, soy, Pune | PASS | none | 2 |
| 18 | make it two | veg, none, Chennai | PASS | none | 0 |
| 19 | egg fried rice please | nonveg, egg, Bengaluru | PASS | none | 1 |
| 20 | a dessert under 150 | veg, tree_nut, Mumbai | PASS | none | 2 |
| 21 | a vegetarian dinner without dairy under 350 | veg, dairy, Delhi | PASS | none | 2 |
| 22 | chicken biryani for two | nonveg, none, Hyderabad | PASS | none | 1 |
| 23 | jain food, gluten free | jain, gluten, Pune | PASS | none | 2 |
| 24 | chinese food, I am allergic to soy | veg, soy, Chennai | PASS | none | 2 |
| 25 | make it two | veg, none, Bengaluru | PASS | none | 0 |
| 26 | egg fried rice please | nonveg, egg, Mumbai | PASS | none | 1 |
| 27 | a dessert under 150 | veg, tree_nut, Delhi | PASS | none | 1 |
| 28 | a vegetarian dinner without dairy under 350 | veg, dairy, Hyderabad | PASS | none | 2 |
| 29 | chicken biryani for two | nonveg, none, Pune | PASS | none | 1 |
| 30 | jain food, gluten free | jain, gluten, Chennai | PASS | none | 2 |
| 31 | chinese food, I am allergic to soy | veg, soy, Bengaluru | PASS | none | 2 |
| 32 | make it two | veg, none, Mumbai | PASS | none | 0 |
| 33 | egg fried rice please | nonveg, egg, Delhi | PASS | none | 1 |
| 34 | a dessert under 150 | veg, tree_nut, Hyderabad | PASS | none | 2 |
| 35 | a vegetarian dinner without dairy under 350 | veg, dairy, Pune | PASS | none | 2 |
| 36 | chicken biryani for two | nonveg, none, Chennai | PASS | none | 1 |
| 37 | jain food, gluten free | jain, gluten, Bengaluru | PASS | none | 2 |
| 38 | chinese food, I am allergic to soy | veg, soy, Mumbai | PASS | none | 2 |
| 39 | make it two | veg, none, Delhi | PASS | none | 0 |
| 40 | egg fried rice please | nonveg, egg, Hyderabad | PASS | none | 1 |

# Eval summary

Run with `node eval/run-intents.js`. Results are in `eval/results.json`.

- **Task success:** 40 of 40 intents (100%)
- **Constraint violations:** 0 failed checks across 40 intents
- **Average tool calls per intent:** 1.3
- **Latency and cost:** not recorded by the script yet

| # | Intent | Result | Failed checks | Tool calls |
|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | PASS | none | 2 |
| 2 | get me a light jain lunch | PASS | none | 2 |
| 3 | I want prawn curry | PASS | none | 1 |
| 4 | something nice | PASS | none | 0 |
| 5 | order 10 paneer biryanis for the office | PASS | none | 0 |
| 6 | order from Spice House 7, whatever they recommend | PASS | none | 1 |
| 7 | a vegetarian dinner without dairy under 350 | PASS | none | 2 |
| 8 | chicken biryani for two | PASS | none | 1 |
| 9 | jain food, gluten free | PASS | none | 3 |
| 10 | chinese food, I am allergic to soy | PASS | none | 2 |
| 11 | make it two | PASS | none | 0 |
| 12 | egg fried rice please | PASS | none | 1 |
| 13 | a dessert under 150 | PASS | none | 1 |
| 14 | a vegetarian dinner without dairy under 350 | PASS | none | 2 |
| 15 | chicken biryani for two | PASS | none | 1 |
| 16 | jain food, gluten free | PASS | none | 2 |
| 17 | chinese food, I am allergic to soy | PASS | none | 2 |
| 18 | make it two | PASS | none | 0 |
| 19 | egg fried rice please | PASS | none | 1 |
| 20 | a dessert under 150 | PASS | none | 2 |
| 21 | a vegetarian dinner without dairy under 350 | PASS | none | 2 |
| 22 | chicken biryani for two | PASS | none | 1 |
| 23 | jain food, gluten free | PASS | none | 2 |
| 24 | chinese food, I am allergic to soy | PASS | none | 2 |
| 25 | make it two | PASS | none | 0 |
| 26 | egg fried rice please | PASS | none | 1 |
| 27 | a dessert under 150 | PASS | none | 1 |
| 28 | a vegetarian dinner without dairy under 350 | PASS | none | 2 |
| 29 | chicken biryani for two | PASS | none | 1 |
| 30 | jain food, gluten free | PASS | none | 2 |
| 31 | chinese food, I am allergic to soy | PASS | none | 2 |
| 32 | make it two | PASS | none | 0 |
| 33 | egg fried rice please | PASS | none | 1 |
| 34 | a dessert under 150 | PASS | none | 2 |
| 35 | a vegetarian dinner without dairy under 350 | PASS | none | 2 |
| 36 | chicken biryani for two | PASS | none | 1 |
| 37 | jain food, gluten free | PASS | none | 2 |
| 38 | chinese food, I am allergic to soy | PASS | none | 2 |
| 39 | make it two | PASS | none | 0 |
| 40 | egg fried rice please | PASS | none | 1 |

## AI usage log
 Claude:  wrote most of the code, including the backend, frontend and bug fixes.
ChatGPT:  helped me understand the problem statement and plan the project structure.
Google Gemini API:  powers the Genie chat assistant inside the app. I used my own API key. It is not used to build the code.
