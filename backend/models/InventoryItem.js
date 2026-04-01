// models/InventoryItem.js
const mongoose = require('mongoose');

const inventorySchema = new mongoose.Schema({
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
  batchNo: { type: String },
  quantity: { type: Number, default: 0 },
  purchaseDate: { type: Date, default: Date.now }, // your `date`
  expiryDate: { type: Date }, // your `expiredate`
  location: String,
  lastUpdated: { type: Date, default: Date.now }
});

// Helpful index to find expiring items fast
inventorySchema.index({ expiryDate: 1 });

module.exports = mongoose.model('InventoryItem', inventorySchema);
