/**
 * "Common sizes" buttons on the quote form, per configurator. Sizes are the ones commercial kitchens
 * use most (work tables 24″ / 30″ deep, wall shelves 12-18″, racks 18-24″, hoods 36-48″ deep), and every
 * one is at most a sheet in stock (SHEETS) less 6″ each way (4′ × 8′ makes 42″ × 90″), so it is made
 * without a joint. Most fit 4′ × 8′; the long and deep ones need 5′ × 10′. size-presets.test.ts checks each.
 *
 * Values are millimetres, like the form; the buttons show them in the visitor's unit.
 */

export type SizePreset = Record<string, number>;

const inch = (n: number) => Math.round(n * 25.4);
/** length × width (depth) × height in inches. */
const lwh = (l: number, w: number, h: number): SizePreset => ({ length: inch(l), width: inch(w), height: inch(h) });

/** Table sizes: each length at 24″ and 30″ wide, 34″ high. */
const tables = (lengths: number[]): SizePreset[] => [24, 30].flatMap((w) => lengths.filter((l) => l > w).map((l) => lwh(l, w, 34)));

/** Stainless sheets in stock, short × long side in inches: 4′ × 8′, 5′ × 10′ and 1 m × 2 m. */
export const SHEETS = [
  { name: "4′ × 8′", short: 48, long: 96 },
  { name: "5′ × 10′", short: 60, long: 120 },
  { name: "1 m × 2 m", short: 1000 / 25.4, long: 2000 / 25.4 },
] as const;

export const SIZE_PRESETS: Record<string, SizePreset[]> = {
  // Tables are 24″ or 30″ wide. Lengths are the sheet less 6″ (no 48″ or 60″: a 48″ sheet makes 42″, a 60″ one 54″),
  // up to 90″ from 4′ × 8′ and 114″ from 5′ × 10′.
  "work-table": tables([36, 42, 54, 72, 90, 114]),
  "work-counter": tables([42, 54, 72, 90, 114]),
  "sink-table": tables([42, 54, 72, 90, 114]),
  // 17″ × 15″ is the usual wall hand sink.
  "hand-wash-sink": [lwh(17, 15, 34), lwh(20, 16, 34), lwh(24, 18, 34)],
  // Length × depth × bracket height. Shelf blank (L + 6″) × (D + 5″).
  "wall-shelf": [lwh(36, 12, 12), lwh(42, 12, 12), lwh(54, 12, 12), lwh(42, 15, 12), lwh(54, 15, 12), lwh(72, 15, 12), lwh(42, 18, 12), lwh(72, 18, 12), lwh(96, 15, 12), lwh(96, 18, 12)],
  // Body wraps top, back and bottom: (L + 2D + 6″) × H, so L + 2D stays within 90″ (114″ on 5′ × 10′).
  // Catalog wall cabinets are 15″ deep and about 28″ high.
  "wall-cabinet": [lwh(24, 15, 28), lwh(36, 15, 28), lwh(42, 15, 28), lwh(54, 15, 28), lwh(72, 15, 28), lwh(42, 12, 24)],
  // Length × depth × pillar height above the table.
  "over-shelf": [lwh(42, 12, 16), lwh(54, 12, 16), lwh(72, 12, 16), lwh(84, 12, 16), lwh(96, 12, 16), lwh(42, 18, 18), lwh(54, 18, 18)],
  // Shelf blank (L + 6″) × (D + 8″); 72″ posts.
  "storage-rack": [lwh(36, 18, 72), lwh(42, 18, 72), lwh(42, 24, 72), lwh(54, 24, 72), lwh(72, 24, 72)],
  // Table-height tray trolley (the catalog ones), then sheet-pan racks for 18″ × 26″ pans at half and full height.
  "tray-trolley": [lwh(36, 24, 36), lwh(20, 26, 38), lwh(20, 26, 70)],
  // Diameter × height; the side wraps π × D, so up to about 30″ across on one sheet.
  "waste-bin": [
    // About 15, 27, 33, 40 and 44 gallons.
    { diameter: inch(16), height: inch(24) },
    { diameter: inch(16), height: inch(32) },
    { diameter: inch(18), height: inch(32) },
    { diameter: inch(20), height: inch(30) },
    { diameter: inch(24), height: inch(32) },
  ],
  // Drain channels in metric runs (1 m × 2 m sheet): 150, 200 and 300 mm wide.
  "floor-grating": [
    { length: 1000, width: 150 },
    { length: 1000, width: 200 },
    { length: 1000, width: 300 },
    { length: 1500, width: 200 },
    { length: 2000, width: 200 },
    { length: 2000, width: 300 },
  ],
  // Length × depth × height. Depth at most 42″ (a 48″ sheet less 6″); long hoods are made in panels.
  "exhaust-hood": [lwh(42, 36, 24), lwh(72, 36, 24), lwh(96, 42, 24), lwh(120, 42, 24), lwh(144, 42, 24)],
  // The three catalog grease traps: small, medium (one bucket) and large (two).
  "grease-trap": [lwh(22, 15, 12), lwh(24, 18, 18), lwh(48, 24, 24)],
};

/**
 * Catalog products whose configurator is shared with bigger things: their own sizes instead of the
 * configurator's (a mop sink uses the sink table, but is never 72″ long).
 */
export const PRODUCT_SIZE_PRESETS: Record<string, SizePreset[]> = {
  "mop-sink": [lwh(24, 24, 24), lwh(18, 18, 24)],
  "stainless-steel-cylindrical-container-25-dia-x-32-height-with-half-open-lid-heavy-duty-hinges": [{ diameter: inch(25), height: inch(32) }],
};

/** Other values a product size sets with it, by the same position (a smaller mop sink gets a smaller bowl). */
const PRODUCT_PRESET_WITH: Record<string, Record<string, unknown>[]> = {
  "mop-sink": [{ sinks: [{ length: 500, width: 500, height: 300 }] }, { sinks: [{ length: 380, width: 380, height: 300 }] }],
};

/** The other values a product's size button sets (none for configurator sizes). */
export function presetWith(catalogSlug: string | undefined, preset: SizePreset): Record<string, unknown> {
  const sizes = own(PRODUCT_SIZE_PRESETS, catalogSlug);
  const i = sizes ? sizes.findIndex((p) => presetActive(preset, p)) : -1;
  return i >= 0 ? (own(PRODUCT_PRESET_WITH, catalogSlug)?.[i] ?? {}) : {};
}

const own = <T,>(o: Record<string, T>, k: string | null | undefined): T | null => (k && Object.prototype.hasOwnProperty.call(o, k) ? o[k]! : null);

/** Presets for a product page: the product's own sizes, else its configurator's; only the sizes its form has. */
export function presetsFor(quoteSlug: string | null | undefined, fieldIds: string[], catalogSlug?: string): SizePreset[] {
  const list = own(PRODUCT_SIZE_PRESETS, catalogSlug) ?? own(SIZE_PRESETS, quoteSlug);
  if (!list) return [];
  const have = new Set(fieldIds);
  return list.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => have.has(k)))).filter(
    (p) => Object.keys(p).length > 0
  );
}

/** Is the form already at this size (within a millimetre)? */
export function presetActive(preset: SizePreset, values: Record<string, unknown>): boolean {
  return Object.entries(preset).every(([k, v]) => typeof values[k] === "number" && Math.abs((values[k] as number) - v) <= 1);
}
