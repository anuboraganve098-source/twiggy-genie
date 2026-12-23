import "dotenv/config";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";
import Restaurant from "../models/Restaurant.js";
import Dish from "../models/Dish.js";

const dataDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../data");
const read = (f) => JSON.parse(fs.readFileSync(path.join(dataDir, f), "utf8"));

await mongoose.connect(process.env.MONGO_URI);

const restaurants = read("restaurants.json");
const dishes = read("dishes.json");

await Promise.all([Restaurant.deleteMany({}), Dish.deleteMany({})]);

await Restaurant.insertMany(restaurants.map(r => ({
  _id: r.id, name: r.name, city: r.city, cuisine: r.cuisine, description: r.description,
  lat: r.lat, lng: r.lng, rating: r.rating, openHours: r.open_hours,
  isOpen: r.is_open, priceBand: r.price_band,
})));

await Dish.insertMany(dishes.map(d => ({
  _id: d.id, restaurant: d.restaurant_id, name: d.name, vegType: d.veg_type,
  jainFriendly: d.jain_friendly, spiceLevel: d.spice_level,
  allergens: d.allergens.map(a => a.toLowerCase()),
  price: d.price, prepMinutes: d.prep_minutes, rating: d.rating,
})));

console.log("Restaurants:", await Restaurant.countDocuments());
console.log("Dishes:", await Dish.countDocuments());
console.log("Closed restaurants:", await Restaurant.countDocuments({ isOpen: false }));
process.exit(0);