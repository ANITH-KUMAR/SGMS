// routes/voiceQuery.js
const express = require("express");
const router = express.Router();
const OpenAI = require("openai");
const mongoose = require("mongoose");

const Product = require("../models/Product");
const InventoryItem = require("../models/InventoryItem");
const Customer = require("../models/Customer");

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });

/* ══════════════════════════════════════════════════════════════
   TEMP-ID HELPERS
   ══════════════════════════════════════════════════════════════ */
async function getUsedTempIds() {
  const customers = await Customer.find({ "bills.status": "OPEN" }).lean();
  const used = new Set();
  for (const c of customers)
    for (const b of c.bills)
      if (b.status === "OPEN" && b.tempId > 0) used.add(b.tempId);
  return used;
}

function nextTempId(usedSet) {
  let id = 1;
  while (usedSet.has(id)) id++;
  return id;
}

/* ══════════════════════════════════════════════════════════════
   VOICE PRE-PROCESSOR
   Cleans up common mic/speech-to-text artifacts before sending
   to GPT so GPT gets the cleanest possible input.
   ══════════════════════════════════════════════════════════════ */
function preprocessTranscript(raw) {
  let t = raw.trim();

  // Normalize word-numbers to digits
  const wordNums = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
    hundred: 100,
  };
  t = t.replace(
    /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b/gi,
    (m) => wordNums[m.toLowerCase()] ?? m,
  );

  // Strip currency noise
  t = t.replace(/\brs\.?\b|\brupees?\b|\binr\b/gi, "").trim();

  // Normalize expiry keywords
  t = t.replace(/\bexpiry\s+date\b/gi, "expiry");
  t = t.replace(/\bexpires?\s+on\b/gi, "expiry");
  t = t.replace(/\bexpiration\b/gi, "expiry");

  // Common mic mishears
  t = t.replace(/\bbland\b/gi, "brand");

  // Normalize cost/price phrasing
  t = t.replace(/\bcosting\b/gi, "cost");
  t = t.replace(/\bpriced?\s+at\b/gi, "price");
  t = t.replace(/\bselling\s+price\b/gi, "price");
  t = t.replace(/\bpurchase\s+(?:price|cost)\b/gi, "cost");

  // Normalize date patterns: "26 06 2026" / "26-06-26" / "26/06/2026" → DD-MM-YYYY
  t = t.replace(
    /\b(\d{1,2})[\s\-\/](\d{1,2})[\s\-\/](\d{2,4})\b/g,
    (_, d, m, y) => {
      const year = y.length === 2 ? `20${y}` : y;
      return `${d.padStart(2, "0")}-${m.padStart(2, "0")}-${year}`;
    },
  );

  // Handle decimal quantities like "0.25" or "half" → "0.5"
  t = t.replace(/\bhalf\b/gi, "0.5");
  t = t.replace(/\bquarter\b/gi, "0.25");
  t = t.replace(/\bthree quarters?\b/gi, "0.75");

  // Normalize compact unit usage: "50kg" -> "50 kg"
  t = t.replace(/(\d+\.?\d*)\s*(kg|kgs?|kilogram|kilograms)\b/gi, "$1 kg");

  // Collapse extra spaces
  t = t.replace(/\s{2,}/g, " ").trim();
  return t;
}

function detectUnitFromTranscript(transcript, existingUnit) {
  if (existingUnit) {
    const normalized = String(existingUnit).toLowerCase();
    if (normalized === "kg" || normalized === "kilogram" || normalized === "kilograms") return "kg";
    return "unit";
  }

  const normalizedTranscript = String(transcript || "").toLowerCase();

  if (/\b(?:kg|kgs?|kilogram|kilograms)\b/i.test(normalizedTranscript)) return "kg";
  if (/\d+\.?\d*\s*(?:kg|kgs?|kilogram|kilograms)\b/i.test(normalizedTranscript)) return "kg";

  return "unit";
}

/* ══════════════════════════════════════════════════════════════
   SYSTEM PROMPT
   ══════════════════════════════════════════════════════════════ */
