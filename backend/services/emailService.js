// services/emailService.js
const nodemailer = require("nodemailer");

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS, // Gmail App Password — NOT your real password
  },
});

transporter.verify((err) => {
  if (err) console.error("❌ Mail transporter failed:", err.message);
  else console.log("✅ Mail transporter ready");
});

/* ─────────────────────────────────────────
   Build HTML table for expiry alert email
───────────────────────────────────────── */
function buildExpiryHTML(items, days) {
  const rows = items
    .map(
      (it, i) => `
        <tr>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${i + 1}</td>
          <td style="padding:8px;border:1px solid #ddd;">${it.name || "—"}</td>
          <td style="padding:8px;border:1px solid #ddd;">${it.brand || "—"}</td>
          <td style="padding:8px;border:1px solid #ddd;">₹${it.cost ?? 0}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;">${it.quantity ?? 0}</td>
          <td style="padding:8px;border:1px solid #ddd;text-align:center;color:${(it.daysLeft ?? 99) <= 3 ? "#c0392b" : "#e67e22"};">
            ${it.daysLeft ?? "—"}
          </td>
          <td style="padding:8px;border:1px solid #ddd;">
            ${it.expiryDate ? new Date(it.expiryDate).toDateString() : "—"}
          </td>
        </tr>`,
    )
    .join("");

  return `
    <div style="font-family:Arial,sans-serif;max-width:720px;">
      <h2 style="color:#c0392b;">⚠ SGMS Expiry Alert</h2>
      <p>
        <b>${items.length}</b> product batch(es) are expiring within
        the next <b>${days}</b> day(s). Please take action.
      </p>
      <table style="border-collapse:collapse;width:100%;font-size:14px;">
        <thead>
          <tr style="background:#f2f2f2;">
            <th style="padding:8px;border:1px solid #ddd;">#</th>
            <th style="padding:8px;border:1px solid #ddd;">Name</th>
            <th style="padding:8px;border:1px solid #ddd;">Brand</th>
            <th style="padding:8px;border:1px solid #ddd;">Cost</th>
            <th style="padding:8px;border:1px solid #ddd;">Qty</th>
            <th style="padding:8px;border:1px solid #ddd;">Days Left</th>
            <th style="padding:8px;border:1px solid #ddd;">Expiry Date</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p style="margin-top:16px;color:#888;font-size:12px;">— SGMS Smart Grocery Management System</p>
    </div>`;
}

/* ─────────────────────────────────────────
   sendExpiryAlertEmail({ to, items, days })
───────────────────────────────────────── */
async function sendExpiryAlertEmail({ to, items, days = 7 }) {
  if (!to) return { ok: false, reason: "Missing recipient email" };
  if (!items?.length) return { ok: false, reason: "No items to alert" };

  await transporter.sendMail({
    from: `"SGMS Alerts" <${process.env.MAIL_USER}>`,
    to,
    subject: `⚠ SGMS: ${items.length} item(s) expiring in ${days} days`,
    html: buildExpiryHTML(items, days),
  });

  return { ok: true };
}

module.exports = { sendExpiryAlertEmail };
