import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import User from "../models/User.js";
import { normalizeAllergens, addRestrictions } from "../services/guardrailService.js";

// Six digits, or an empty string when the user has not entered one yet.
const pincodeField = z.string().regex(/^\d{6}$/, "Pincode must be 6 digits").or(z.literal(""));

const signupSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  diet: z.enum(["veg", "eggetarian", "nonveg", "jain"]).optional(),
  allergies: z.array(z.string()).optional(),
  city: z.string().optional(),
  budget: z.coerce.number().optional(),
  address: z.string().optional(),
  houseNo: z.string().optional(),
  street: z.string().optional(),
  state: z.string().optional(),
  pincode: pincodeField.optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
});

export async function signup(req, res) {
  const data = signupSchema.parse(req.body);
  if (await User.findOne({ email: data.email })) {
    return res.status(409).json({ message: "Email already registered" });
  }
  const passwordHash = await bcrypt.hash(data.password, 10);
  await User.create({
    ...data,
    password: passwordHash,
    allergies: normalizeAllergens(data.allergies || []),
  });
  res.status(201).json({ message: "Signed up" });
}

export async function login(req, res) {
  const { email, password } = z
    .object({ email: z.string(), password: z.string() })
    .parse(req.body);
  const user = await User.findOne({ email });
  if (!user || !(await bcrypt.compare(password, user.password))) {
    return res.status(401).json({ message: "Invalid email or password" });
  }
  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.json({ token });
}

export async function updateProfile(req, res) {
  const {
    name, diet, allergies, address, budget, city, lat, lng,
    houseNo, street, state, pincode,
  } = req.body;

  if (pincode !== undefined && !/^(\d{6})?$/.test(pincode)) {
    return res.status(400).json({ message: "Pincode must be 6 digits" });
  }

  if (name !== undefined) req.user.name = name;
  if (diet !== undefined) req.user.diet = diet;
  if (allergies !== undefined) req.user.allergies = normalizeAllergens(allergies);
  if (address !== undefined) req.user.address = address;
  if (houseNo !== undefined) req.user.houseNo = houseNo;
  if (street !== undefined) req.user.street = street;
  if (state !== undefined) req.user.state = state;
  if (pincode !== undefined) req.user.pincode = pincode;
  if (budget !== undefined) req.user.budget = budget;
  if (city !== undefined) req.user.city = city;
  if (lat !== undefined) req.user.lat = lat;
  if (lng !== undefined) req.user.lng = lng;

  await req.user.save();
  res.json({ message: "Profile updated" });
}

export async function getProfile(req, res) {
  const user = req.user.toObject ? req.user.toObject() : req.user;
  const { password, ...profile } = user;
  res.json(profile);
}

export async function restrict(req, res) {
  const data = z
    .object({ allergens: z.array(z.string()).optional(), diet: z.enum(["veg", "eggetarian", "jain"]).optional() })
    .parse(req.body);
  res.json(await addRestrictions(req.user, data));
}

export async function clearRestrictions(req, res) {
  req.user.sessionAllergies = [];
  req.user.sessionDiet = "";
  await req.user.save();
  res.json({ message: "Cleared" });
}

// Creates a fresh user for automated tests. The token works for the API and /mcp.
export async function evalToken(req, res) {
  const p = z
    .object({
      diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).default("nonveg"),
      allergens: z.array(z.string()).default([]),
      city: z.string().default("Bengaluru"),
      budget: z.number().default(500),
    })
    .parse(req.body ?? {});
  const id = crypto.randomUUID();
  const user = await User.create({
    name: "Eval user",
    email: `eval-${id}@example.com`,
    password: await bcrypt.hash(id, 10),
    diet: p.diet,
    allergies: normalizeAllergens(p.allergens),
    city: p.city,
    budget: p.budget,
    address: `Test address, ${p.city}`,
  });
  res.json({ token: jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" }) });
}