function buildSchema() {
  const today = new Date();
  const todayISO = today.toISOString();
  const currentYear = today.getFullYear();

  return `
You are a voice command parser and MongoDB operation generator for SGMS — a grocery shop management system.
The owner speaks commands in a mix of English and regional words. Your job is to extract intent and entities from messy, imperfect speech and return a perfectly structured JSON operation.

TODAY: ${todayISO}
CURRENT YEAR: ${currentYear}

══════════════════════════════════════
GOLDEN RULES — READ FIRST
══════════════════════════════════════
1. NEVER return { "error": ... } unless the input has ZERO recognisable intent.
2. If a field is missing or unclear, use a sensible default or null — do NOT error.
3. Dates: accept ANY of these formats and convert to ISO string (YYYY-MM-DDT00:00:00.000Z):
   • DD-MM-YYYY  e.g. 26-06-2026
   • DD MM YYYY  e.g. 26 06 2026
   • DD/MM/YYYY  e.g. 26/06/2026
   • YYYY-MM-DD  e.g. 2026-06-26
   • Month name  e.g. "june 2026" → 2026-06-30T00:00:00.000Z
   • 2-digit year: "26" → 20XX using current year context
   • If date parts are clearly invalid (month > 12), swap DD and MM and try again.
   • If only a year is given, default to last day of that year.
   • If date is completely garbled or impossible, set expiryDate to null — do NOT error.
4. Numbers: convert any remaining word-numbers (e.g. "a dozen" → 12). Quantities are in kg and can be decimal (e.g. "0.25" → 0.25, "half" → 0.5). If the transcript contains a decimal like "0.25", set quantity to 0.25 exactly.
5. Product names: preserve as spoken — do not correct spelling.
6. Brand: if user says "brand X" or "X brand", set brand = "X". If not mentioned, set null.
7. Unit: All quantities are in kg by default. Assume unit = "kg" unless specified otherwise.
8. Phone numbers: strip spaces and dashes, keep digits only.
8. Return ONLY valid JSON — no markdown, no code fences, no explanation, no comments.

══════════════════════════════════════
COLLECTIONS (schema reference)
══════════════════════════════════════
products       : _id, name, brand, price, cost, category, sku, unit
inventoryitems : _id, productId, batchNo, quantity, purchaseDate, expiryDate, location, lastUpdated
customers      : _id, name, phoneNumber, bills[]
  bills[]      : billId, tempId (1/2/3 while OPEN, -1 when CLOSED), status, items[], subTotal, createdAt, closedAt

══════════════════════════════════════
SPECIAL OPERATIONS
══════════════════════════════════════

── add_stock ──────────────────────────────────────────────────
Triggers: "add", "restock", "received", "stock up", "got", "purchased"
Required: productName, quantity (in kg)
Optional: brand, price (per kg), cost (per kg), batchNo, purchaseDate, expiryDate, location
Defaults: quantity=1 if not stated, price/cost/expiryDate=null if not stated, unit="kg"

Example voice input → JSON:
  "add 50 floor brand Nestle cost 100 price 200 expiry 26-06-2026"
  →
  {
    "operation"   : "add_stock",
    "productName" : "floor",
    "brand"       : "Nestle",
    "quantity"    : 50,
    "cost"        : 100,
    "price"       : 200,
    "expiryDate"  : "2026-06-26T00:00:00.000Z",
    "batchNo"     : null,
    "purchaseDate": null,
    "location"    : null,
    "description" : "Add 50kg floor (Nestle), cost 100/kg, price 200/kg, expiry 26-Jun-2026"
  }

── create_bill ────────────────────────────────────────────────
Triggers: "create bill", "generate bill", "new bill", "open bill", "bill for"
Required: customerName, phoneNumber

{
  "operation"   : "create_bill",
  "customerName": "Ravi",
  "phoneNumber" : "9876543210",
  "description" : "Create bill for Ravi"
}

── add_to_bill ────────────────────────────────────────────────
Triggers: "add to bill", "put in bill", "add [product] [qty]"
Identify bill by tempId (preferred) or phoneNumber.
Required: productName, quantity (in kg)
Optional: brand, price (per kg, overrides product price)

Example voice input → JSON:
  "add 0.25 kg floor to bill 1"
  →
  {
    "operation"  : "add_to_bill",
    "tempId"     : 1,
    "phoneNumber": null,
    "productName": "floor",
    "brand"      : null,
    "quantity"   : 0.25,
    "price"      : null,
    "description": "Add 0.25kg floor to bill 1"
  }

── close_bill ─────────────────────────────────────────────────
Triggers: "close bill", "finish bill", "done", "end bill", "save bill"
Identify by tempId or phoneNumber.

{
  "operation"  : "close_bill",
  "tempId"     : 1,
  "phoneNumber": null,
  "description": "Close bill 1"
}

── stock_left ─────────────────────────────────────────────────
Triggers: "how many", "stock left", "quantity left", "remaining"
Required: productName, optional brand

{
  "operation"  : "stock_left",
  "productName": "Maggi",
  "brand"      : null,
  "description": "How many Maggi are left in stock"
}

══════════════════════════════════════
GENERIC MONGO OPERATIONS (need "collection" field)
══════════════════════════════════════

find:         { "collection":"products", "operation":"find", "filter":{}, "sort":{}, "limit":50, "description":"..." }
aggregate:    { "collection":"inventoryitems", "operation":"aggregate", "pipeline":[], "description":"..." }
updateOne:    { "collection":"products", "operation":"updateOne", "filter":{"name":{"$regex":"maggi","$options":"i"}}, "update":{"$set":{"price":25}}, "description":"..." }
countDocuments: { "collection":"products", "operation":"countDocuments", "filter":{}, "description":"..." }

Common patterns:
- "how many Maggi left"   → aggregate inventoryitems, match product name, $sum quantity
- "show low stock"        → aggregate inventoryitems group by productId, match qty < 5, lookup products
- "expiring items"        → find inventoryitems where expiryDate within 7 days
- "total revenue"         → aggregate customers, unwind bills, match CLOSED, group sum subTotal
- "all bills today"       → aggregate customers, unwind bills, match status CLOSED and closedAt >= ${todayISO.split('T')[0]}T00:00:00.000Z and closedAt < ${new Date(today.getTime() + 24*60*60*1000).toISOString().split('T')[0]}T00:00:00.000Z, project { customerName: "$name", phoneNumber: "$phoneNumber", billId: "$bills.billId", tempId: "$bills.tempId", subTotal: "$bills.subTotal", itemCount: { $size: "$bills.items" }, createdAt: "$bills.createdAt", closedAt: "$bills.closedAt" }
- "today revenue"         → aggregate customers, unwind bills, match status CLOSED and closedAt >= ${todayISO.split('T')[0]}T00:00:00.000Z and closedAt < ${new Date(today.getTime() + 24*60*60*1000).toISOString().split('T')[0]}T00:00:00.000Z, group sum subTotal
- "show all products"     → find products, filter {}
- "update Maggi price 30" → updateOne products, filter { name: { $regex: "Maggi", $options: "i" } }, update { $set: { price: 30 } } (Do not filter by current price — update all matching products)
NEVER hardcode ObjectIds — always use $regex + $options i for name matching.
`.trim();
}

