import { describe, expect, it } from "vitest";
import { smtpSettings } from "./email-config";

const base = {
  SMTP_HOST: "smtp.zeptomail.com",
  SMTP_USER: "emailapikey",
  SMTP_PASS: "token",
  EMAIL_FROM: "PaySplit <no-reply@talentnation.ai>",
};

describe("smtpSettings", () => {
  it("is off when no host is set", () => expect(smtpSettings({})).toBeNull());
  it("uses SSL on 465", () =>
    expect(smtpSettings({ ...base, SMTP_PORT: "465" })).toMatchObject({
      port: 465,
      secure: true,
      requireTLS: false,
    }));
  it("uses STARTTLS on 587, which is also the default", () => {
    expect(smtpSettings({ ...base, SMTP_PORT: "587" })).toMatchObject({
      port: 587,
      secure: false,
      requireTLS: true,
    });
    expect(smtpSettings(base)).toMatchObject({
      port: 587,
      secure: false,
      requireTLS: true,
    });
  });
  it("refuses half-finished setups with a message that says what is missing", () => {
    expect(() => smtpSettings({ ...base, SMTP_PASS: "" })).toThrow(
      /SMTP_USER and SMTP_PASS/,
    );
    expect(() => smtpSettings({ ...base, EMAIL_FROM: "" })).toThrow(
      /EMAIL_FROM/,
    );
    expect(() => smtpSettings({ ...base, SMTP_PORT: "abc" })).toThrow(
      /SMTP_PORT/,
    );
  });
});
