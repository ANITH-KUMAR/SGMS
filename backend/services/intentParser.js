// services/intentParser.js
//
// Parses a voice transcript into a structured intent object.
// Primary:  OpenAI gpt-4o-mini  (fast, cheap, accurate)
// Fallback: rule-based regex    (works with no API key)
//

const OpenAI = require("openai");

const openai = process.env.OPENAI_API_KEY
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : null;

/* ─────────────────────────────────────────
   SYSTEM PROMPT
───────────────────────────────────────── */
const SYSTEM_PROMPT = `
You are a voice command parser for a shop inventory management system called SGMS.
Parse the owner's spoken command and return a structured JSON object.

══ Supported intents ══════════════════════════════════

1. ADD_STOCK
   Trigger  : owner received / added goods
   Entities : productName (str), brand (str|null), quantity (int),
              price (float|null), cost (float|null), expiryDate (ISO|null)
   Example  : "add 50 maggi nestle cost 8 price 12 expiry 2026-06-01"

2. CHECK_STOCK
   Trigger  : asking remaining stock for a product
   Entities : productName (str), brand (str|null)
   Example  : "how many maggi left", "check stock for surf excel"

3. CREATE_BILL
   Trigger  : starting a new bill for a customer
   Entities : customerName (str), phoneNumber (str — 10 digits)
   Example  : "generate bill for Ravi 9876543210"

4. ADD_TO_BILL
   Trigger  : adding a product to the currently open bill
   Entities : productName (str), brand (str|null), quantity (int), price (float|null)
   Example  : "add 2 maggi to bill", "maggi nestle 3"

5. CLOSE_BILL
   Trigger  : closing / finishing / saving the current bill
   Entities : {}
   Example  : "close bill", "finish bill", "done with billing"

6. VIEW_EXPIRY
   Trigger  : asking about expiring products
   Entities : days (int, default 7)
   Example  : "show expiring items", "what expires in 30 days"

7. VIEW_LOW_STOCK
   Trigger  : asking about low stock
   Entities : threshold (int, default 5)
   Example  : "low stock", "what items are running out"

8. TOTAL_REVENUE
   Trigger  : asking about revenue / earnings
   Entities : {}
   Example  : "what is total revenue", "how much have we earned"

9. BILL_TOTAL
   Trigger  : asking the total of the current open bill
   Entities : {}
   Example  : "what is the bill total", "how much is the bill"

10. NAVIGATE
    Trigger  : owner wants to open a section
    Entities : page (one of: dashboard, products, stock, inventory,
               billing, history, expiry, analytics, lowstock)
    Example  : "go to dashboard", "open billing", "show me products"

11. UNKNOWN
    Use when no intent matches.

══ Rules ══════════════════════════════════════════════
- Respond with ONLY valid JSON — no markdown, no explanation.
- Parse word-numbers: "twenty" → 20, "fifty" → 50.
- Phone numbers: strip spaces/dashes, keep digits only.
- Expiry dates like "20 12 2026" or "20-12-26" → DD-MM-YYYY → ISO string.
- Return null for optional fields not mentioned.

Response format:
{
  "intent"    : "INTENT_NAME",
  "entities"  : { ...fields },
  "confidence": 0.0–1.0
}
`.trim();

/* ─────────────────────────────────────────
   OpenAI parser
───────────────────────────────────────── */
async function parseWithOpenAI(transcript) {
  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    temperature: 0,
    max_tokens: 300,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: transcript },
    ],
  });

  const raw = response.choices[0].message.content.trim();
  const json = raw.replace(/```json|```/g, "").trim();
  return JSON.parse(json);
}

/* ─────────────────────────────────────────
   Rule-based fallback
───────────────────────────────────────── */
const normalize = (t) => (t || "").toLowerCase().trim();

const extractProduct = (t) =>
  t
    .replace(/how many|stock|left|remaining|available|is there|quantity/gi, "")
    .trim();