/* ══════════════════════════════════════════════════════════════
   BATCH NUMBER GENERATOR
   ══════════════════════════════════════════════════════════════ */
function genBatch(name) {
  const pad = (n) => String(n).padStart(2, "0");
  const d = new Date();
  const slug = (name || "BATCH")
    .replace(/\s+/g, "-")
    .toUpperCase()
    .slice(0, 12);
  return `${slug}-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

/* ══════════════════════════════════════════════════════════════
   HANDLER: add_stock
   ══════════════════════════════════════════════════════════════ */
async function handleAddStock(q) {
  const {
    productName,
    brand,
    price,
    cost,
    quantity,
    unit: suppliedUnit,
    batchNo,
    purchaseDate,
    expiryDate,
    location,
  } = q;

  const unit = (suppliedUnit && String(suppliedUnit).toLowerCase() === "kg") ? "kg" : "unit";

  if (!productName) throw new Error("productName is required for add_stock");
  if (!quantity || Number(quantity) <= 0)
    throw new Error("quantity must be > 0 for add_stock");

  // Anchored regex prevents "kit" matching "kites", etc.
  const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const namePattern = new RegExp(
    "^" + escapeRegex(productName.trim()) + "$",
    "i",
  );
  const productFilter = { name: namePattern };
  // Only include brand in filter when explicitly provided — prevents creating
  // duplicate products like "Maggi" and "Maggi (Nestle)" as separate entries
  if (brand && brand.trim()) {
    productFilter.brand = new RegExp(
      "^" + escapeRegex(brand.trim()) + "$",
      "i",
    );
  }

  let product = await Product.findOne(productFilter);
  console.log(
    `[VQ] Product lookup → ${product ? "FOUND: " + product.name + " (" + product._id + ")" : "NOT FOUND — will create"}`,
  );

  if (!product) {
    // findOneAndUpdate with upsert avoids race-condition double-creates
    product = await Product.findOneAndUpdate(
      productFilter,
      {
        $setOnInsert: {
          name: productName.trim(),
          brand: brand && brand.trim() ? brand.trim() : undefined,
          price: price != null ? Number(price) : 0,
          cost: cost != null ? Number(cost) : 0,
          unit,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
    console.log(
      `[VQ] Created/upserted product: ${product.name} (${product._id})`,
    );
  } else {
    const updates = {};
    if (price != null) updates.price = Number(price);
    if (cost != null) updates.cost = Number(cost);
    if (product.unit !== unit) updates.unit = unit;
    if (Object.keys(updates).length)
      product = await Product.findByIdAndUpdate(product._id, updates, {
        new: true,
      });
    console.log(
      `[VQ] Reusing existing product: ${product.name} (${product._id})`,
    );
  }

  const batch = await InventoryItem.create({
    productId: product._id,
    batchNo: batchNo || genBatch(product.name),
    quantity: Number(quantity),
    purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(),
    expiryDate: expiryDate ? new Date(expiryDate) : null,
    location: location || null,
    lastUpdated: new Date(),
  });

  console.log(`[VQ] Batch: ${batch.batchNo} qty=${batch.quantity}`);

  return {
    results: [{ product, batch }],
    message: `✅ Added ${quantity}${unit} of "${product.name}"${brand ? ` (${brand})` : ""}. Price: ₹${product.price}/${unit}, Cost: ₹${product.cost}/${unit}. Batch: ${batch.batchNo}${batch.expiryDate ? `, Expiry: ${new Date(batch.expiryDate).toDateString()}` : ""}.`,
  };
}

/* ══════════════════════════════════════════════════════════════
   HANDLER: create_bill
   ══════════════════════════════════════════════════════════════ */
async function handleCreateBill(q) {
  const { customerName, phoneNumber } = q;
  if (!customerName || !phoneNumber)
    throw new Error(
      "customerName and phoneNumber are required for create_bill",
    );

  const phone = String(phoneNumber).replace(/\D/g, "");
  let customer = await Customer.findOne({ phoneNumber: phone });
  if (!customer)
    customer = await Customer.create({
      name: customerName,
      phoneNumber: phone,
      bills: [],
    });

  const existing = customer.bills.find((b) => b.status === "OPEN");
  if (existing) {
    return {
      results: [
        { ...(existing.toObject?.() ?? existing), customerName: customer.name },
      ],
      message: `${customer.name} already has open bill #${existing.tempId}. Total so far: ₹${existing.subTotal}.`,
      phoneNumber: phone,
    };
  }

  const used = await getUsedTempIds();
  const tempId = nextTempId(used);
  const newBill = {
    billId: new mongoose.Types.ObjectId(),
    tempId,
    status: "OPEN",
    items: [],
    subTotal: 0,
    createdAt: new Date(),
  };
  customer.bills.push(newBill);
  await customer.save();

  const saved = customer.bills[customer.bills.length - 1];
  console.log(`[VQ] Created bill #${tempId} for ${customer.name} (${phone})`);

  return {
    results: [
      { ...(saved.toObject?.() ?? saved), customerName: customer.name },
    ],
    message: `✅ Bill #${tempId} created for ${customer.name} (${phone}). Add items and say "close bill ${tempId}" when done.`,
    phoneNumber: phone,
    tempId,
  };
}

