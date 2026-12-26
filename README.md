# Twiggy Genie

Order food by chatting with an AI assistant, in the web app or from any MCP client that supports local (stdio) servers.

## Features

- Restaurant and menu search by dish, cuisine, price, spice level and delivery time
- Diet and allergy filtering, from the profile and from the chat
- Cart, order preview, confirmation, order history and cancellation
- Chat with visible tool calls and a live cart
- MCP server for external assistants
- Protection against instructions hidden in restaurant descriptions

## Project structure

| Folder | Contents |
|---|---|
| `server/src` | Commerce API (Express, MongoDB) and Genie agent (Gemini) |
| `server/mcp` | MCP server |
| `server/eval` | Intent evaluation script and results |
| `client` | Web app (React, TypeScript, Vite) |
| `data` | Restaurants, dishes and sample intents |

## Setup

You need Node.js, a MongoDB database and a Gemini API key.

```bash
cd server
npm install
cp .env.example .env      # then fill in your own values
npm run seed              # loads restaurants and dishes (replaces existing ones)
npm run dev
```

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open the address Vite prints (usually http://localhost:5173). The web app expects the API on port 5000.

## MCP server

Keep the API running. Sign up in the web app, then get a token (PowerShell):

```powershell
$body = @{ email = "you@example.com"; password = "your-password" } | ConvertTo-Json
(Invoke-RestMethod -Method Post -Uri http://localhost:5000/api/auth/login -ContentType "application/json" -Body $body).token
```

Add this to your MCP client's configuration (for example `claude_desktop_config.json`), using your own path and token:

```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "node",
      "args": ["F:/Twiggy-Genie/server/mcp/server.js"],
      "env": {
        "TWIGGY_API": "http://localhost:5000/api",
        "TWIGGY_TOKEN": "paste-your-token"
      }
    }
  }
}
```

Restart the client. The token expires after 7 days.

Tools: `search_restaurants`, `get_menu`, `add_restrictions`, `add_to_cart`, `remove_from_cart`, `clear_cart`, `view_cart`, `preview_order`, `place_order`, `list_orders`, `track_order`, `cancel_order`.

`place_order` asks you to approve the order in a dialog. This needs an MCP client that supports elicitation; in other clients, place the order in the web app.

## Ordering rules

- One restaurant per cart. Closed restaurants cannot take orders.
- An order must be previewed within the last 10 minutes, and the cart and address must be unchanged.
- Orders over ₹2,000 need an extra confirmation.
- Cancellation is allowed during the first quarter of the estimated delivery time.

## Evaluation

```bash
cd server
node eval/run-intents.js
```

This runs the intents in `data/intents.json` through the live agent and writes `eval/results.json`. It uses Gemini quota.

## Known limitations

- Order status is not updated by a restaurant; the progress bar is estimated from time.
- The HTTP API cannot prove that a person agreed to an order; approval is asked in the web app and the MCP tool.
- Online payment is a demonstration and is not verified.
- There are no automated unit tests yet.
