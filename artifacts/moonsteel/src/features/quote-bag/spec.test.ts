import { describe, expect, it } from "vitest";
import { fromMm, toMm, formatSize, isLengthUnit } from "@/lib/quote/units";
import { specFromForm, specLines } from "@/features/quote-bag/spec";
import { parseStoredBag } from "@/features/quote-bag/types";

const form = {
  sections: [
    { title: "Table", fields: [
      { label: "Length", kind: "length_mm" as const, value: 1200 },
      { label: "Width", kind: "length_mm" as const, value: 600 },
      { label: "Height", kind: "length_mm" as const, value: 850 },
    ] },
    { title: "Under shelf", fields: [
      { label: "Under shelf", kind: "select" as const, value: "yes", options: [{ value: "yes", label: "Yes" }, { value: "no", label: "No" }] },
      { label: "Qty", kind: "number" as const, value: 1 },
    ] },
    { title: "Back splash", fields: [{ label: "Size", kind: "length_mm" as const, value: 100 }] },
  ],
};

describe("units", () => {
  it("round-trips to whole millimetres", () => {
    expect(fromMm(1200, "in")).toBe(47.24);
    expect(toMm(47.24, "in")).toBe(1200);
    expect(fromMm(1200, "m")).toBe(1.2);
    expect(toMm(120, "cm")).toBe(1200);
    expect(formatSize([1200, 600], "ft")).toBe("3.94 × 1.97 ft");
    expect(isLengthUnit("yd")).toBe(false);
  });
});

describe("spec lines", () => {
  it("size on one line, a line per section, in the chosen unit", () => {
    const spec = specFromForm(form);
    expect(specLines(spec, "mm")).toEqual(["Size: 1200 × 600 × 850 mm", "Under shelf: Yes · Qty 1", "Back splash: Size 100 mm"]);
    expect(specLines(spec, "cm")[0]).toBe("Size: 120 × 60 × 85 cm");
    expect(specLines(spec.slice(1), "mm", { sizeFirst: false })[0]).toBe("Under shelf: Yes · Qty 1");
    const off = specFromForm({ sections: [{ title: "Back splash", fields: [{ label: "Location", kind: "select", value: "none", options: [{ value: "none", label: "No" }] }, { label: "Size", kind: "length_mm", value: 0 }] }] });
    expect(specLines(off, "mm", { sizeFirst: false })).toEqual(["Back splash: No"]);
    // Sink bowls are list rows: the section is never "No" because "Fill top with sink" is No.
    const yesNo = [{ value: "no", label: "No" }, { value: "yes", label: "Yes" }];
    const sinks = specFromForm({
      sections: [
        {
          title: "Sinks",
          fields: [
            { id: "fill_top_with_sink", label: "Fill Top With Sink", kind: "select", value: "no", options: yesNo },
            { id: "list:sinks:0:length", label: "Sink L", kind: "length_mm", value: 500 },
            { id: "list:sinks:0:width", label: "Sink W", kind: "length_mm", value: 500 },
            { id: "list:sinks:0:height", label: "Sink H", kind: "length_mm", value: 300 },
            { id: "list:sinks:0:thickness", label: "Sink thickness", kind: "select", value: "1.2", options: [{ value: "1.2", label: "1.2 mm" }] },
            { id: "list:sinks:0:qty", label: "Qty", kind: "number", value: 1 },
          ],
        },
      ],
    });
    expect(specLines(sinks, "mm", { sizeFirst: false })).toEqual(["Sinks: 500 × 500 × 300 mm · 1.2 mm · Qty 1"]);
  });
  it("stored items keep their spec; a bad spec is dropped", () => {
    const base = { id: "a", catalogSlug: "x", name: "X", path: "/p", summary: [], quantity: 1 };
    expect(parseStoredBag(JSON.stringify([{ ...base, spec: specFromForm(form) }]))[0]!.spec).toHaveLength(3);
    expect(parseStoredBag(JSON.stringify([{ ...base, spec: "nope" }]))[0]!.spec).toBeUndefined();
  });
});
