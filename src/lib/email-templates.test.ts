import { describe, it, expect } from "vitest";
import { esc, failedTransfer, kycResult, monthlySummary, ngn, passwordReset, transferReceipt, welcome } from "./email-templates";

describe("ngn", () => {
  it("formats kobo as naira with commas", () => {
    expect(ngn(150_050n)).toBe("₦1,500.50");
    expect(ngn(0n)).toBe("₦0.00");
    expect(ngn(123_456_789_00n)).toBe("₦123,456,789.00");
  });
});

describe("HTML safety: user-typed text is escaped", () => {
  const evil = `<script>alert(1)</script> & "x"`;
  it("escapes names and beneficiaries everywhere", () => {
    for (const m of [welcome(evil), kycResult(evil, "APPROVED"), transferReceipt(evil, 100n, evil, evil, evil), failedTransfer(evil, 100n, evil), monthlySummary(evil, evil, { salary: 0n, toWallets: 0n, toBeneficiaries: 0n, skipped: 0, failed: 0 })]) {
      expect(m.html).not.toContain("<script>");
    }
    expect(esc(evil)).toBe("&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;x&quot;");
  });
  it("keeps the reset link intact but escaped in the attribute", () => {
    const m = passwordReset("Ada", "https://app.test/reset-password?token=abc&x=1");
    expect(m.html).toContain('href="https://app.test/reset-password?token=abc&amp;x=1"');
  });
});

describe("content", () => {
  it("states the amount and recipient in receipts", () => {
    const m = transferReceipt("Ada", 5_000_000n, "Mum", "PAY-1", "10 Dec 2026");
    expect(m.subject).toBe("Receipt: ₦50,000.00 sent to Mum");
    expect(m.html).toContain("PAY-1");
  });
  it("covers every KYC outcome", () => {
    for (const s of ["APPROVED", "PENDING_REVIEW", "ACTION_REQUIRED", "REJECTED"] as const) expect(kycResult("Ada", s).subject.length).toBeGreaterThan(5);
  });
});
