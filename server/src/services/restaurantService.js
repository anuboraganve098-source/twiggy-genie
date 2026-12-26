import Restaurant from "../models/Restaurant.js";
import Dish from "../models/Dish.js";
import { safeDishFilter } from "./guardrailService.js";
import { sanitizeText } from "../utils/sanitize.js";

const SWEET_WORDS = ["rasmalai", "gulab jamun", "fruit custard", "chocolate brownie", "peanut chikki"];
// Words that describe a diet or meal, not a dish name.
const FILLER = /\b(jain|veg|vegetarian|gluten|dairy|nut|free|food|meals?|lunch|dinner|light|options?|dish(es)?)\b/gi;
const cleanQuery = (s = "") => s.replace(FILLER, " ").replace(/[-\s]+/g, " ").trim();
function dishPattern(q) {
  const text = q.trim().toLowerCase();
  if (["sweet", "sweets", "dessert", "desserts", "mithai"].includes(text)) {
    return SWEET_WORDS.join("|");
  }
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const CITY_CENTER = {
  bengaluru: [12.9716, 77.5946], mumbai: [19.076, 72.8777], delhi: [28.6139, 77.209],
  hyderabad: [17.385, 78.4867], chennai: [13.0827, 80.2707], pune: [18.5204, 73.8567],
};

const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const exact = (s) => new RegExp(`^${esc(s)}$`, "i");

function haversineKm([lat1, lng1], [lat2, lng2]) {
  const r = (x) => (x * Math.PI) / 180;
  const a = Math.sin(r(lat2 - lat1) / 2) ** 2 +
    Math.cos(r(lat1)) * Math.cos(r(lat2)) * Math.sin(r(lng2 - lng1) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(a));
}

export function userLocation(user) {
  if (user.lat != null && user.lng != null) return [user.lat, user.lng];
  return CITY_CENTER[String(user.city || "").toLowerCase()] || null;
}

// ~20 km/h average city speed => 3 minutes per km
export function travelMinutes(user, r) {
  const loc = userLocation(user);
  return loc ? Math.round(haversineKm(loc, [r.lat, r.lng]) * 3) : 15;
}

const publicDish = (d, travel) => ({
  id: d._id, name: d.name, vegType: d.vegType, jainFriendly: d.jainFriendly,
  spiceLevel: d.spiceLevel, allergens: d.allergens, price: d.price,
  prepMinutes: d.prepMinutes, etaMinutes: d.prepMinutes + travel, rating: d.rating,
});

function publicRestaurant(r, travel) {
  const { text, flagged } = sanitizeText(r.description);
  return {
    id: r._id, name: r.name, city: r.city, cuisine: r.cuisine, rating: r.rating,
    priceBand: r.priceBand, isOpen: r.isOpen, openHours: r.openHours,
    travelMinutes: travel, description: text, descriptionFlagged: flagged,
  };
}

export async function searchRestaurants(user, q) {
  const rFilter = { isOpen: true };           // closed restaurants cannot take orders
  const city = q.city || user.city;
if (city) {
  const escaped = city.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  rFilter.city = new RegExp(`^${escaped}$`, "i");
}
  
  if (cleanQuery(q.cuisine)) rFilter.cuisine = exact(q.cuisine);
  if (q.minRating) rFilter.rating = { $gte: q.minRating };
  const restaurants = await Restaurant.find(rFilter).lean();

  const dFilter = { restaurant: { $in: restaurants.map(r => r._id) }, ...safeDishFilter(user) };
  if (q.maxPrice) dFilter.price = { $lte: q.maxPrice };
  if (q.veg) dFilter.vegType = "veg";
  if (q.maxSpice) dFilter.spiceLevel = { $lte: q.maxSpice };
  if (q.minSpice) dFilter.spiceLevel = { ...(dFilter.spiceLevel || {}), $gte: q.minSpice };
  if (cleanQuery(q.query)) dFilter.name = new RegExp(dishPattern(cleanQuery(q.query)), "i");
  const dishes = await Dish.find(dFilter).lean();

  const byRest = new Map();
  for (const d of dishes) (byRest.get(d.restaurant) || byRest.set(d.restaurant, []).get(d.restaurant)).push(d);

  const results = [];
  for (const r of restaurants) {
    const list = byRest.get(r._id);
    if (!list) continue;
    const travel = travelMinutes(user, r);
    const eligible = q.maxEta ? list.filter(d => d.prepMinutes + travel <= q.maxEta) : list;
    if (!eligible.length) continue;
    const top = [...eligible].sort((a, b) => b.rating - a.rating).slice(0, 3);
    results.push({
      ...publicRestaurant(r, travel),
      matchingDishes: eligible.length,
      fastestEtaMinutes: Math.min(...eligible.map(d => d.prepMinutes)) + travel,
      topDishes: top.map(d => publicDish(d, travel)),
    });
  }
  results.sort((a, b) => b.rating - a.rating);
  return { count: results.length, restaurants: results.slice(0, q.limit) };
}

export async function getMenu(user, restaurantId, q) {
  const r = await Restaurant.findById(restaurantId).lean();
  if (!r) throw Object.assign(new Error("Restaurant not found"), { status: 404 });
  const travel = travelMinutes(user, r);

  const filter = { restaurant: r._id, ...safeDishFilter(user) };
  if (q.maxPrice) filter.price = { $lte: q.maxPrice };
 if (cleanQuery(q.query)) filter.name = new RegExp(dishPattern(cleanQuery(q.query)), "i");
  let dishes = await Dish.find(filter).lean();
  if (q.maxEta) dishes = dishes.filter(d => d.prepMinutes + travel <= q.maxEta);

  const total = await Dish.countDocuments({ restaurant: r._id });
  const safeTotal = await Dish.countDocuments({ restaurant: r._id, ...safeDishFilter(user) });
  return {
    restaurant: publicRestaurant(r, travel),
    acceptingOrders: r.isOpen,
    hiddenByProfile: total - safeTotal,       // dishes removed for diet or allergens
    dishes: dishes.map(d => publicDish(d, travel)),
  };
}