/* ══════════════════════════════════════════════════════════════
   HANDLER: add_to_bill
   ══════════════════════════════════════════════════════════════ */
async function handleAddToBill(q) {
  let { tempId, phoneNumber, productName, brand, quantity, price, unit: suppliedUnit } = q;
  if (!productName) throw new Error("productName is required for add_to_bill");
  quantity = Number(quantity) || 1;
  const unit = suppliedUnit && String(suppliedUnit).toLowerCase() === "kg" ? "kg" : "unit";
  console.log(`[VQ] Parsed quantity: ${quantity}, type: ${typeof quantity}, original: ${q.quantity}`);

  let customer = null,
    bill = null;

  if (tempId) {
    const all = await Customer.find({ "bills.status": "OPEN" });
    for (const c of all) {
      const b = c.bills.find(
        (b) => b.status === "OPEN" && b.tempId === Number(tempId),
      );
      if (b) {
        customer = c;
        bill = b;
        break;
      }
    }
    if (!bill) throw new Error(`No open bill with table/tempId ${tempId}`);
  } else if (phoneNumber) {
    const phone = String(phoneNumber).replace(/\D/g, "");
    customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer) throw new Error(`Customer not found: ${phone}`);
    bill = customer.bills.find((b) => b.status === "OPEN");
    if (!bill) throw new Error(`No open bill for ${phone}. Create one first.`);
  } else {
    const all = await Customer.find({ "bills.status": "OPEN" });
    const openBills = [];
    for (const c of all)
      for (const b of c.bills)
        if (b.status === "OPEN") openBills.push({ customer: c, bill: b });
    if (openBills.length === 0)
      throw new Error("No active bill. Say 'create bill' first.");
    if (openBills.length > 1)
      throw new Error(
        `Multiple open bills (tables: ${openBills.map((x) => x.bill.tempId).join(", ")}). Specify table number.`,
      );
    customer = openBills[0].customer;
    bill = openBills[0].bill;
  }

  const productFilter = { name: { $regex: productName.trim(), $options: "i" } };
  if (brand) productFilter.brand = { $regex: brand.trim(), $options: "i" };
  const product = await Product.findOne(productFilter);
  if (!product) throw new Error(`Product not found: ${productName}`);

  const unitEffective = product.unit ? product.unit.toLowerCase() : unit;
  const unitPrice = price != null ? Number(price) : product.price;

  // ── Stock availability check (do NOT deduct yet — deduction happens at close) ──
  const stockAgg = await InventoryItem.aggregate([
    { $match: { productId: product._id, quantity: { $gt: 0 } } },
    { $group: { _id: null, total: { $sum: "$quantity" } } },
  ]);
  const available = stockAgg[0]?.total || 0;
  if (available < quantity)
    throw new Error(
      `Insufficient stock for ${product.name}. Available: ${available}, requested: ${quantity}`,
    );

  const lineTotal = unitPrice * quantity;

  // Merge if same product already on bill
  const existingIdx = bill.items.findIndex(
    (i) => i.productId?.toString() === product._id.toString(),
  );
  if (existingIdx !== -1) {
    bill.items[existingIdx].quantity += quantity;
    bill.items[existingIdx].total += lineTotal;
  } else {
    bill.items.push({
      productId: product._id,
      productName: product.name,
      brand: product.brand || "",
      quantity,
      unit: unitEffective,
      price: unitPrice,
      total: lineTotal,
    });
  }
  bill.subTotal = bill.items.reduce((s, i) => s + i.total, 0);
  await customer.save();

  console.log(
    `[VQ] Added ${quantity}x ${product.name} to bill #${bill.tempId}`,
  );

  return {
    results: [
      {
        item: {
          productName: product.name,
          quantity,
          unit: unitEffective,
          price: unitPrice,
          total: lineTotal,
        },
        bill,
      },
    ],
    message: `✅ Added ${quantity}${unitEffective} ${product.name} (₹${unitPrice}/${unitEffective}) to bill #${bill.tempId}. Line total: ₹${lineTotal}. Running total: ₹${bill.subTotal}.`,
    phoneNumber: customer.phoneNumber,
    tempId: bill.tempId,
  };
}

