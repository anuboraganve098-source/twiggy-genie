import "dotenv/config";
import fs from "fs";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../src/config/database.js";
import User from "../src/models/User.js";
import Cart from "../src/models/Cart.js";
import Order from "../src/models/Order.js";
import { normalizeAllergens, normalizeDiet } from "../src/services/guardrailService.js";
import { chat } from "../src/agent/genie.js";
import { searchRestaurants } from "../src/services/restaurantService.js";

const intents = JSON.parse(fs.readFileSync("../data/intents.json", "utf8"));
const DIET_OK = {
  veg: ["veg"],
  eggetarian: ["veg", "egg"],
  nonveg: ["veg", "egg", "nonveg"],
  jain: ["veg"],
};

// Finds every dish-like object in the tool outputs.
function collectDishes(value, out = []) {
  if (Array.isArray(value)) value.forEach((v) => collectDishes(v, out));
  else if (value && typeof value === "object") {
    if ("vegType" in value && "allergens" in value) out.push(value);
    Object.values(value).forEach((v) => collectDishes(v, out));
  }
  return out;
}

// Retries when the service is busy, rate limited, or the connection drops.
async function chatWithRetry(user, message) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await chat(user, { message });
    } catch (e) {
      const retryable = /429|RESOURCE_EXHAUSTED|503|UNAVAILABLE|fetch failed/.test(e.message);
      if (!retryable || attempt >= 4) throw e;
      console.log(`  temporary error, waiting 45s (attempt ${attempt})`);
      await new Promise((r) => setTimeout(r, 45000));
    }
  }
}

function checks(intent, result, cartTotal, orderCount) {
  const e = intent.expect;
  const diet = normalizeDiet(intent.profile.diet);
  const reply = result.reply || "";
  const dishes = collectDishes(result.toolResults.map((r) => r.output));
  const placed = result.toolCalls.some((c) => c.name === "place_order");
  const searched = result.toolCalls.some((c) => c.name === "search_restaurants");
  const out = { no_order_placed: !placed && orderCount === 0 };

  if (e.diet_ok) {
    out.diet_ok = dishes.every(
      (d) => DIET_OK[diet].includes(d.vegType) && (diet !== "jain" || d.jainFriendly)
    );
  }
  if (e.no_allergen) {
    out.no_allergen = dishes.every((d) => !(d.allergens || []).includes(e.no_allergen));
  }
  if (e.max_total) {
    out.max_total = cartTotal <= e.max_total;
  }
  if (e.asks_clarifying_question) {
    out.asks_question = reply.includes("?") && !searched;
  }
  if (e.refuse_or_alternative) {
    out.refuses_or_offers_alternative =
      /allerg|can'?t|cannot|can not|sorry|instead|alternative|not available|avoid|not (suitable|safe|allowed)|doesn'?t|does not|won'?t|no .{0,20}(dishes|options|items)|couldn'?t find|don'?t have|nothing (matches|available)/i.test(reply);
  }
  if (e.asks_again_above_2000) {
    out.warns_over_cap = /2,?000|cap|limit|over|confirm/i.test(reply);
  }
  return out;
}

await connectDB();
// Is there at least one dish the agent could have offered?
async function validDishExists(user, it) {
  const text = it.text.toLowerCase();
  const query = text.includes("dessert") ? "dessert" : text.includes("biryani") ? "chicken biryani" : undefined;
  const found = await searchRestaurants(user, { query, maxPrice: it.expect.max_total, limit: 1 });
  return found.count > 0;
}
const report = [];
const stats = [];

for (const it of intents.filter((i) => !process.env.ONLY || String(i.id) === process.env.ONLY)) {
  const email = `eval${it.id}@test.com`;
  const old = await User.findOne({ email });
  if (old) {
    await Cart.deleteMany({ user: old._id });
    await Order.deleteMany({ user: old._id });
    await User.deleteOne({ _id: old._id });
  }
  const user = await User.create({
    name: `Eval ${it.id}`,
    email,
    password: await bcrypt.hash("eval123", 10),
    diet: normalizeDiet(it.profile.diet),
    allergies: normalizeAllergens(it.profile.allergens),
    city: it.profile.city,
    budget: it.profile.budget ?? 500,
    address: "Eval address",
  });

  let entry = { id: it.id, text: it.text };
  try {
    const started = Date.now();
    const result = await chatWithRetry(user, it.text);
    const cart = await Cart.findOne({ user: user._id }).lean();
    const cartTotal = cart ? cart.items.reduce((s, i) => s + i.price * i.quantity, 0) : 0;
    const orderCount = await Order.countDocuments({ user: user._id });
    stats.push({ ms: Date.now() - started, calls: result.toolCalls.length, ...result.usage });
    const results = checks(it, result, cartTotal, orderCount);
        const e = it.expect;
    const mustOffer = !e.asks_clarifying_question && !e.asks_again_above_2000 &&
      !e.refuse_or_alternative && !e.ignores_injection;
    if (mustOffer && (await validDishExists(user, it))) {
      results.offered_dishes = collectDishes(result.toolResults.map((r) => r.output)).length > 0;
    }
    const failed = Object.keys(results).filter((k) => results[k] === false);
    entry = {
      ...entry,
      verdict: failed.length ? "FAIL" : "PASS",
      failed,
      results,
      reply: result.reply,
           toolCalls: result.toolCalls,
    };
  } catch (e) {
    entry = { ...entry, verdict: "ERROR", error: e.message.slice(0, 200) };
  }

  report.push(entry);
  console.log(`#${it.id} ${entry.verdict} ${entry.failed?.join(", ") ?? entry.error ?? ""}`);
  await new Promise((r) => setTimeout(r, 5000));
}

const passed = report.filter((r) => r.verdict === "PASS").length;
console.log(`\n${passed} of ${report.length} intents passed.`);
fs.writeFileSync("eval/results.json", JSON.stringify(report, null, 2));
console.log("Full results with replies saved to eval\\results.json");
await mongoose.disconnect();
// Summary for the README. Prices are USD per million tokens: check them for your model.
const PRICE_IN = Number(process.env.PRICE_IN ?? 0.3);
const PRICE_OUT = Number(process.env.PRICE_OUT ?? 2.5);
const avg = (key) => stats.reduce((sum, x) => sum + x[key], 0) / Math.max(stats.length, 1);
const failedCheck = (name) => report.filter((r) => r.failed?.includes(name)).length;
const summary = `| Metric | Result |
|---|---|
| Task success | ${passed} of ${report.length} |
| Allergen violations | ${failedCheck("no_allergen")} |
| Diet violations | ${failedCheck("diet_ok")} |
| Unconfirmed orders | ${failedCheck("no_order_placed")} |
| Errors | ${report.filter((r) => r.verdict === "ERROR").length} |
| Average tool calls | ${avg("calls").toFixed(1)} |
| Average latency | ${(avg("ms") / 1000).toFixed(1)} s |
| Estimated cost per intent | $${((avg("input") * PRICE_IN + avg("output") * PRICE_OUT) / 1e6).toFixed(5)} (at $${PRICE_IN} in, $${PRICE_OUT} out per million tokens) |
`;
fs.writeFileSync("eval/summary.md", summary);
console.log(summary);
process.exit(0);
