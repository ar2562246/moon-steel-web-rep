import { formatLength, formatSize, type LengthUnit } from "@/lib/quote/units";

/** One chosen option, kept in the bag so it can be shown in any unit later. */
export type SpecPart = { id?: string; label: string; kind: "length_mm" | "number" | "select"; value: number | string; text?: string };
export type SpecSection = { title: string; parts: SpecPart[] };

type FormLike = { sections: { title: string; fields: { id?: string; label: string; kind: SpecPart["kind"]; value: string | number; options?: { value: string; label: string }[] }[] }[] };

/** The whole configuration (every section, every field) as plain parts. */
export function specFromForm(form: FormLike): SpecSection[] {
  return form.sections.map((s) => ({
    title: s.title,
    parts: s.fields.map((f) => ({
      ...(f.id ? { id: f.id } : {}),
      label: f.label,
      kind: f.kind,
      value: f.value,
      ...(f.kind === "select" ? { text: f.options?.find((o) => o.value === String(f.value))?.label ?? (String(f.value) || "None") } : {}),
    })),
  }));
}

function partText(p: SpecPart, unit: LengthUnit): string {
  if (p.kind === "length_mm") return formatLength(Number(p.value), unit);
  if (p.kind === "select") return p.text ?? String(p.value);
  return String(p.value);
}

const isNo = (p: SpecPart | undefined) => p?.kind === "select" && ["no", "none", ""].includes(String(p.value));
/** A row of a list (a sink bowl): "list:sinks:0:length". */
const isRow = (p: SpecPart) => p.id?.startsWith("list:") ?? false;

/**
 * One line per section: "Size: 1200 × 600 × 850 mm", "Under shelf: Yes · SS304 · 1.2 mm · Qty 1".
 * A section switched off (its first choice is No) shows just "No". A section with list rows (sink bowls)
 * is never off: each row shows as "500 × 500 × 300 mm · SS304 · 1.2 mm · Qty 1".
 */
export function specLines(spec: SpecSection[], unit: LengthUnit, opts: { sizeFirst?: boolean } = {}): string[] {
  return spec.map((s, i) => {
    const lengths = s.parts.filter((p) => p.kind === "length_mm");
    const sizeFirst = (opts.sizeFirst ?? true) && i === 0 && lengths.length >= 2;
    const rest = sizeFirst ? s.parts.filter((p) => p.kind !== "length_mm") : s.parts;
    // A part switched off (its first choice is No / None): just say so.
    const first = s.parts[0];
    const rows = s.parts.filter(isRow);
    if (rows.length) return `${s.title}: ${rowsText(s.parts, unit)}`;
    if (!sizeFirst && isNo(first)) return `${s.title}: ${partText(first!, unit)}`;
    const bits: string[] = [];
    if (sizeFirst) bits.push(formatSize(lengths.map((p) => Number(p.value)), unit));
    for (const p of rest) {
      const text = partText(p, unit);
      bits.push(p.label.toLowerCase() === s.title.toLowerCase() ? text : `${p.label} ${text}`);
    }
    return `${sizeFirst ? "Size" : s.title}: ${bits.join(" · ")}`;
  });
}

/** A section with list rows: options left at No are skipped, each row's sizes are joined as one size. */
function rowsText(parts: SpecPart[], unit: LengthUnit): string {
  const rows = new Map<string, SpecPart[]>();
  const other: string[] = [];
  for (const p of parts) {
    if (!isRow(p)) {
      if (!isNo(p)) other.push(`${p.label} ${partText(p, unit)}`);
      continue;
    }
    const key = p.id!.split(":").slice(0, 3).join(":");
    rows.set(key, [...(rows.get(key) ?? []), p]);
  }
  const rowText = [...rows.values()].map((r) => {
    const lengths = r.filter((p) => p.kind === "length_mm");
    const rest = r.filter((p) => p.kind !== "length_mm").map((p) => (p.kind === "number" ? `${p.label} ${partText(p, unit)}` : partText(p, unit)));
    return [lengths.length ? formatSize(lengths.map((p) => Number(p.value)), unit) : null, ...rest].filter(Boolean).join(" · ");
  });
  return [...other, ...rowText].join("; ") || "No";
}
