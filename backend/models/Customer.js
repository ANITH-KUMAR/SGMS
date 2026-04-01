// models/Customer.js
const mongoose = require("mongoose");

const BillItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product" },
    productName: { type: String, default: "" },
    brand: { type: String, default: "" },
    quantity: { type: Number, required: true, min: 0.01 },
    price: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
  },
  { _id: false },
);

const BillSchema = new mongoose.Schema(
  {
    billId: {
      type: mongoose.Schema.Types.ObjectId,
      default: () => new mongoose.Types.ObjectId(),
    },
    /**
     * tempId rules:
     *  - Assigned when bill is OPENED: smallest positive integer (1, 2, 3…)
     *    not already in use by any other OPEN bill across ALL customers.
     *  - Reset to -1 when bill is CLOSED.
     *  - Example: if tempIds 2 & 3 are active and 1 was freed, the next
     *    new bill gets tempId = 1.
     */
    tempId: { type: Number, default: -1 },
    status: { type: String, enum: ["OPEN", "CLOSED"], default: "OPEN" },
    items: [BillItemSchema],
    subTotal: { type: Number, default: 0 },
    createdAt: { type: Date, default: Date.now },
    closedAt: { type: Date, default: null },
  },
  { _id: false },
);

const CustomerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phoneNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    bills: [BillSchema],
  },
  { timestamps: true },
);

module.exports = mongoose.model("Customer", CustomerSchema);
