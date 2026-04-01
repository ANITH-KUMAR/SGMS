// models/Product.js
const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
  sku: { type: String, index: true },
  name: { type: String, required: true, text: true },
  category: String,
  brand: String,
  unit: String,
  price: { type: Number, default: 0 }, // selling price
  cost: { type: Number, default: 0 }, // purchase cost
  createdAt: { type: Date, default: Date.now },
});

module.exports = mongoose.model("Product", productSchema);
