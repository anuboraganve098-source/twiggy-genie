# Architecture

Twiggy Genie is a food ordering app with three parts: a commerce API, an MCP server for AI clients, and Genie, the chat agent in the web app. All three share the same data and the same order rules.

## Components

```mermaid
flowchart LR
  Web[React web app<br/>Vercel] -->|REST + JWT| API
  Claude[MCP client<br/>Claude Desktop, Inspector] -->|POST /mcp<br/>Bearer token| API
  API[Express API<br/>Render] --> DB[(MongoDB<br/>db: twiggy)]
  API --> Genie[Genie agent<br/>Gemini function calling]
  Genie --> Tools[Shared tools<br/>agent/tools.js]
  Tools --> Services[Services<br/>restaurant, cart, order, guardrail]
  API --> Services
  Sim[Order simulator<br/>every 10 s] --> DB
```

- **Commerce API** (`server/src`): Express routes for auth, restaurants, cart, orders and Genie chat. Business rules live in `services/`, and controllers stay thin.
- **MCP server** (`server/src/mcpHttp.js`): the same tools exposed over Streamable HTTP at `/mcp`. Each request needs a bearer token, which identifies one user.
- **Genie agent** (`server/src/agent/genie.js`): sends the conversation to Gemini with the tool definitions, runs the tool calls it returns, and stops after 8 steps. Gemini errors such as 503 and 429 are retried.
- **Web app** (`client/src`): React and Vite. The order tracker uses Leaflet (`TrackMap.tsx`).
- **Order simulator** (`services/orderService.js`): runs every 10 seconds and moves active orders through their statuses based on elapsed time against the estimated delivery time.

## Order lifecycle

`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`

Orders can be cancelled while they are PLACED or ACCEPTED. Once the restaurant is preparing the food, cancellation is refused.

## Ordering flow

1. The user adds dishes to a cart. Each user has one cart.
2. `preview_order` builds the summary, returns a `confirmationId`, and states whether the order can be placed.
3. `place_order` requires that `confirmationId`. Without it, the order is refused.
4. The agent calls `place_order` only after the user says yes. Totals over ₹2,000 require a second confirmation (`reconfirmOverCap`).

## Guardrails

Guardrails are enforced in code. They are not left to the prompt.

- **Allergens:** allergen names are normalised with aliases (for example, "groundnut" becomes "peanut"). Dishes containing a user's allergen are removed from search and menus, and `checkDish` rejects any that get through.
- **Diet:** diet is ranked from strictest to least strict. When the user's diet and session restrictions conflict, the stricter rule applies (`effectiveRules`).
- **Closed restaurants:** search only returns restaurants with `isOpen: true`, and orders from closed restaurants are refused.
- **Budget:** orders over ₹2,000 need explicit reconfirmation.
- **Restaurant text:** `utils/sanitize.js` removes sentences in restaurant and menu text that look like injected instructions (for example, "ignore previous rules"). The agent's system prompt also says to treat that text as data only.

## Data model

| Collection | Key fields | Notes |
|---|---|---|
| `users` | name, email, password (bcrypt), diet, allergies, sessionAllergies, sessionDiet, address, houseNo, street, state, pincode, city, budget | `email` is unique. Session restrictions are set in chat. |
| `restaurants` | id (for example `R001`), name, city, cuisine, rating, priceBand, isOpen, openHours | Imported from `data/restaurants.json` by `npm run seed`. |
| `dishes` | id (for example `D0001`), restaurant, name, vegType, jainFriendly, spiceLevel, allergens, price, prepMinutes, rating | Imported from `data/dishes.json`. |
| `carts` | user (unique), restaurant, items | One cart per user. |
| `orders` | user, restaurant, items, total, etaMinutes, status, createdAt | Status defaults to `PLACED`. |

Estimated delivery time is the longest preparation time in the order plus travel time based on the user's and restaurant's locations.

## Decisions and trade-offs

- **One database for all three parts.** The web app, the MCP server and the agent use the same services, so a rule added once applies everywhere. The cost is that a bug in shared code affects every client.
- **Rules in code, not the prompt.** Allergens, diet and the budget limit are checked before an order is created. A prompt can be bypassed, but these checks can't. The trade-off is that more of the logic has to be maintained as code.
- **Simulated delivery.** Order statuses advance on a timer, not from a restaurant or courier system. This keeps the project self-contained, but tracking reflects estimates, not real progress.
- **Payment.** The app opens Google Pay or PhonePe with the amount filled in, then the user confirms on the order screen. There is no payment gateway and no automatic check, so an order can be placed without a verified payment.
- **Model choice.** The Gemini model is set by `GEMINI_MODEL`. The default is `gemini-2.5-flash`. Edit accuracy depends on the model, which is why the eval results matter more than any single example.
- **Hosting.** The API runs on Render's free tier, which sleeps when idle, so the first request after a pause can take about a minute.
- **Not built:** streaming replies, preference memory from past orders, and push-based order tracking.

## Data and seeding

`data/` holds the restaurant and dish datasets in JSON and CSV, plus the sample intents used by the evals. `npm run seed` replaces the restaurant and dish collections with these files, so running it on a database with real data removes that data.