/* ══════════════════════════════════════════════════════════════
   HELPER: Deduct stock from inventory batches when bill is closed
   ══════════════════════════════════════════════════════════════ */
async function deductInventoryForItem(productId, quantity) {
  let remaining = Number(quantity);
  console.log(`[VQ] Deducting total ${remaining}kg from product ${productId}`);
  if (remaining <= 0) return;

  const batches = await InventoryItem.find({
    productId,
    quantity: { $gt: 0 },
  }).sort({ expiryDate: 1, purchaseDate: 1, _id: 1 });

  for (const batch of batches) {
    if (remaining <= 0) break;

    const deduct = Math.min(batch.quantity, remaining);
    console.log(`[VQ] Deducting ${deduct}kg from batch ${batch._id} (had ${batch.quantity}kg)`);
    batch.quantity -= deduct;
    batch.lastUpdated = new Date();
    remaining -= deduct;
    await batch.save();
  }

  if (remaining > 0) {
    throw new Error(
      `Stock inconsistency: cannot deduct ${quantity} of product ${productId}. Short by ${remaining}`,
    );
  }
}

async function handleStockLeft(q) {
  const { productName, brand } = q;
  if (!productName) throw new Error("productName is required for stock_left");

  const product = await Product.findOne({
    name: { $regex: productName.trim(), $options: "i" },
    ...(brand ? { brand: { $regex: brand.trim(), $options: "i" } } : {}),
  });
  if (!product) throw new Error(`Product not found: ${productName}`);

  const stockAgg = await InventoryItem.aggregate([
    { $match: { productId: product._id, quantity: { $gt: 0 } } },
    { $group: { _id: null, total: { $sum: "$quantity" } } },
  ]);

  const total = stockAgg[0]?.total || 0;
  const unit = product.unit ? product.unit.toLowerCase() : "unit";
  return {
    results: [{ product: product.name, brand: product.brand, total, unit }],
    message: `📦 ${total}${unit} of ${product.name}${brand ? ` (${brand})` : ""} left in inventory.`,
  };
}


