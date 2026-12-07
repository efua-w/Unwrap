import { describe, expect, it } from "vitest";
import { maskEmail } from "@/lib/format/mask-email";

describe("maskEmail (GC-024, AC-11)", () => {
  it("shows two characters, five bullets and the domain", () => {
    expect(maskEmail("amara@gmail.com")).toBe("am•••••@gmail.com");
    expect(maskEmail("tobe@outlook.com")).toBe("to•••••@outlook.com");
  });

  it("always hides at least one character of a short name", () => {
    expect(maskEmail("ab@x.io")).toBe("a•••••@x.io");
    // WHY nothing is shown for a one-letter name: this line used to expect "a•••••@x.io", which showed the whole name and
    // contradicted this test's own title (tester T1-1, 2026-12-06). The bullets alone are a truthful mask.
    expect(maskEmail("a@x.io")).toBe("•••••@x.io");
    expect(maskEmail("abc@x.io")).toBe("ab•••••@x.io");
  });

  it("does not reveal the length of a long name", () => {
    expect(maskEmail("averyveryverylongname@example.com")).toBe("av•••••@example.com");
  });

  it("splits at the last @ and never cuts a character in half", () => {
    expect(maskEmail("a@b@host.com")).toBe("a@•••••@host.com");
    expect(maskEmail("éclair@host.com")).toBe("éc•••••@host.com");
  });

  it("gives only the bullets for something with no usable name", () => {
    expect(maskEmail("")).toBe("•••••");
    expect(maskEmail("@host.com")).toBe("•••••");
    expect(maskEmail("nothing")).toBe("•••••");
  });

  it("never contains the part of the name it hides", () => {
    const masked = maskEmail("secretname@host.com");
    expect(masked).not.toContain("secretname");
    expect(masked).not.toContain("cret");
  });
});