function parseAddStock(text) {
  const m = text.match(
    /add\s+(\d+)\s+([a-z]+)(?:\s+([a-z]+))?(?:.*cost\s+(\d+(?:\.\d+)?))?(?:.*price\s+(\d+(?:\.\d+)?))?(?:.*expiry\s+(\S+))?/,
  );
  if (!m) return null;
  return {
    quantity: Number(m[1]),
    productName: m[2],
    brand: m[3] || null,
    cost: m[4] ? Number(m[4]) : null,
    price: m[5] ? Number(m[5]) : null,
    expiryDate: m[6] || null,
  };
}

function parseCreateBill(text) {
  const m = text.match(
    /(generate|create|open)\s+bill\s+([a-z]+)(?:\s+(\d{10}))?/,
  );
  if (!m) return null;
  return { customerName: m[2], phoneNumber: m[3] || null };
}

function parseAddToBill(text) {
  const m = text.match(/^([a-z]+)(?:\s+([a-z]+))?\s+(\d+)$/);
  if (!m) return null;
  return {
    productName: m[1],
    brand: m[2] || null,
    quantity: Number(m[3]),
    price: null,
  };
}

function ruleBased(rawText) {
  const text = normalize(rawText);
  if (!text) return { intent: "UNKNOWN", entities: {}, confidence: 0 };

  // Navigation
  const navMap = {
    dashboard: "dashboard",
    products: "products",
    inventory: "stock",
    stock: "stock",
    history: "history",
    expiry: "expiry",
    analytics: "analytics",
    billing: "billing",
    "low stock": "lowstock",
  };
  for (const [kw, page] of Object.entries(navMap)) {
    if (text.includes(kw))
      return { intent: "NAVIGATE", entities: { page }, confidence: 0.8 };
  }

  const add = parseAddStock(text);
  if (add) return { intent: "ADD_STOCK", entities: add, confidence: 0.9 };

  const bill = parseCreateBill(text);
  if (bill) return { intent: "CREATE_BILL", entities: bill, confidence: 0.9 };

  if (/close bill|finish bill|end bill|save bill|done billing/.test(text))
    return { intent: "CLOSE_BILL", entities: {}, confidence: 0.9 };

  if (/how many|stock|left|remaining|available/.test(text))
    return {
      intent: "CHECK_STOCK",
      entities: { productName: extractProduct(text), brand: null },
      confidence: 0.85,
    };

  if (/expir/.test(text))
    return { intent: "VIEW_EXPIRY", entities: { days: 7 }, confidence: 0.85 };
  if (/low stock|running out/.test(text))
    return {
      intent: "VIEW_LOW_STOCK",
      entities: { threshold: 5 },
      confidence: 0.85,
    };
  if (/revenue|total sales|earnings/.test(text))
    return { intent: "TOTAL_REVENUE", entities: {}, confidence: 0.85 };
  if (/bill total|total amount|how much.*bill/.test(text))
    return { intent: "BILL_TOTAL", entities: {}, confidence: 0.85 };

  const billItem = parseAddToBill(text);
  if (billItem)
    return { intent: "ADD_TO_BILL", entities: billItem, confidence: 0.75 };

  return { intent: "UNKNOWN", entities: {}, confidence: 0.1 };
}

/* ─────────────────────────────────────────
   MAIN EXPORT
───────────────────────────────────────── */
async function parseTranscript(rawText) {
  if (!rawText?.trim())
    return { intent: "UNKNOWN", entities: {}, confidence: 0 };

  if (openai) {
    try {
      const result = await parseWithOpenAI(rawText);
      console.log(`[PARSER] OpenAI → ${result.intent} (${result.confidence})`);
      return result;
    } catch (err) {
      console.warn(
        "[PARSER] OpenAI failed, using rule-based fallback:",
        err.message,
      );
    }
  }

  const result = ruleBased(rawText);
  console.log(`[PARSER] Rule-based → ${result.intent}`);
  return result;
}

module.exports = { parseTranscript };
