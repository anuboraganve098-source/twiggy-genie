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

// Profile rules plus anything said in chat. Chat can only make them stricter.
const STRICTNESS = ["nonveg", "eggetarian", "veg", "jain"];
export function effectiveRules(user) {
  const profile = normalizeDiet(user.diet);
  const session = user.sessionDiet ? normalizeDiet(user.sessionDiet) : profile;
  return {
    diet: STRICTNESS.indexOf(session) > STRICTNESS.indexOf(profile) ? session : profile,
    allergies: normalizeAllergens([...(user.allergies || []), ...(user.sessionAllergies || [])]),
  };
}

export async function addRestrictions(user, { diet, allergens = [] } = {}) {
  user.sessionAllergies = normalizeAllergens([...(user.sessionAllergies || []), ...allergens]);
  const d = diet && normalizeDiet(diet);
  if (STRICTNESS.indexOf(d) > STRICTNESS.indexOf(normalizeDiet(user.sessionDiet || "nonveg"))) {
    user.sessionDiet = d;
  }
  await user.save();
  return effectiveRules(user);
}

// Catches common phrasings even if the model forgets to call the tool.
const WORDS = "peanuts?|groundnuts?|tree ?nuts?|nuts?|dairy|milk|lactose|gluten|wheat|soya?|eggs?|shellfish|prawns?|shrimp|sesame|fish|mustard";
export function restrictionsFromText(text = "") {
  const t = String(text).toLowerCase();
  const patterns = [
    new RegExp(`\\b(?:no|without|avoid|allergic to|allergy to|don't add|do not add)\\s+(?:any\\s+)?(${WORDS})\\b`, "g"),
    new RegExp(`\\b(${WORDS})(?:[- ]free| allergy)\\b`, "g"),
  ];
  const allergens = patterns.flatMap((p) => [...t.matchAll(p)].map((m) => m[1]));
  const diet = t.match(/\b(?:i am|i'm|im)\s+(?:a\s+)?(vegetarian|veg|jain|eggetarian)\b/)?.[1];
  return { allergens, diet };
}

// Mongo filter: only dishes this user may eat. Safe by construction.
export function safeDishFilter(user) {
  const { diet, allergies: allergens } = effectiveRules(user);
  const rule = DIET_RULES[diet] || DIET_RULES.nonveg;
  const f = { vegType: { $in: rule.vegTypes } };
  if (rule.jainOnly) f.jainFriendly = true;
  if (allergens.length) f.allergens = { $nin: allergens };
  return f;
}

// Second check, used when adding to the cart. Returns a list of violations.
export function checkDish(user, dish, restaurant) {
  const v = [];
  if (restaurant && restaurant.isOpen === false)
    v.push({ code: "RESTAURANT_CLOSED", message: `${restaurant.name} is closed and cannot take orders` });

  const { diet, allergies } = effectiveRules(user);
  const rule = DIET_RULES[diet] || DIET_RULES.nonveg;
  if (!rule.vegTypes.includes(dish.vegType) || (rule.jainOnly && !dish.jainFriendly))
    v.push({ code: "DIET_VIOLATION", message: `${dish.name} does not match the ${diet} diet` });

  const hits = allergies.filter(a => dish.allergens.includes(a));
  if (hits.length)
    v.push({ code: "ALLERGEN_VIOLATION", message: `${dish.name} contains ${hits.join(", ")}` });
  return v;
}

export const cartNeedsReconfirm = (total) => total > ORDER_CAP;