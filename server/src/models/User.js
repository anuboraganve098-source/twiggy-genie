import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    diet: { type: String, enum: ["veg", "eggetarian", "nonveg", "jain"], default: "nonveg" },
    allergies: { type: [String], default: [] },
    sessionAllergies: { type: [String], default: [] },
    sessionDiet: { type: String, default: "" },
    lastPreview: { id: String, key: String, at: Date },
    address: { type: String, default: "" },
    houseNo: { type: String, default: "" },
    street: { type: String, default: "" },
    state: { type: String, default: "" },
    pincode: { type: String, default: "" },
    city: { type: String, default: "" },
    lat: Number,
    lng: Number,
    budget: { type: Number, default: 500 },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);