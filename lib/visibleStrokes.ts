import type { ServerStroke } from "./types";

/** Keep paint/erase order while reading only the visible tile buckets. Old
 * strokes without tiles must still render, and multi-tile strokes paint once. */
export function getVisibleStrokes(
  strokes: ServerStroke[],
  byTile: ReadonlyMap<string, ServerStroke[]>,
  untiled: ReadonlyMap<string, ServerStroke>,
  tileKeys: string[],
): ServerStroke[] {
  if (tileKeys.length >= byTile.size) {
    const visible = new Set(tileKeys);
    return strokes.filter(s => !s.tiles?.length || s.tiles.some(tile => visible.has(tile)));
  }
  const candidates = new Map(untiled);
  for (const key of tileKeys) {
    for (const stroke of byTile.get(key) ?? []) candidates.set(stroke.clientStrokeId, stroke);
  }
  return [...candidates.values()].sort((a, b) => a.sequence - b.sequence);
}
