// The standalone build carries its font data inside, so the PDF works wherever the app runs,
// even when the build output leaves out src/fonts.
import PDFDocument from "pdfkit/js/pdfkit.standalone.js";
import { cairoBold, cairoRegular } from "@/fonts/cairo-base64";
import { drawText } from "@/lib/pdf-text";

/**
 * Server-only: A4 invoice PDF aligned with the admin / customer invoice view.
 */
export function generateInvoicePdfBuffer(receipt) {
  const L = receipt.labels || {};
  const lang = receipt.lang === "ar" ? "ar" : "en";
  const isRTL = !!receipt.isRTL;
  const chunks = [];

  const doc = new PDFDocument({ size: "A4", margin: 48, bufferPages: true });

  // Both languages use the same font: an English invoice can still hold Arabic names.
  const body = "InvBody";
  const bold = "InvBold";
  doc.registerFont(body, Buffer.from(cairoRegular, "base64"));
  doc.registerFont(bold, Buffer.from(cairoBold, "base64"));

  doc.on("data", (c) => chunks.push(c));

  const done = new Promise((resolve, reject) => {
    doc.once("end", () => resolve(Buffer.concat(chunks)));
    doc.once("error", reject);
  });

  // The invisible isolates keep "3,500 SDG" together inside an Arabic line.
  const money = (n) =>
    `\u2068${Number(n).toLocaleString(lang === "ar" ? "ar-SD-u-nu-latn" : "en-US", { maximumFractionDigits: 2 })} ${receipt.currency}\u2069`;

  const { left, width: pageInnerW } = { left: doc.page.margins.left, width: doc.page.width - doc.page.margins.left - doc.page.margins.right };
  const right = left + pageInnerW;

  const textBlock = (text, opts = {}) => {
    const { size = 9, color = "#111827", font = body, align = isRTL ? "right" : "left", width = pageInnerW } = opts;
    doc.font(font).fontSize(size).fillColor(color);
    const x = opts.x ?? (align === "right" ? right - width : left);
    drawText(doc, text || "", { x, width, align, dir: opts.dir ?? (isRTL ? "rtl" : "ltr") });
  };

  textBlock(receipt.storeName || "—", { size: 22, font: bold, align: isRTL ? "right" : "left" });

  doc.moveDown(0.3);
  textBlock(receipt.documentLabel || L.documentTitle || "", { size: 10, color: "#64748b", font: body });

  if (receipt.storeAddress) {
    doc.moveDown(0.2);
    textBlock(receipt.storeAddress, { size: 9, color: "#475569" });
  }
  if (receipt.storePhone) {
    doc.moveDown(0.15);
    textBlock(receipt.storePhone, { size: 9, color: "#475569" });
  }
  if (receipt.vatNumber) {
    doc.moveDown(0.15);
    textBlock(`${L.vatReg || "VAT"}: ${receipt.vatNumber}`, { size: 9, color: "#475569" });
  }

  doc.moveDown(0.8);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor("#e2e8f0").lineWidth(1).stroke();
  doc.moveDown(0.6);

  textBlock(`${L.invoiceNo || "Invoice"}: ${receipt.invoiceNumber}`, { font: bold, size: 10 });
  doc.moveDown(0.25);
  textBlock(`${L.orderRef || "Order"}: ${receipt.orderRef || "—"}`, { size: 9 });
  doc.moveDown(0.2);
  textBlock(`${L.date || "Date"}: ${receipt.date} · ${receipt.time}`, { size: 9 });
  doc.moveDown(0.2);
  textBlock(`${L.cashier || "Cashier"}: ${receipt.cashierName}`, { size: 9 });

  doc.moveDown(0.7);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor("#e2e8f0").lineWidth(1).stroke();
  doc.moveDown(0.5);

  textBlock(L.billTo || "Bill to", { font: bold, size: 10, color: "#334155" });
  doc.moveDown(0.3);
  if (receipt.customerName) {
    textBlock(`${L.customer}: ${receipt.customerName}`, { size: 9 });
    doc.moveDown(0.15);
  }
  if (receipt.customerPhone) {
    textBlock(`${L.phone}: ${receipt.customerPhone}`, { size: 9 });
    doc.moveDown(0.15);
  }
  if (receipt.customerEmail) {
    textBlock(`${L.email}: ${receipt.customerEmail}`, { size: 9 });
    doc.moveDown(0.15);
  }
  if (receipt.customerAddress) {
    textBlock(`${L.address}: ${receipt.customerAddress}`, { size: 9 });
    doc.moveDown(0.15);
  }
  if (receipt.customerCity) {
    textBlock(`${L.city}: ${receipt.customerCity}`, { size: 9 });
    doc.moveDown(0.15);
  }

  doc.moveDown(0.6);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor("#e2e8f0").lineWidth(1).stroke();
  doc.moveDown(0.45);

  textBlock(`${L.item || "Item"} · ${L.qty || "Qty"} · ${L.unitPrice || "Price"} · ${L.lineTotal || "Line"}`, {
    font: bold,
    size: 8,
    color: "#64748b",
  });
  doc.moveDown(0.35);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor("#cbd5e1").lineWidth(0.5).stroke();
  doc.moveDown(0.4);

  for (const it of receipt.items || []) {
    const lineStr = `${it.name}${it.sku ? ` · ${L.sku} ${it.sku}` : ""}\n${it.qty} × ${money(it.unitPrice)} = ${money(it.subtotal)}`;
    if (doc.y > doc.page.height - 100) doc.addPage();
    textBlock(lineStr, { size: 9 });
    doc.moveDown(0.35);
  }

  doc.moveDown(0.4);
  doc.moveTo(left, doc.y).lineTo(right, doc.y).strokeColor("#e2e8f0").lineWidth(1).stroke();
  doc.moveDown(0.5);

  // Keep the totals, payment method, QR code and footer together.
  if (doc.y > doc.page.height - (receipt.qrImage ? 310 : 200)) doc.addPage();
  const totX = isRTL ? left : right - 220;
  const totW = 220;
  const totalLine = (text, opts) => textBlock(text, { color: "#334155", x: totX, width: totW, align: "right", ...opts });
  totalLine(`${L.subtotal}: ${money(receipt.subtotal)}`);
  doc.moveDown(0.3);
  if (receipt.discount > 0) {
    totalLine(`${L.discount}: −${money(receipt.discount)}`);
    doc.moveDown(0.3);
  }
  if (receipt.shipping > 0) {
    totalLine(`${L.shipping}: ${money(receipt.shipping)}`);
    doc.moveDown(0.3);
  }
  if (receipt.tax > 0) {
    const taxL =
      receipt.taxPercent != null ? `${receipt.taxLabel} (${receipt.taxPercent}%)` : receipt.taxLabel;
    totalLine(`${taxL}: ${money(receipt.tax)}`);
    doc.moveDown(0.3);
  }

  totalLine(`${L.total}: ${money(receipt.total)}`, { font: bold, size: 12, color: "#0f172a" });
  doc.moveDown(0.6);

  textBlock(`${L.payment}: ${receipt.paymentMethod}`, { size: 9 });

  if (receipt.qrImage && String(receipt.qrImage).startsWith("data:image")) {
    doc.moveDown(0.6);
    try {
      const m = receipt.qrImage.match(/^data:image\/(\w+);base64,(.+)$/);
      if (m) {
        const buf = Buffer.from(m[2], "base64");
        const sz = 96;
        const cx = (left + right) / 2 - sz / 2;
        doc.image(buf, cx, doc.y, { width: sz });
        doc.moveDown(3.2);
      }
    } catch {
      /* ignore */
    }
  }

  doc.moveDown(0.8);
  const footer = { size: 8, color: "#64748b" };
  if (receipt.footerTextAr) {
    textBlock(receipt.footerTextAr, { ...footer, dir: "rtl", align: isRTL ? "right" : "center" });
    doc.moveDown(0.2);
  }
  if (receipt.footerTextEn) textBlock(receipt.footerTextEn, { ...footer, dir: "ltr", align: "left" });

  doc.end();
  return done;
}
