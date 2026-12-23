import mongoose from "mongoose";

export default mongoose.model("Dish", new mongoose.Schema({
  _id: String,                                                        // "D0001"
  restaurant: { type: String, ref: "Restaurant", index: true },       // "R001"
  name: String,
  vegType: { type: String, enum: ["veg", "egg", "nonveg"] },
  jainFriendly: Boolean,
  spiceLevel: Number,
  allergens: [String],
  price: Number,
  prepMinutes: Number,
  rating: Number,
}));