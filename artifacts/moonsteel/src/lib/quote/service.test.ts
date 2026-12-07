import { describe, expect, it } from "vitest";
import { serviceBase } from "./service";

describe("serviceBase", () => {
  it("sends a public http address as https", () => {
    expect(serviceBase("http://link2tax.com")).toBe("https://link2tax.com");
    expect(serviceBase(" http://link2tax.com/ ")).toBe("https://link2tax.com");
  });
  it("keeps https and local addresses as they are", () => {
    expect(serviceBase("https://link2tax.com/")).toBe("https://link2tax.com");
    expect(serviceBase("http://localhost:3000")).toBe("http://localhost:3000");
    expect(serviceBase("http://127.0.0.1:3000/")).toBe("http://127.0.0.1:3000");
  });
  it("is empty when unset", () => expect(serviceBase(undefined)).toBe(""));
});
