import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    restaurant: { type: String, required: true },
    deliveryAddress: String,
    items: [
      {
        dish: String,
        name: String,
        price: Number,
        quantity: Number,
      },
    ],
    total: Number,
    etaMinutes: Number,
    status: { type: String, default: "placed" },
  },
  { timestamps: true }
);

export default mongoose.model("Order", orderSchema);