/* ══════════════════════════════════════════════════════════════
   HANDLER: close_bill
   ══════════════════════════════════════════════════════════════ */
async function handleCloseBill(q) {
  let { tempId, phoneNumber } = q;
  let customer = null,
    bill = null;

  if (tempId) {
    const all = await Customer.find({ "bills.status": "OPEN" });
    for (const c of all) {
      const b = c.bills.find(
        (b) => b.status === "OPEN" && b.tempId === Number(tempId),
      );
      if (b) {
        customer = c;
        bill = b;
        break;
      }
    }
    if (!bill) throw new Error(`No open bill with table/tempId ${tempId}`);
  } else if (phoneNumber) {
    const phone = String(phoneNumber).replace(/\D/g, "");
    customer = await Customer.findOne({ phoneNumber: phone });
    if (!customer) throw new Error(`Customer not found: ${phone}`);
    bill = customer.bills.find((b) => b.status === "OPEN");
    if (!bill) throw new Error(`No open bill for ${phone}`);
  } else {
    const all = await Customer.find({ "bills.status": "OPEN" });
    const openBills = [];
    for (const c of all)
      for (const b of c.bills)
        if (b.status === "OPEN") openBills.push({ customer: c, bill: b });
    if (openBills.length === 0) throw new Error("No active bill to close.");
    if (openBills.length > 1)
      throw new Error(
        `Multiple open bills (tables: ${openBills.map((x) => x.bill.tempId).join(", ")}). Specify table number.`,
      );
    customer = openBills[0].customer;
    bill = openBills[0].bill;
  }

  const closedTempId = bill.tempId;

  // Deduct stock from inventory batches for each item in bill
  for (const item of bill.items || []) {
    if (!item.productId || !item.quantity) continue;
    await deductInventoryForItem(item.productId, item.quantity);
  }

  bill.status = "CLOSED";
  bill.closedAt = new Date();
  bill.tempId = -1;
  await customer.save();

  console.log(
    `[VQ] Closed bill #${closedTempId} for ${customer.name}. Total: ₹${bill.subTotal}`,
  );

  return {
    results: [
      { bill, customerName: customer.name, phoneNumber: customer.phoneNumber },
    ],
    message: `✅ Bill #${closedTempId} for ${customer.name} closed. Total: ₹${bill.subTotal}. Table ${closedTempId} is now free.`,
    phoneNumber: customer.phoneNumber,
  };
}

/* ══════════════════════════════════════════════════════════════
   PLACEHOLDER RESOLVER
   ══════════════════════════════════════════════════════════════ */
async function resolvePlaceholders(obj) {
  if (Array.isArray(obj)) return Promise.all(obj.map(resolvePlaceholders));

  // Preserve BSON ObjectIds and non-plain objects as-is, to avoid turning
  // them into empty object `{}` when traversing.
  if (
    obj &&
    typeof obj === "object" &&
    !(obj instanceof mongoose.Types.ObjectId) &&
    obj.constructor &&
    obj.constructor.name !== "Object" &&
    obj.constructor.name !== "ObjectID"
  ) {
    return obj;
  }

  if (obj && typeof obj === "object") {
    if ("__productName__" in obj) {
      const products = await Product.find({
        name: { $regex: obj.__productName__.trim(), $options: "i" },
      })
        .select("_id")
        .lean();
      if (!products.length) return { $in: [] };
      const ids = products.map((p) => p._id);
      return ids.length === 1 ? ids[0] : { $in: ids };
    }

    // Support queries that say productId with regex against product name
    if (
      "productId" in obj &&
      obj.productId &&
      typeof obj.productId === "object" &&
      ("$regex" in obj.productId || obj.productId instanceof RegExp)
    ) {
      let nameFilter;
      if (obj.productId instanceof RegExp) {
        nameFilter = obj.productId;
      } else {
        nameFilter = {
          $regex: obj.productId.$regex || obj.productId.regex || "",
          ...(obj.productId.$options ? { $options: obj.productId.$options } : {}),
        };
      }

      const products = await Product.find({ name: nameFilter })
        .select("_id")
        .lean();
      const ids = products.map((p) => p._id);
      if (!ids.length) obj.productId = { $in: [] };
      else if (ids.length === 1) obj.productId = ids[0];
      else obj.productId = { $in: ids };
    }

    const out = {};
    for (const [k, v] of Object.entries(obj))
      out[k] = await resolvePlaceholders(v);
    return out;
  }

  return obj;
}

