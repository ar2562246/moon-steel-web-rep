/**
 * Length units the visitor can see and type in. Sizes always travel to the quote service in
 * millimetres; only what is shown and typed changes.
 */
export const LENGTH_UNITS = ["mm", "cm", "m", "in", "ft"] as const;
export type LengthUnit = (typeof LENGTH_UNITS)[number];

const MM_PER: Record<LengthUnit, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };
const DECIMALS: Record<LengthUnit, number> = { mm: 0, cm: 1, m: 3, in: 2, ft: 2 };
export const UNIT_LABEL: Record<LengthUnit, string> = { mm: "mm", cm: "cm", m: "m", in: "in", ft: "ft" };

export function isLengthUnit(v: unknown): v is LengthUnit {
  return typeof v === "string" && (LENGTH_UNITS as readonly string[]).includes(v);
}

/** Millimetres → the number shown in `unit` (rounded for reading, trailing zeros dropped). */
export function fromMm(mm: number, unit: LengthUnit): number {
  const f = 10 ** DECIMALS[unit];
  return Math.round((mm / MM_PER[unit]) * f) / f;
}

/** A number typed in `unit` → whole millimetres. */
export function toMm(value: number, unit: LengthUnit): number {
  return Math.round(value * MM_PER[unit]);
}

export function formatLength(mm: number, unit: LengthUnit): string {
  return `${fromMm(mm, unit)} ${UNIT_LABEL[unit]}`;
}

/** "1200 × 600 × 850 mm" */
export function formatSize(mms: number[], unit: LengthUnit): string {
  return `${mms.map((n) => fromMm(n, unit)).join(" × ")} ${UNIT_LABEL[unit]}`;
}
