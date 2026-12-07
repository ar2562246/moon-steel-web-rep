import { describe, expect, it } from "vitest";
import { QUOTE_PRODUCTS } from "./products";
import { PRODUCT_SIZE_PRESETS, presetActive, presetsFor, presetWith, SHEETS, SIZE_PRESETS } from "./size-presets";

const IN = 25.4;
/**
 * Shop rule: a size is at most the sheet less 6″ each way (4′ × 8′ → 42″ × 90″, 5′ × 10′ → 54″ × 114″,
 * 1 m × 2 m → about 33″ × 73″). All of a size's flat parts must fit one sheet in stock.
 */
const MARGIN = 6;
const fitsOne = (parts: [number, number][]) =>
  SHEETS.some((s) => parts.every(([a, b]) => Math.min(a, b) <= s.short - MARGIN + 0.05 && Math.max(a, b) <= s.long - MARGIN + 0.05));
const inches = (mm: number | undefined) => (mm ?? 0) / IN;
const plan = (p: Record<string, number>): [number, number] => [inches(p.length), inches(p.width)];

/** The flat parts of each configurator that come from one sheet. */
const PARTS: Record<string, (p: Record<string, number>) => [number, number][]> = {
  "work-table": (p) => [plan(p)],
  "work-counter": (p) => [plan(p)],
  "sink-table": (p) => [plan(p)],
  "hand-wash-sink": (p) => [plan(p)],
  "wall-shelf": (p) => [plan(p)],
  // The body wraps top, back and bottom in one piece.
  "wall-cabinet": (p) => [plan(p), [inches(p.length) + 2 * inches(p.width), inches(p.height)]],
  "over-shelf": (p) => [plan(p)],
  "storage-rack": (p) => [plan(p)],
  "tray-trolley": (p) => [plan(p)],
  // The side is rolled from one piece π × D long.
  "waste-bin": (p) => [[Math.PI * inches(p.diameter), inches(p.height)]],
  "floor-grating": (p) => [plan(p)],
  // Long hoods are made in panels: the depth and the sides must fit.
  "exhaust-hood": (p) => [[inches(p.width), 1], [inches(p.width), inches(p.height)]],
  "grease-trap": (p) => [plan(p), [inches(p.length), inches(p.height)]],
};

describe("size presets", () => {
  it("product sizes fit a sheet too", () => {
    for (const [slug, presets] of Object.entries(PRODUCT_SIZE_PRESETS)) {
      const quote = QUOTE_PRODUCTS[slug]?.quote;
      expect(quote, slug).toBeTruthy();
      for (const p of presets) expect(fitsOne(PARTS[quote!]!(p)), `${slug} ${JSON.stringify(p)}`).toBe(true);
    }
  });

  it("no 48″ or 60″ lengths: a 48″ sheet makes 42″, a 60″ one 54″", () => {
    for (const [slug, presets] of Object.entries(SIZE_PRESETS)) {
      if (slug === "floor-grating" || slug === "grease-trap") continue; // metric; catalog trap sizes
      for (const p of presets) for (const k of ["length", "width"]) expect([1219, 1524], `${slug} ${k}`).not.toContain(p[k]);
    }
  });

  it("every catalog product starts at one of its size buttons", () => {
    for (const [slug, link] of Object.entries(QUOTE_PRODUCTS)) {
      const sizes = presetsFor(link.quote, ["length", "width", "height", "diameter"], slug);
      expect(sizes.some((p) => presetActive(p, link.preset ?? {})), slug).toBe(true);
    }
  });

  it("every configurator with presets has a sheet check", () => {
    expect(Object.keys(SIZE_PRESETS).sort()).toEqual(Object.keys(PARTS).sort());
  });

  for (const [slug, presets] of Object.entries(SIZE_PRESETS)) {
    it(`${slug}: every size is cut from a sheet in stock`, () => {
      for (const p of presets) {
        const parts = PARTS[slug]!(p);
        expect(fitsOne(parts), `${slug} ${JSON.stringify(p)} needs ${parts.map(([a, b]) => `${a.toFixed(1)}″ × ${b.toFixed(1)}″`).join(", ")}`).toBe(true);
      }
    });
  }

  it("keeps only the sizes the form has, and knows the current one", () => {
    expect(presetsFor("floor-grating", ["length", "width", "height"])[0]).toEqual({ length: 1000, width: 150 });
    expect(presetsFor("work-table", ["length", "width"])[0]).toEqual({ length: 914, width: 610 });
    expect(presetsFor("unknown", ["length"])).toEqual([]);
    expect(presetsFor(null, ["length"])).toEqual([]);
    expect(presetsFor("sink-table", ["length", "width", "height"], "mop-sink")).toEqual([
      { length: 610, width: 610, height: 610 },
      { length: 457, width: 457, height: 610 },
    ]);
    expect(presetsFor("sink-table", ["length"], "some-other-sink")[0]).toEqual({ length: 1067 });
    expect(presetWith("mop-sink", { length: 457, width: 457, height: 610 })).toEqual({ sinks: [{ length: 380, width: 380, height: 300 }] });
    expect(presetWith("stainless-steel-work-table", { length: 1067, width: 610 })).toEqual({});
    expect(presetActive({ length: 1219, width: 610 }, { length: 1219.4, width: 610, height: 864 })).toBe(true);
    expect(presetActive({ length: 1219, width: 610 }, { length: 1524, width: 610 })).toBe(false);
  });

  it("keeps 6″ off every sheet (the check is real)", () => {
    expect(fitsOne([[90, 42]])).toBe(true);
    expect(fitsOne([[114, 54]])).toBe(true);
    expect(fitsOne([[115, 30]])).toBe(false);
    expect(fitsOne([[90, 55]])).toBe(false);
  });
});