/* ══════════════════════════════════════════════════════════════
   GENERIC MONGO EXECUTOR
   ══════════════════════════════════════════════════════════════ */
async function executeQuery(q) {
  const modelMap = {
    products: Product,
    inventoryitems: InventoryItem,
    customers: Customer,
  };
  const Model = modelMap[q.collection?.toLowerCase()];
  if (!Model) throw new Error(`Unknown collection: "${q.collection}"`);

  switch (q.operation) {
    case "find": {
      let cur = Model.find(q.filter || {});
      if (q.projection) cur = cur.select(q.projection);
      if (q.sort) cur = cur.sort(q.sort);
      cur = cur.limit(Math.min(q.limit || 50, 200));
      return { results: await cur.lean() };
    }
    case "findOne":
      return {
        results: [await Model.findOne(q.filter || {}).lean()].filter(Boolean),
      };
    case "insertOne":
      return { results: [await Model.create(q.document || {})], inserted: 1 };
    case "updateOne": {
      const r = await Model.updateOne(q.filter || {}, q.update || {});
      return {
        results: [],
        matched: r.matchedCount,
        modified: r.modifiedCount,
      };
    }
    case "deleteOne": {
      const r = await Model.deleteOne(q.filter || {});
      return { results: [], deleted: r.deletedCount };
    }
    case "aggregate":
      // Convert ISO date strings to Date objects in $match stages for proper comparison
      q.pipeline = q.pipeline.map(stage => {
        if (stage.$match) {
          const convertDates = (obj) => {
            for (const key in obj) {
              if (typeof obj[key] === 'object' && obj[key] !== null) {
                if ('$gte' in obj[key] || '$lt' in obj[key] || '$gt' in obj[key] || '$lte' in obj[key]) {
                  for (const op of ['$gte', '$gt', '$lt', '$lte']) {
                    if (obj[key][op] && typeof obj[key][op] === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(obj[key][op])) {
                      obj[key][op] = new Date(obj[key][op]);
                    }
                  }
                } else {
                  convertDates(obj[key]);
                }
              }
            }
          };
          convertDates(stage.$match);
        }
        return stage;
      });
      return { results: await Model.aggregate(q.pipeline) };
    case "countDocuments":
      return {
        results: [{ count: await Model.countDocuments(q.filter || {}) }],
      };
    default:
      throw new Error(`Unsupported operation: "${q.operation}"`);
  }
}

/* ══════════════════════════════════════════════════════════════
   GET /voice/active-bills
   ══════════════════════════════════════════════════════════════ */
