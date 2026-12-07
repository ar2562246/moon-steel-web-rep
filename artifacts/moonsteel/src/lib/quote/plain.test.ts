import { describe, expect, it } from "vitest";
import { catalogSpecLines, plainDetails, PLAIN_DETAILS_MAX } from "@/lib/quote/plain";

const desc = "Wall-mounted corner shelf for washrooms.\n\nSpecifications\n• Material: 1.00 mm AISI 304\n• Mounting: Corner wall install\n\nCustom sizes available on request.";

describe("plain products", () => {
  it("spec lines are the bullets, else the first paragraph", () => {
    expect(catalogSpecLines(desc)).toEqual(["Material: 1.00 mm AISI 304", "Mounting: Corner wall install"]);
    expect(catalogSpecLines("A tray.\n\nMore text.")).toEqual(["A tray."]);
    expect(catalogSpecLines("")).toEqual([]);
  });
  it("details: description then notes, notes never cut, within the limit", () => {
    expect(plainDetails(desc, " 2 pieces ")).toBe(`${desc}\n\nCustomer notes: 2 pieces`);
    expect(plainDetails(desc, "")).toBe(desc);
    expect(plainDetails("", "")).toBeUndefined();
    const long = plainDetails("x".repeat(2000), "keep me")!;
    expect(long.length).toBeLessThanOrEqual(PLAIN_DETAILS_MAX);
    expect(long.endsWith("Customer notes: keep me")).toBe(true);
  });
});
