import { describe, it, expect } from "vitest";
import { buildPdf, ngn } from "./pdf";
import { cell, displayRef } from "./tx-format";

describe("ngn", () => {
  it("formats kobo with commas and two decimals", () => {
    expect(ngn(150_050n)).toBe("NGN 1,500.50");
    expect(ngn(0n)).toBe("NGN 0.00");
    expect(ngn(123_456_789_00n)).toBe("NGN 123,456,789.00");
    expect(ngn(-5n)).toBe("NGN -0.05".replace("NGN -", "-NGN "));
  });
});

describe("buildPdf", () => {
  const bytes = (b: Uint8Array) => Buffer.from(b).subarray(0, 5).toString();
  it("makes a valid PDF even with symbols the font can't draw", async () => {
    const pdf = await buildPdf({ title: "Receipt \u20A6", summary: [["To", "Ada \u2014 \u00E9 \ud83d\ude00"]] });
    expect(bytes(pdf)).toBe("%PDF-");
  });
  it("adds pages for long statements", async () => {
    const rows = Array.from({ length: 200 }, (_, i) => ["2026-01-01", `PAY-${i}`, "x".repeat(200), "SUCCESS", ngn(100n)]);
    const pdf = await buildPdf({ title: "Statement", summary: [["Opening", ngn(0n)]], table: { head: ["Date", "Ref", "Desc", "Status", "Amount"], widths: [70, 110, 190, 60, 90], rows } });
    expect(bytes(pdf)).toBe("%PDF-");
    const { PDFDocument } = await import("pdf-lib");
    expect((await PDFDocument.load(pdf)).getPageCount()).toBeGreaterThan(3);
  });
});

describe("csv cell", () => {
  it("neutralises spreadsheet formulas in text columns", () => {
    expect(cell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(cell("+1+1")).toBe("'+1+1");
    expect(cell("-cmd")).toBe("'-cmd");
    expect(cell("@SUM(A1)")).toBe("'@SUM(A1)");
  });
  it("leaves numeric amount columns alone, and quotes commas, quotes and newlines", () => {
    expect(cell("-850000.00", false)).toBe("-850000.00");
    expect(cell("Rent, Q1")).toBe('"Rent, Q1"');
    expect(cell('say "hi"')).toBe('"say ""hi"""');
    expect(cell("a\nb")).toBe('"a\nb"');
    expect(cell("Dec Trip Fund")).toBe("Dec Trip Fund");
  });
});

describe("displayRef", () => {
  it("is stable and readable", () => {
    expect(displayRef({ id: "clx9abc123def456", createdAt: new Date("2026-12-10T09:00:00Z") })).toBe("PAY-20261210-DEF456");
  });
});