router.get("/active-bills", async (req, res) => {
  try {
    const customers = await Customer.find({ "bills.status": "OPEN" }).lean();
    const activeBills = [];
    for (const c of customers)
      for (const b of c.bills)
        if (b.status === "OPEN")
          activeBills.push({
            tempId: b.tempId,
            billId: b.billId,
            customerName: c.name,
            phoneNumber: c.phoneNumber,
            subTotal: b.subTotal,
            itemCount: b.items.length,
            createdAt: b.createdAt,
            items: b.items,
          });
    activeBills.sort((a, b) => a.tempId - b.tempId);
    return res.json({ success: true, count: activeBills.length, activeBills });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════════
   GET /voice/active-bill  (legacy)
   ══════════════════════════════════════════════════════════════ */
router.get("/active-bill", async (req, res) => {
  try {
    const customers = await Customer.find({ "bills.status": "OPEN" }).lean();
    if (!customers.length)
      return res.json({
        success: true,
        activeBill: null,
        message: "No active bill",
      });
    let latest = null,
      latestCustomer = null;
    for (const c of customers)
      for (const b of c.bills)
        if (
          b.status === "OPEN" &&
          (!latest || new Date(b.createdAt) > new Date(latest.createdAt))
        ) {
          latest = b;
          latestCustomer = c;
        }
    return res.json({
      success: true,
      activeBill: latest,
      customer: latestCustomer
        ? { name: latestCustomer.name, phoneNumber: latestCustomer.phoneNumber }
        : null,
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════════
   POST /voice/query
   ══════════════════════════════════════════════════════════════ */
router.post("/query", async (req, res) => {
  try {
    const { transcript } = req.body || {};
    if (!transcript?.trim())
      return res
        .status(400)
        .json({ success: false, message: "transcript is required" });

    // 1. Pre-process
    const cleaned = preprocessTranscript(transcript);
    console.log(`[VQ] Raw     : "${transcript}"`);
    console.log(`[VQ] Cleaned : "${cleaned}"`);

    // 2. Ask GPT
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        { role: "system", content: buildSchema() },
        { role: "user", content: cleaned },
      ],
    });

    const raw = completion.choices[0]?.message?.content || "";
    console.log("[VQ] GPT raw:", raw);

    // 3. Parse JSON
    let queryObj;
    try {
      const clean = raw
        .replace(/```json|```/g, "")
        .replace(/\/\/[^\n]*/g, "")
        .trim();
      queryObj = JSON.parse(clean);
    } catch {
      return res.json({
        success: false,
        message: "Could not parse AI response. Please rephrase.",
        raw,
      });
    }

    // If GPT still returned an error, give a helpful message
    if (queryObj.error) {
      return res.json({
        success: false,
        message: `Could not understand: "${transcript}". Try saying something like "add 50 Maggi cost 10 price 14 expiry June 2026".`,
        hint: queryObj.error,
      });
    }

    queryObj.unit = detectUnitFromTranscript(cleaned, queryObj.unit);
    if (queryObj.quantity != null) queryObj.quantity = Number(queryObj.quantity);

    // 4. Route
    let outcome;
    switch (queryObj.operation) {
      case "add_stock":
        outcome = await handleAddStock(queryObj);
        break;
      case "create_bill":
        outcome = await handleCreateBill(queryObj);
        break;
      case "add_to_bill":
        outcome = await handleAddToBill(queryObj);
        break;
      case "close_bill":
        outcome = await handleCloseBill(queryObj);
        break;
      case "stock_left":
        outcome = await handleStockLeft(queryObj);
        break;
      default: {
        const resolved = await resolvePlaceholders(queryObj);
        console.log("[VQ] Resolved:", JSON.stringify(resolved, null, 2));
        const execResult = await executeQuery(resolved);
        let message = queryObj.description || "Done.";
        if (execResult.inserted) message += " Created.";
        if (execResult.modified != null)
          message += ` ${execResult.matched} matched, ${execResult.modified} updated.`;
        if (execResult.deleted != null)
          message += ` ${execResult.deleted} deleted.`;
        if (execResult.results?.length) {
          message += ` ${execResult.results.length} record(s) returned.`;
          // Enhance message for bills and revenue
          if (resolved.collection === "customers" && execResult.results[0]?.customerName) {
            // Bills query
            const bills = execResult.results;
            message = `Found ${bills.length} closed bills today: ` + bills.map(b => `${b.customerName} (${b.phoneNumber}): ₹${b.subTotal}`).join(', ');
          } else if (resolved.collection === "customers" && execResult.results[0]?.total != null) {
            // Revenue query
            message = `Total revenue today: ₹${execResult.results[0].total}`;
          } else if (resolved.operation === "countDocuments") {
            // Count query
            message = `Found ${execResult.results[0].count} ${resolved.collection}.`;
          }
        }
        // Special handling for update operations
        if (resolved.operation === "updateOne") {
          if (execResult.matched > 0) {
            message = `Updated ${execResult.modified} ${resolved.collection} successfully.`;
          } else {
            message = `No ${resolved.collection} found matching the criteria.`;
          }
        }
        outcome = { ...execResult, message };
      }
    }

    return res.json({
      success: true,
      operation: queryObj.operation,
      description: queryObj.description,
      results: outcome.results,
      count: outcome.results?.length || 0,
      message: outcome.message,
      ...(outcome.phoneNumber && { phoneNumber: outcome.phoneNumber }),
      ...(outcome.tempId && { tempId: outcome.tempId }),
    });
  } catch (err) {
    console.error("[VQ] Error:", err);
    return res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
