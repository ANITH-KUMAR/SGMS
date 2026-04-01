// routes/dashboard.js
const express = require("express");
const router = express.Router();
const Product = require("../models/Product");
const InventoryItem = require("../models/InventoryItem");
const Customer = require("../models/Customer");

/* GET /dashboard */
router.get("/", async (req, res) => {
  try {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();

    /* ── Totals ── */
    const [totalProducts, stockAgg] = await Promise.all([
      Product.countDocuments(),
      InventoryItem.aggregate([
        { $group: { _id: null, total: { $sum: "$quantity" } } },
      ]),
    ]);
    const totalStock = stockAgg[0]?.total || 0;

    /* ── Expiring in 7 days ── */
    const next7 = new Date(now.getTime() + 7 * 86_400_000);
    const expiring = await InventoryItem.countDocuments({
      expiryDate: { $gte: now, $lte: next7 },
      quantity: { $gt: 0 },
    });

    /* ── Low stock (< 5 units) ── */
    const lowStockItems = await InventoryItem.aggregate([
      { $group: { _id: "$productId", quantity: { $sum: "$quantity" } } },
      { $match: { quantity: { $lt: 5 } } },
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
    ]);

    /* ── Revenue analytics ── */
    const customers = await Customer.find().lean();

    let totalRevenue = 0;
    let yearlyRevenue = 0;
    let monthlyRevenue = 0;
    let totalUnitsSold = 0;
    let monthlyUnitsSold = 0;

    for (const c of customers) {
      for (const b of c.bills) {
        const d = new Date(b.createdAt);
        const iY = d.getFullYear() === year;
        const iM = iY && d.getMonth() === month;

        totalRevenue += b.subTotal || 0;
        if (iY) yearlyRevenue += b.subTotal || 0;
        if (iM) monthlyRevenue += b.subTotal || 0;

        for (const item of b.items) {
          const q = item.quantity || 0;
          totalUnitsSold += q;
          if (iM) monthlyUnitsSold += q;
        }
      }
    }

    /* ── Daily sales graph (current month) ── */
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const salesData = [];

    for (let day = 1; day <= daysInMonth; day++) {
      const start = new Date(year, month, day, 0, 0, 0);
      const end = new Date(year, month, day, 23, 59, 59);
      let revenue = 0;

      for (const c of customers) {
        for (const b of c.bills) {
          const d = new Date(b.createdAt);
          if (d >= start && d <= end) revenue += b.subTotal || 0;
        }
      }
      salesData.push({ day, revenue });
    }

    /* ── Top 5 products this month ── */
    const productSales = {};
    for (const c of customers) {
      for (const b of c.bills) {
        const d = new Date(b.createdAt);
        if (d.getFullYear() === year && d.getMonth() === month) {
          for (const item of b.items) {
            const key = item.productName || String(item.productId);
            productSales[key] = (productSales[key] || 0) + (item.quantity || 0);
          }
        }
      }
    }
    const topProducts = Object.entries(productSales)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([name, unitsSold]) => ({ name, unitsSold }));

    return res.json({
      summary: {
        totalProducts,
        totalStock,
        expiring,
        lowStock: lowStockItems.length,
        totalRevenue,
        yearlyRevenue,
        monthlyRevenue,
        totalUnitsSold,
        monthlyUnitsSold,
      },
      salesData,
      lowStockItems,
      topProducts,
      monthName: now.toLocaleString("default", { month: "long" }),
      year,
    });
  } catch (err) {
    console.error("Dashboard error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
