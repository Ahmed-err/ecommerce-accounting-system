import { describe, expect, it } from "vitest";
import * as fontkit from "fontkit";
import { visualPieces, wrapLines } from "@/lib/pdf-text";
import { cairoBold, cairoRegular } from "@/fonts/cairo-base64";

const paper = (line: string, dir = "rtl") => visualPieces(line, dir).join("|");

describe("invoice text order on paper", () => {
  it("puts Arabic words right to left", () => {
    expect(paper("رقم الفاتورة")).toBe("الفاتورة| |رقم");
  });
  it("keeps amounts, codes and Latin names readable inside an Arabic line", () => {
    expect(paper("الإجمالي: 29,736.15")).toBe("29,736.15| |:|الإجمالي");
    expect(paper("مثقاب Bosch GSB 13")).toBe("Bosch GSB 13| |مثقاب");
  });
  it("never flips Arabic-script digits", () => {
    expect(paper("شارع ١٥")).toBe("١|٥| |شارع");
  });
  it("drops invisible direction marks, as in Arabic dates", () => {
    expect(paper("30\u200f/12\u200f/2026").replaceAll("|", "")).toBe("2026/12/30");
  });
  it("keeps an isolated amount and its currency together", () => {
    const line = "1 × \u20683,500 SDG\u2069 = \u20683,500 SDG\u2069";
    expect(paper(line).replaceAll("|", "")).toBe("3,500 SDG = 3,500 SDG × 1");
  });
  it("mirrors brackets around Arabic", () => {
    expect(paper("(نقدًا)")).toBe("(|نقدًا|)");
  });
  it("orders an Arabic name inside an English line", () => {
    expect(paper("Customer: محمد خالد", "ltr")).toBe("Customer: |خالد| |محمد");
  });
  it("wraps in reading order and keeps line breaks", () => {
    expect(wrapLines("aa bb cc\ndd", 5, (s: string) => s.length)).toEqual(["aa bb", "cc", "dd"]);
  });
  it("has a glyph for every character an invoice prints", () => {
    for (const data of [cairoRegular, cairoBold]) {
      const font = fontkit.create(Buffer.from(data, "base64")) as fontkit.Font;
      const missing = [..."ابتثجحخدذرزسشصضطظعغفقكلمنهويىةءآأإؤئ٠٩،؛؟ABCZabcz0189#%()+-−×=·—:/.,@&'\"éç"].filter((c) => !font.hasGlyphForCodePoint(c.codePointAt(0)!));
      expect(missing).toEqual([]);
    }
  });
});
