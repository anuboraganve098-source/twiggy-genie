import mongoose from "mongoose";

export default mongoose.model("Restaurant", new mongoose.Schema({
  _id: String,                      // "R001"
  name: String,
  city: { type: String, index: true },
  cuisine: { type: String, index: true },
  description: String,              // untrusted: sanitize before the LLM sees it
  lat: Number,
  lng: Number,
  rating: Number,
  openHours: String,
  isOpen: Boolean,
  priceBand: Number,
}));