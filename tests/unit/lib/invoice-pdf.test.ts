import { describe, expect, it, vi } from "vitest";

// Cloudflare Workers have no project files on disk, so the PDF must bring its fonts along.
const noDisk = vi.hoisted(() => () => {
  throw new Error("no files here");
});
vi.mock("fs", () => ({ default: { existsSync: () => false, readFileSync: noDisk }, existsSync: () => false, readFileSync: noDisk }));

import { generateInvoicePdfBuffer } from "@/lib/invoice-pdf";

const receipt = (lang: string) => ({
  lang,
  isRTL: lang === "ar",
  currency: "EGP",
  storeName: lang === "ar" ? "همّت" : "Himmat",
  invoiceNumber: "INV-1",
  date: "2026-01-01",
  time: "10:00",
  items: [{ name: lang === "ar" ? "مفك" : "Screwdriver", qty: 2, unitPrice: 10, subtotal: 20 }],
  subtotal: 20,
  total: 20,
  labels: {},
});

describe("invoice PDF without a file system", () => {
  it.each([
    ["en", "/BaseFont /Helvetica-Bold"],
    ["ar", "NotoSansArabic"],
  ])("renders %s with its own font", async (lang, font) => {
    const pdf = Buffer.from(await generateInvoicePdfBuffer(receipt(lang))).toString("latin1");
    expect(pdf.startsWith("%PDF-")).toBe(true);
    expect(pdf).toContain(font);
  });
});
