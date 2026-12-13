import { describe, it, expect } from "vitest";
import { normalizePhone } from "./countries";

describe("normalizePhone", () => {
  it("accepts Nigerian numbers in every common format", () => {
    for (const n of ["08034567890", "8034567890", "0803 456 7890", "+234 803 456 7890", "+2348034567890", "(0803) 456-7890"]) expect(normalizePhone("NG", n)).toBe("+2348034567890");
  });
  it("rejects wrong lengths, landlines, letters and another country's code", () => {
    for (const n of ["0803456789", "080345678901", "01234567890", "0803abc7890", "+233803456789", ""]) expect(normalizePhone("NG", n)).toBeNull();
  });
  it("handles other countries", () => {
    expect(normalizePhone("GH", "024 123 4567")).toBe("+233241234567");
    expect(normalizePhone("GB", "07911 123456")).toBe("+447911123456");
    expect(normalizePhone("US", "(415) 555-2671")).toBe("+14155552671");
    expect(normalizePhone("US", "0415 555 2671")).toBeNull(); // no trunk zero in the US
  });
  it("rejects unknown countries", () => expect(normalizePhone("XX", "08034567890")).toBeNull());
});
