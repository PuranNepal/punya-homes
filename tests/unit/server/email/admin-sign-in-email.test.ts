import { describe, expect, test } from "vitest";
import { SITE_DEFAULTS } from "@/config/site-defaults";
import { adminSignInEmail } from "@/server/email/templates";

describe("adminSignInEmail", () => {
  const url = "http://localhost:3000/admin/sign-in/verify?token=abc_DEF-123";
  const email = adminSignInEmail({ url }, SITE_DEFAULTS);

  test("has the fixed subject", () => {
    expect(email.subject).toBe("Your Punya Homes admin sign-in link");
  });

  test("text contains the link and the ignore line", () => {
    expect(email.text).toContain(url);
    expect(email.text).toContain("If you didn't ask to sign in, you can ignore this email.");
  });

  test("html contains the escaped link and a tag", () => {
    expect(email.html).toContain(`href="${url}"`);
    expect(email.tag).toBe("admin_sign_in");
  });
});
