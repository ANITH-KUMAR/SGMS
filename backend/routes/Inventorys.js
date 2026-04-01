// routes/inventory.js
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const InventoryItem = require("../models/InventoryItem");
const Product = require("../models/Product");
const { sendExpiryAlertEmail } = require("../services/emailService");

/* ─────────────────────────────────────────
   HELPERS
───────────────────────────────────────── */

/** Find product by id OR name+brand */
async function resolveProduct({ productId, productName, brand }) {
  if (productId && mongoose.Types.ObjectId.isValid(productId)) {
    const p = await Product.findById(productId);
    if (p) return p;
  }
  if (productName) {
    const filter = { name: { $regex: productName.trim(), $options: "i" } };
    if (brand) filter.brand = { $regex: brand.trim(), $options: "i" };
    return await Product.findOne(filter);
  }
  return null;
}

/** Auto-generate batch number: PRODUCT-NAME-YYYYMMDD-HHMMss */
function genBatch(pName) {
  const pad = (n) => String(n).padStart(2, "0");
  const d = new Date();
  const slug = (pName || "AUTO")
    .replace(/\s+/g, "-")
    .toUpperCase()
    .slice(0, 20);
  return `${slug}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

function startOfDay(d) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}
function endOfDay(d) {
  const x = new Date(d);
  x.setHours(23, 59, 59, 999);
  return x;
}

/* ─────────────────────────────────────────
   POST /inventory/add
   Add a new inventory batch
   Body: { productId|productName, brand?, batchNo?, qty|quantity,
           purchaseDate?, expiryDate?, location?, price?, cost? }
───────────────────────────────────────── */
router.post("/add", async (req, res) => {
  try {
    const {
      productId,
      productName,
      brand,
      batchNo,
      purchaseDate,
      expiryDate,
      location,
      qty,
      quantity,
      price,
      cost,
    } = req.body;

    const finalQty = Number(qty ?? quantity);
    if ((!productId && !productName) || !finalQty || finalQty <= 0)
      return res.status(400).json({
        success: false,
        message: "Product identifier and a valid quantity are required",
      });

    let product = await resolveProduct({ productId, productName, brand });

    if (!product) {
      product = await Product.create({
        name: productName,
        brand: brand || undefined,
        price: price || 0,
        cost: cost || 0,
      });
    } else {
      const updates = {};
      if (price !== undefined) updates.price = Number(price);
      if (cost !== undefined) updates.cost = Number(cost);
      if (Object.keys(updates).length)
        product = await Product.findByIdAndUpdate(product._id, updates, {
          new: true,
        });
    }

    const inv = await InventoryItem.create({
      productId: product._id,
      batchNo: batchNo || genBatch(product.name),
      quantity: finalQty,
      purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      location: location || null,
      lastUpdated: new Date(),
    });

    return res.status(201).json({
      success: true,
      message: "Inventory batch created",
      item: inv,
      product,
    });
  } catch (err) {
    console.error("Inventory Add Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /inventory
   All inventory batches (with product info)
───────────────────────────────────────── */
router.get("/", async (req, res) => {
  try {
    const items = await InventoryItem.find()
      .populate("productId", "name brand price cost sku category unit")
      .sort({ lastUpdated: -1 })
      .lean();

    return res.json({ success: true, count: items.length, items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /inventory/stock/:productId
   Total stock for a product across all batches
───────────────────────────────────────── */
router.get("/stock/:productId", async (req, res) => {
  try {
    const { productId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(productId))
      return res
        .status(400)
        .json({ success: false, message: "Invalid product ID" });

    const agg = await InventoryItem.aggregate([
      { $match: { productId: new mongoose.Types.ObjectId(productId) } },
      { $group: { _id: null, total: { $sum: "$quantity" } } },
    ]);

    return res.json({ success: true, productId, total: agg[0]?.total || 0 });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /inventory/expiring?days=7
   Batches expiring within N days
   Also sends an email alert when items are found
───────────────────────────────────────── */
router.get("/expiring", async (req, res) => {
  try {
    const days = Math.min(Number(req.query.days) || 7, 365);
    const now = new Date();
    const start = startOfDay(now);
    const end = endOfDay(new Date(start.getTime() + days * 86_400_000));

    const inv = await InventoryItem.find({
      expiryDate: { $exists: true, $ne: null, $gte: start, $lte: end },
      quantity: { $gt: 0 },
    })
      .populate("productId", "name brand cost")
      .sort({ expiryDate: 1 })
      .lean();

    const items = inv.map((it) => {
      const p = it.productId || {};
      const exp = it.expiryDate ? new Date(it.expiryDate) : null;
      const daysLeft = exp
        ? Math.ceil((startOfDay(exp) - start) / 86_400_000)
        : null;
      return {
        _id: it._id,
        batchNo: it.batchNo,
        name: p.name || "Unknown",
        brand: p.brand || "—",
        cost: p.cost ?? 0,
        quantity: it.quantity ?? 0,
        daysLeft,
        expiryDate: it.expiryDate || null,
      };
    });

    // Fire-and-forget email alert
    if (items.length > 0) {
      sendExpiryAlertEmail({ to: process.env.ALERT_TO_EMAIL, items, days })
        .then(() => console.log("✅ Expiry alert email sent"))
        .catch((e) => console.error("❌ Email failed:", e.message));
    }

    return res.json({
      success: true,
      message:
        items.length === 0
          ? `No items expiring in next ${days} days`
          : `${items.length} item(s) expiring in next ${days} days`,
      count: items.length,
      items,
    });
  } catch (err) {
    console.error("Expiry Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /inventory/stock
   ALL current inventory batches (regardless of expiry)
───────────────────────────────────────── */
router.get("/stock", async (req, res) => {
  try {
    const inv = await InventoryItem.find({ quantity: { $gt: 0 } })
      .populate("productId", "name brand price cost unit")
      .sort({ expiryDate: 1, _id: -1 })
      .lean();

    const items = inv.map((it) => {
      const p = it.productId || {};
      return {
        _id: it._id,
        batchNo: it.batchNo,
        name: p.name || "Unknown",
        brand: p.brand || "—",
        price: p.price ?? 0,
        cost: p.cost ?? 0,
        unit: p.unit || "kg",
        quantity: it.quantity ?? 0,
        expiryDate: it.expiryDate || null,
        location: it.location || null,
      };
    });

    return res.json({
      success: true,
      count: items.length,
      items,
    });
  } catch (err) {
    console.error("Stock Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /inventory/low-stock?threshold=5
   Products whose total stock < threshold
───────────────────────────────────────── */
router.get("/low-stock", async (req, res) => {
  try {
    const threshold = Number(req.query.threshold) || 5;

    const items = await InventoryItem.aggregate([
      { $group: { _id: "$productId", quantity: { $sum: "$quantity" } } },
      { $match: { quantity: { $lt: threshold } } },
      {
        $lookup: {
          from: "products",
          localField: "_id",
          foreignField: "_id",
          as: "product",
        },
      },
      { $unwind: "$product" },
      {
        $project: {
          productId: "$_id",
          name: "$product.name",
          brand: "$product.brand",
          cost: "$product.cost",
          quantity: 1,
        },
      },
      { $sort: { quantity: 1 } },
    ]);

    return res.json({ success: true, count: items.length, threshold, items });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   PUT /inventory/batch/:id
   Update a batch (quantity, location, expiryDate, etc.)
───────────────────────────────────────── */
router.put("/batch/:id", async (req, res) => {
  try {
    const item = await InventoryItem.findByIdAndUpdate(
      req.params.id,
      { ...req.body, lastUpdated: new Date() },
      { new: true },
    );
    if (!item)
      return res
        .status(404)
        .json({ success: false, message: "Batch not found" });
    return res.json({ success: true, item });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   DELETE /inventory/batch/:id
   Delete by Mongo _id OR batchNo string
───────────────────────────────────────── */
router.delete("/batch/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const item = mongoose.Types.ObjectId.isValid(id)
      ? await InventoryItem.findByIdAndDelete(id)
      : await InventoryItem.findOneAndDelete({ batchNo: id });

    if (!item)
      return res
        .status(404)
        .json({ success: false, message: "Batch not found" });
    return res.json({ success: true, message: "Batch deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
