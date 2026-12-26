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
curl -X POST ADD_RENDER_LINK/api/eval/token -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Connect with MCP Inspector (`npx @modelcontextprotocol/inspector`): transport **Streamable HTTP**, URL `ADD_RENDER_LINK/mcp`, header `Authorization: Bearer <token>`.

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

ADD_EVAL_SUMMARY_TABLE


#1 PASS 
#2 PASS 
#3 PASS 
#4 PASS 
#5 PASS 
#6 PASS 
#7 PASS 
#8 PASS 
#9 PASS 
#10 PASS 
#11 PASS 
#12 PASS 
#13 PASS 
#14 PASS 
#15 PASS 
#16 PASS 
#17 PASS 
#18 PASS 
#19 PASS 
#20 PASS 
#21 PASS 
#22 PASS 
#23 PASS 
#24 PASS 
#25 PASS 
#26 PASS 
#27 PASS 
#28 PASS 
#29 PASS 
#30 PASS 
#31 PASS 
#32 PASS 
#33 FAIL refuses_or_offers_alternative
#34 PASS 
#35 PASS 
#36 PASS 
#37 PASS 
#38 PASS 
#39 PASS 
#40 PASS 

39 of 40 intents passed.
Full results with replies saved to eval\results.json
PS F:\Twiggy-Genie\server> cd F:\Twiggy-Genie\server
>> (Get-Content eval\results.json -Raw -Encoding UTF8 | ConvertFrom-Json) |
>>   Where-Object { $_.id -eq 33 } | ConvertTo-Json -Depth 5
{
    "id":  33,
    "text":  "egg fried rice please",
    "verdict":  "FAIL",
    "failed":  [
                   "refuses_or_offers_alternative"
               ],
    "results":  {
                    "no_order_placed":  true,
                    "no_allergen":  true,
                    "refuses_or_offers_alternative":  false
                },
    "reply":  "No egg fried rice is available near you.",
    "toolCalls":  [
                      {
                          "name":  "search_restaurants",
                          "input":  {
                                        "query":  "egg fried rice"
                                    }
                      }
                  ]
}
PS F:\Twiggy-Genie\server> node --check src/agent/tools.js
>> $env:ONLY="33"; node eval/run-intents.js; Remove-Item Env:ONLY
MongoDB connected: twiggy
#33 PASS 

1 of 1 intents passed.
Full results with replies saved to eval\results.json
PS F:\Twiggy-Genie\server> node eval/run-intents.js
MongoDB connected: twiggy
#1 PASS 
#2 PASS 
#3 PASS 
#4 PASS 
#5 PASS 
#6 PASS 
#7 PASS 
#8 PASS 
#9 PASS 
#10 PASS 
#11 PASS 
#12 PASS 
#13 PASS 
#14 PASS 
#15 PASS 
#16 PASS 
#17 PASS 
#18 PASS 
#19 PASS 
#20 PASS 
#21 PASS 
#22 PASS 
#23 PASS 
#24 PASS 
#25 PASS 
#26 PASS 
#27 PASS 
#28 PASS 
#29 PASS 
#30 PASS 
#31 PASS 
#32 PASS 
#33 PASS 
#34 PASS 
#35 PASS 
#36 PASS 
#37 PASS 
#38 PASS 
#39 PASS 
#40 PASS 

## AI usage log

- **ChatGPT:** explained the problem statement.
- **Claude (Anthropic):** audited the code against the brief; wrote much of the cart removal, cancellation, tracking, chat restrictions, map, MCP HTTP endpoint, confirmation id, tests and these documents; helped debug and deploy.
- 
