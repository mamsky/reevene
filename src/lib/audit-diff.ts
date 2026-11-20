function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Top-level keys whose value differs between two row snapshots.
 *
 * Used to shrink audit snapshots so a single-field edit does not store the
 * whole row twice. Comparison is by JSON serialisation, which is stable for
 * drizzle rows because both sides come from the same column mapper; it is a
 * heuristic, not a deep structural diff, so a reordered nested object counts as
 * a change. That errs toward logging more, never less.
 */
export function diffFields(before: unknown, after: unknown): string[] {
  if (!isPlainObject(before) || !isPlainObject(after)) {
    return [];
  }

  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
  const changed: string[] = [];

  for (const key of keys) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changed.push(key);
    }
  }

  return changed.sort();
}

/**
 * Reduces a before/after pair to only the fields that actually changed.
 *
 * Returns the pair untouched when either side is missing or not a plain object,
 * because there is nothing to compare against.
 */
export function changedFieldsOnly(
  before: unknown,
  after: unknown,
): { before: unknown; after: unknown } {
  if (!isPlainObject(before) || !isPlainObject(after)) {
    return { before, after };
  }

  const changed = new Set(diffFields(before, after));
  if (changed.size === 0) {
    return { before: undefined, after: undefined };
  }

  const pick = (source: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(source).filter(([key]) => changed.has(key)),
    );

  return { before: pick(before), after: pick(after) };
}
