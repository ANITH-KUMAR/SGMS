// server.js
require("dotenv").config();
const path = require("path");
const express = require("express");
const cors = require("cors");
const morgan = require("morgan");
const connectDB = require("./config/db");

const app = express();

app.use(cors());
app.use(morgan("dev"));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

connectDB();

// ── Health check ──────────────────────────────────────────────
app.get("/", (req, res) => res.send("SGMS Backend running ✅"));

// ── Routes ────────────────────────────────────────────────────
app.use("/products", require("./routes/Product")); // CRUD products
app.use("/inventory", require("./routes/inventorys")); // inventory batches
app.use("/billing", require("./routes/billing")); // billing + history
app.use("/voice", require("./routes/voices")); // NL → Mongo query
app.use("/dashboard", require("./routes/dashboard")); // summary stats

// ── Global error handler ──────────────────────────────────────
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: err.message });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`🚀 Server running on port ${PORT}`));
