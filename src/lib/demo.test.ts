import { afterEach, describe, expect, it } from "vitest";
import { isDemo } from "./demo";

const saved = { ...process.env };
afterEach(() => { process.env = { ...saved }; });

describe("isDemo", () => {
  it("is off by default", () => { delete process.env.DEMO_MODE; process.env.PAYSTACK_SECRET_KEY = "sk_test_x"; expect(isDemo()).toBe(false); });
  it("is on only with the flag AND a test key", () => {
    process.env.DEMO_MODE = "true"; process.env.PAYSTACK_SECRET_KEY = "sk_test_x"; expect(isDemo()).toBe(true);
  });
  it("can never be on with a live key or no key", () => {
    process.env.DEMO_MODE = "true"; process.env.PAYSTACK_SECRET_KEY = "sk_live_x"; expect(isDemo()).toBe(false);
    delete process.env.PAYSTACK_SECRET_KEY; expect(isDemo()).toBe(false);
  });
  it("needs the exact word true", () => { process.env.DEMO_MODE = "yes"; process.env.PAYSTACK_SECRET_KEY = "sk_test_x"; expect(isDemo()).toBe(false); });
});
