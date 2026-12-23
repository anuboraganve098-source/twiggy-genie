export const ORDER_CAP = 2000;

const ALLERGEN_ALIASES = {
  peanuts: ["peanut"], groundnut: ["peanut"], groundnuts: ["peanut"],
  nuts: ["tree_nut", "peanut"], nut: ["tree_nut", "peanut"],
  tree_nuts: ["tree_nut"], treenut: ["tree_nut"], treenuts: ["tree_nut"],
  milk: ["dairy"], lactose: ["dairy"], eggs: ["egg"], wheat: ["gluten"],
  soya: ["soy"], seafood: ["shellfish"], prawn: ["shellfish"],
  prawns: ["shellfish"], shrimp: ["shellfish"],
};

export function normalizeAllergens(list = []) {
  const out = new Set();
  for (const a of list) {
    const k = String(a).trim().toLowerCase().replace(/[\s-]+/g, "_");
    if (!k) continue;
    (ALLERGEN_ALIASES[k] || [k]).forEach(x => out.add(x));
  }
  return [...out];
}

const DIET_ALIASES = { "non-veg": "nonveg", non_veg: "nonveg", "non veg": "nonveg", vegetarian: "veg" };
const DIET_RULES = {
  veg:        { vegTypes: ["veg"] },
  eggetarian: { vegTypes: ["veg", "egg"] },
  nonveg:     { vegTypes: ["veg", "egg", "nonveg"] },
  jain:       { vegTypes: ["veg"], jainOnly: true },
};

export function normalizeDiet(d = "nonveg") {
  const k = String(d).trim().toLowerCase();
  return DIET_ALIASES[k] || k;
}

// Mongo filter: only dishes this user may eat. Safe by construction.
export function safeDishFilter(user) {
  const rule = DIET_RULES[normalizeDiet(user.diet)] || DIET_RULES.nonveg;
  const f = { vegType: { $in: rule.vegTypes } };
  if (rule.jainOnly) f.jainFriendly = true;
  const allergens = normalizeAllergens(user.allergies);
  if (allergens.length) f.allergens = { $nin: allergens };
  return f;
}

// Second check, used when adding to the cart. Returns a list of violations.
export function checkDish(user, dish, restaurant) {
  const v = [];
  if (restaurant && restaurant.isOpen === false)
    v.push({ code: "RESTAURANT_CLOSED", message: `${restaurant.name} is closed and cannot take orders` });

  const rule = DIET_RULES[normalizeDiet(user.diet)] || DIET_RULES.nonveg;
  if (!rule.vegTypes.includes(dish.vegType) || (rule.jainOnly && !dish.jainFriendly))
    v.push({ code: "DIET_VIOLATION", message: `${dish.name} does not match the ${normalizeDiet(user.diet)} diet` });

  const hits = normalizeAllergens(user.allergies).filter(a => dish.allergens.includes(a));
  if (hits.length)
    v.push({ code: "ALLERGEN_VIOLATION", message: `${dish.name} contains ${hits.join(", ")}` });
  return v;
}

export const cartNeedsReconfirm = (total) => total > ORDER_CAP;