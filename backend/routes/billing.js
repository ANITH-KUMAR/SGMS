// routes/billing.js
const express = require("express");
const mongoose = require("mongoose");
const router = express.Router();
const Customer = require("../models/Customer");
const InventoryItem = require("../models/InventoryItem");
const Product = require("../models/Product");

/* ─────────────────────────────────────────
   HELPER — resolve productId from name/brand
───────────────────────────────────────── */
async function resolveProduct({ productId, productName, brand }) {
  if (productId && mongoose.Types.ObjectId.isValid(productId))
    return Product.findById(productId);
  if (productName) {
    const filter = { name: { $regex: productName.trim(), $options: "i" } };
    if (brand) filter.brand = { $regex: brand.trim(), $options: "i" };
    return Product.findOne(filter);
  }
  return null;
}

/* ─────────────────────────────────────────
   POST /billing/create
   Create a new OPEN bill for a customer
   Body: { customerName, phoneNumber }
───────────────────────────────────────── */
router.post("/create", async (req, res) => {
  try {
    const { customerName, phoneNumber } = req.body;
    if (!customerName || !phoneNumber)
      return res.status(400).json({
        success: false,
        message: "customerName and phoneNumber are required",
      });

    const phone = String(phoneNumber).replace(/\D/g, "");

    // Find or create customer
    let customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer) {
      customer = await Customer.create({
        name: customerName,
        phoneNumber: phone,
        bills: [],
      });
    }

    // Check if customer already has an OPEN bill
    const existing = customer.bills.find((b) => b.status === "OPEN");
    if (existing) {
      return res.json({
        success: true,
        message: "Existing open bill returned",
        bill: existing,
        customerId: customer._id,
      });
    }

    const newBill = {
      billId: new mongoose.Types.ObjectId(),
      status: "OPEN",
      items: [],
      subTotal: 0,
      createdAt: new Date(),
    };

    customer.bills.push(newBill);
    await customer.save();

    // Return the saved bill (last element)
    const savedBill = customer.bills[customer.bills.length - 1];
    return res.status(201).json({
      success: true,
      message: "Bill created",
      bill: savedBill,
      customerId: customer._id,
    });
  } catch (err) {
    console.error("CREATE BILL ERROR:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   POST /billing/add-item
   Add an item to the customer's OPEN bill
   Body: { phoneNumber, productId|productName, brand?, quantity, price? }
   Note: price is optional — falls back to Product.price
───────────────────────────────────────── */
router.post("/add-item", async (req, res) => {
  try {
    const { phoneNumber, productId, productName, brand, quantity, price } =
      req.body;

    if (!phoneNumber || (!productId && !productName) || !quantity)
      return res.status(400).json({
        success: false,
        message: "phoneNumber, product identifier, and quantity are required",
      });

    const phone = String(phoneNumber).replace(/\D/g, "");
    const qty = Number(quantity);
    if (qty <= 0)
      return res
        .status(400)
        .json({ success: false, message: "quantity must be > 0" });

    // Find customer
    const customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer)
      return res
        .status(404)
        .json({
          success: false,
          message: "Customer not found. Create a bill first.",
        });

    // Find open bill
    const billIdx = customer.bills.findIndex((b) => b.status === "OPEN");
    if (billIdx === -1)
      return res
        .status(400)
        .json({
          success: false,
          message: "No open bill found for this customer.",
        });

    // Resolve product
    const product = await resolveProduct({ productId, productName, brand });
    if (!product)
      return res
        .status(404)
        .json({
          success: false,
          message: `Product not found: ${productName || productId}`,
        });

    // Use passed price or fall back to product's selling price
    const unitPrice = price != null ? Number(price) : product.price;

    // Check available stock
    const stockAgg = await InventoryItem.aggregate([
      { $match: { productId: product._id, quantity: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: "$quantity" } } },
    ]);
    const available = stockAgg[0]?.total || 0;
    if (available < qty)
      return res.status(400).json({
        success: false,
        message: `Insufficient stock for ${product.name}. Available: ${available}, requested: ${qty}`,
      });

    const total = unitPrice * qty;

    // Check if product already in bill — update or push
    const bill = customer.bills[billIdx];
    const existingItemIdx = bill.items.findIndex(
      (i) => i.productId?.toString() === product._id.toString(),
    );

    if (existingItemIdx !== -1) {
      // Update existing line
      bill.items[existingItemIdx].quantity += qty;
      bill.items[existingItemIdx].total += total;
    } else {
      bill.items.push({
        productId: product._id,
        productName: product.name,
        brand: product.brand || "",
        quantity: qty,
        price: unitPrice,
        total,
      });
    }

    // Recalculate subTotal
    bill.subTotal = bill.items.reduce((sum, i) => sum + i.total, 0);

    // Mark modified (nested array)
    customer.markModified("bills");
    await customer.save();

    return res.json({
      success: true,
      message: `Added ${qty}x ${product.name} to bill`,
      bill: customer.bills[billIdx],
    });
  } catch (err) {
    console.error("ADD ITEM ERROR:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   POST /billing/close
   Close the OPEN bill — deduct stock (FIFO)
   Body: { phoneNumber }
───────────────────────────────────────── */
router.post("/close", async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    if (!phoneNumber)
      return res
        .status(400)
        .json({ success: false, message: "phoneNumber is required" });

    const phone = String(phoneNumber).replace(/\D/g, "");
    const customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer)
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });

    const billIdx = customer.bills.findIndex((b) => b.status === "OPEN");
    if (billIdx === -1)
      return res
        .status(400)
        .json({ success: false, message: "No open bill to close" });

    const bill = customer.bills[billIdx];
    if (!bill.items.length)
      return res
        .status(400)
        .json({
          success: false,
          message: "Bill is empty — add items before closing",
        });

    // FIFO stock deduction for each item
    for (const item of bill.items) {
      let remaining = item.quantity;
      const batches = await InventoryItem.find({
        productId: item.productId,
        quantity: { $gt: 0 },
      }).sort({ expiryDate: 1 }); // earliest expiry first

      for (const batch of batches) {
        if (remaining <= 0) break;
        const deduct = Math.min(batch.quantity, remaining);
        batch.quantity -= deduct;
        remaining -= deduct;
        await batch.save();
      }

      if (remaining > 0) {
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for ${item.productName} during close. Bill NOT closed.`,
        });
      }
    }

    // Mark closed
    bill.status = "CLOSED";
    bill.closedAt = new Date();
    // Recompute final subTotal
    bill.subTotal = bill.items.reduce((sum, i) => sum + i.total, 0);

    customer.markModified("bills");
    await customer.save();

    return res.json({
      success: true,
      message: "Bill closed successfully",
      bill: customer.bills[billIdx],
    });
  } catch (err) {
    console.error("CLOSE BILL ERROR:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /billing/open/:phone
   Get the current OPEN bill for a customer
───────────────────────────────────────── */
router.get("/open/:phone", async (req, res) => {
  try {
    const phone = String(req.params.phone).replace(/\D/g, "");
    const customer = await Customer.findOne({ phoneNumber: phone }).lean();
    if (!customer)
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });

    const openBill = customer.bills.find((b) => b.status === "OPEN");
    if (!openBill)
      return res
        .status(404)
        .json({ success: false, message: "No open bill for this customer" });

    return res.json({
      success: true,
      bill: openBill,
      customer: { name: customer.name, phoneNumber: customer.phoneNumber },
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   POST /billing/save   (legacy — immediate close)
   Body: { customerName, phoneNumber, items[] }
───────────────────────────────────────── */
router.post("/save", async (req, res) => {
  try {
    const { customerName, phoneNumber, items } = req.body;

    if (!customerName || !phoneNumber || !items?.length)
      return res.status(400).json({
        success: false,
        message: "customerName, phoneNumber and items[] are required",
      });

    const phone = String(phoneNumber).replace(/\D/g, "");

    let customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer) {
      customer = await Customer.create({
        name: customerName,
        phoneNumber: phone,
        bills: [],
      });
    }

    let subTotal = 0;
    const processedItems = [];

    for (const item of items) {
      const qty = Number(item.quantity);
      if (!item.productId || !qty || qty <= 0)
        return res.status(400).json({
          success: false,
          message: `Invalid product data: ${item.productName || item.productId}`,
        });

      let remaining = qty;
      const batches = await InventoryItem.find({
        productId: item.productId,
        quantity: { $gt: 0 },
      }).sort({ expiryDate: 1 });

      for (const batch of batches) {
        if (remaining <= 0) break;
        const deduct = Math.min(batch.quantity, remaining);
        batch.quantity -= deduct;
        remaining -= deduct;
        await batch.save();
      }

      if (remaining > 0)
        return res.status(400).json({
          success: false,
          message: `Insufficient stock for: ${item.productName || item.productId}`,
        });

      const price = Number(item.price) || 0;
      const total = price * qty;
      subTotal += total;

      processedItems.push({
        productId: item.productId,
        productName: item.productName || item.name || "",
        brand: item.brand || "",
        quantity: qty,
        price,
        total,
      });
    }

    const newBill = {
      billId: new mongoose.Types.ObjectId(),
      status: "CLOSED",
      items: processedItems,
      subTotal,
      createdAt: new Date(),
      closedAt: new Date(),
    };

    customer.bills.push(newBill);
    await customer.save();

    return res.json({ success: true, message: "Bill saved", bill: newBill });
  } catch (err) {
    console.error("SAVE BILL ERROR:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /billing/history
───────────────────────────────────────── */
router.get("/history", async (req, res) => {
  try {
    const customers = await Customer.find().lean();
    const allBills = [];

    for (const c of customers) {
      for (const b of c.bills) {
        allBills.push({
          customerName: c.name,
          phoneNumber: c.phoneNumber,
          ...b,
        });
      }
    }

    allBills.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return res.json({ success: true, count: allBills.length, bills: allBills });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /billing/history/clear
router.delete("/history/clear", async (req, res) => {
  try {
    await Customer.updateMany({}, { $set: { bills: [] } });
    return res.json({ success: true, message: "All billing history cleared" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /billing/history/:phone/:billId
router.delete("/history/:phone/:billId", async (req, res) => {
  try {
    const { phone, billId } = req.params;
    const customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer)
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });

    customer.bills = customer.bills.filter(
      (b) => b.billId.toString() !== billId,
    );
    await customer.save();
    return res.json({ success: true, message: "Bill deleted" });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ─────────────────────────────────────────
   GET /billing/customer/:phone
───────────────────────────────────────── */
router.get("/customer/:phone", async (req, res) => {
  try {
    const customer = await Customer.findOne({
      phoneNumber: req.params.phone,
    }).lean();
    if (!customer)
      return res
        .status(404)
        .json({ success: false, message: "Customer not found" });
    return res.json({ success: true, customer });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
