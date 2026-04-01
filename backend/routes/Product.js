// routes/products.js
const express = require("express");
const router = express.Router();
const Product = require("../models/Product");

/* ─────────────────────────────────────────
   POST /products — create product
───────────────────────────────────────── */
router.post("/", async (req, res) => {
  try {
    if (!req.body.name)
      return res
        .status(400)
        .json({ success: false, error: "name is required" });

    const p = await Product.create(req.body);
    return res.status(201).json({ success: true, product: p });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /products?q=maggi&brand=nestle&category=noodles
   List / search products
───────────────────────────────────────── */
router.get("/", async (req, res) => {
  try {
    const { q, brand, category } = req.query;
    const filter = {};

    if (q)
      filter.$or = [
        { name: { $regex: q, $options: "i" } },
        { brand: { $regex: q, $options: "i" } },
        { category: { $regex: q, $options: "i" } },
      ];
    if (brand) filter.brand = { $regex: brand, $options: "i" };
    if (category) filter.category = { $regex: category, $options: "i" };

    const list = await Product.find(filter).sort({ name: 1 }).limit(500);
    return res.json({ success: true, count: list.length, products: list });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /products/:id
───────────────────────────────────────── */
router.get("/:id", async (req, res) => {
  try {
    const p = await Product.findById(req.params.id);
    if (!p) return res.status(404).json({ success: false, error: "Not found" });
    return res.json({ success: true, product: p });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

/* ─────────────────────────────────────────
   PUT /products/:id
───────────────────────────────────────── */
router.put("/:id", async (req, res) => {
  try {
    const p = await Product.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });
    if (!p) return res.status(404).json({ success: false, error: "Not found" });
    return res.json({ success: true, product: p });
  } catch (err) {
    return res.status(400).json({ success: false, error: err.message });
  }
});

/* ─────────────────────────────────────────
   DELETE /products/:id
───────────────────────────────────────── */
router.delete("/:id", async (req, res) => {
  try {
    const p = await Product.findByIdAndDelete(req.params.id);
    if (!p) return res.status(404).json({ success: false, error: "Not found" });
    return res.json({ success: true, message: "Product deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
