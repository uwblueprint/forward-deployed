import { describe, expect, it } from "vitest";
import { z } from "zod";
import { registerSchema, resetPasswordSchema } from "./authSchema";

describe("resetPasswordSchema", () => {
  it("rejects mismatched passwords", () => {
    const result = resetPasswordSchema.safeParse({
      password: "password123",
      confirmPassword: "password456",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const fieldErrors = z.flattenError(result.error).fieldErrors;
      expect(fieldErrors.confirmPassword).toBeDefined();
    }
  });

  it("accepts matching passwords", () => {
    const result = resetPasswordSchema.safeParse({
      password: "password123",
      confirmPassword: "password123",
    });

    expect(result.success).toBe(true);
  });
});

describe("registerSchema length limits", () => {
  const valid = { firstName: "Zara", lastName: "Ali", email: "zara@example.com", password: "password123" };
  const errorsFor = (input: Record<string, string>) => {
    const result = registerSchema.safeParse({ ...valid, ...input });
    return result.success ? {} : z.flattenError(result.error).fieldErrors;
  };

  it("accepts values at the limits", () => {
    expect(
      registerSchema.safeParse({
        ...valid,
        firstName: "F".repeat(100),
        lastName: "L".repeat(100),
        password: "p".repeat(72),
      }).success,
    ).toBe(true);
  });

  it("says which name is too long", () => {
    expect(errorsFor({ firstName: "F".repeat(101) }).firstName).toEqual(["First name must be 100 characters or fewer."]);
    expect(errorsFor({ lastName: "L".repeat(101) }).lastName).toEqual(["Last name must be 100 characters or fewer."]);
  });

  it("counts a name after trimming, like the database does", () => {
    expect(registerSchema.safeParse({ ...valid, firstName: `  ${"F".repeat(100)}  ` }).success).toBe(true);
  });

  it("refuses an email longer than any real address", () => {
    expect(errorsFor({ email: `${"a".repeat(300)}@example.com` }).email).toContain("That email address is too long.");
  });

  it("refuses a password over 72 characters, on sign-up and on reset", () => {
    expect(errorsFor({ password: "p".repeat(73) }).password).toEqual(["Password must be 72 characters or fewer."]);
    const reset = resetPasswordSchema.safeParse({ password: "p".repeat(73), confirmPassword: "p".repeat(73) });
    expect(reset.success).toBe(false);
  });
});
