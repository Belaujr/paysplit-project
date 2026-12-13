import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/** Standard PDF fonts can't draw the ₦ sign, so PDFs write amounts as "NGN 1,500.00". */
export function ngn(kobo: bigint): string {
  const neg = kobo < 0n, a = neg ? -kobo : kobo;
  return `${neg ? "-" : ""}NGN ${(a / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${(a % 100n).toString().padStart(2, "0")}`;
}
const clean = (s: string) => s.replace(/[^\x20-\x7E]/g, "?"); // keep to characters the font can draw

export async function buildPdf(o: { title: string; subtitle?: string; summary: [string, string][]; table?: { head: string[]; widths: number[]; rows: string[][] }; footer?: string }): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]); let y = 790;
  const text = (t: string, x: number, size = 10, b = false, color = rgb(0.1, 0.12, 0.16)) => page.drawText(clean(t), { x, y, size, font: b ? bold : font, color });
  const fit = (t: string, w: number, size: number) => { let s = clean(t); while (s.length > 1 && font.widthOfTextAtSize(s, size) > w - 6) s = s.slice(0, -2) + "."; return s; };

  text("PaySplit", 40, 11, true, rgb(0.2, 0.65, 0.96)); y -= 26;
  text(o.title, 40, 18, true); y -= 18;
  if (o.subtitle) { text(o.subtitle, 40, 9, false, rgb(0.4, 0.44, 0.5)); y -= 20; }
  y -= 6;
  for (const [k, v] of o.summary) { text(k, 40, 10, false, rgb(0.4, 0.44, 0.5)); text(v, 200, 10, true); y -= 16; }

  if (o.table) {
    y -= 12; const xs = o.table.widths.reduce<number[]>((a, w, i) => [...a, (a[i] ?? 40) + w], [40]);
    const row = (cells: string[], b = false) => { cells.forEach((c, i) => text(fit(c, o.table!.widths[i], 8), xs[i], 8, b)); y -= 14; };
    row(o.table.head, true);
    for (const r of o.table.rows) {
      if (y < 60) { page = doc.addPage([595, 842]); y = 800; row(o.table.head, true); }
      row(r);
    }
  }
  if (o.footer) { y -= 16; text(o.footer, 40, 8, false, rgb(0.4, 0.44, 0.5)); }
  return doc.save();
}
