import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { z } from "zod";
import User from "../models/User.js";
import { normalizeAllergens } from "../services/guardrailService.js";

const signupSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(6),
  diet: z.enum(["veg", "eggetarian", "nonveg", "jain"]).optional(),
  allergies: z.array(z.string()).optional(),
  city: z.string().optional(),
  budget: z.coerce.number().optional(),
  address: z.string().optional(),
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
  const { diet, allergies, address, budget, city, lat, lng } = req.body;
  if (diet !== undefined) req.user.diet = diet;
  if (allergies !== undefined) req.user.allergies = normalizeAllergens(allergies);
  if (address !== undefined) req.user.address = address;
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