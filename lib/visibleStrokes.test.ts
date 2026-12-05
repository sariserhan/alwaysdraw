import { describe, expect, it } from "vitest";
import { getVisibleStrokes } from "./visibleStrokes";
import type { ServerStroke } from "./types";

function stroke(id: string, sequence: number, tiles?: string[], mode: "draw" | "erase" = "draw"): ServerStroke {
  return { clientStrokeId: id, clientId: "test", sequence, tiles, mode, points: [{ x: 0, y: 0 }], color: "#000", width: 10, clientTimestamp: 0, serverTimestamp: 0 };
}

describe("getVisibleStrokes", () => {
  const draw = stroke("draw", 1, ["a", "b"]);
  const legacy = stroke("legacy", 2);
  const erase = stroke("erase", 3, ["a"], "erase");
  const emptyTiles = stroke("empty", 4, []);
  const offscreen = stroke("offscreen", 5, ["c"]);
  const strokes = [draw, legacy, erase, emptyTiles, offscreen];
  const index = new Map([["a", [draw, erase]], ["b", [draw]], ["c", [offscreen]]]);
  const untiled = new Map([[legacy.clientStrokeId, legacy], [emptyTiles.clientStrokeId, emptyTiles]]);

  it("preserves eraser order and untiled strokes while deduplicating visible buckets", () => {
    expect(getVisibleStrokes(strokes, index, untiled, ["b", "a"])).toEqual([draw, legacy, erase, emptyTiles]);
  });

  it("only reads visible buckets for a small viewport", () => {
    // Iterating the full wall here would undo the benefit of the tile index.
    const unreadable = new Proxy(strokes, { get() { throw new Error("full-wall scan"); } });
    expect(getVisibleStrokes(unreadable, index, untiled, ["a"])).toEqual([draw, legacy, erase, emptyTiles]);
  });

  it("keeps broad-view culling equivalent to indexed culling", () => {
    expect(getVisibleStrokes(strokes, index, untiled, ["a", "b", "empty"])).toEqual([draw, legacy, erase, emptyTiles]);
  });

  it("renders untiled boards and handles views outside the world", () => {
    expect(getVisibleStrokes([legacy], new Map(), new Map([["legacy", legacy]]), [])).toEqual([legacy]);
    expect(getVisibleStrokes(strokes, index, untiled, [])).toEqual([legacy, emptyTiles]);
  });
});
