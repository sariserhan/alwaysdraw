import { describe, it, expect, vi, afterEach } from "vitest";
import { worldToScreen } from "./coordinates";
import {
  createStrokeCacheFrame,
  strokeCacheCovers,
  strokeCacheDrawRect,
  STROKE_CACHE_MARGIN,
  StrokeCache,
} from "./strokeCache";

const W = 1000;
const H = 600;
const base = { x: 5000, y: 5000, zoom: 0.5 };

describe("strokeCache", () => {
  it("draws a world point at the same screen position the live camera would", () => {
    const frame = createStrokeCacheFrame(base, W, H);
    const camera = { x: 5100, y: 4950, zoom: 0.6 };
    const world = { x: 5210, y: 4880 };

    const onScreen = worldToScreen(world.x, world.y, camera, W, H);
    const inCache = worldToScreen(world.x, world.y, frame.camera, frame.cacheWidth, frame.cacheHeight);
    const rect = strokeCacheDrawRect(frame, camera, W, H);
    const scale = (rect.dw / frame.cacheWidth);

    expect(rect.dx + inCache.x * scale).toBeCloseTo(onScreen.x, 6);
    expect(rect.dy + inCache.y * scale).toBeCloseTo(onScreen.y, 6);
  });

  it("covers small pans and zooms out, and draws the cache at the same place when unchanged", () => {
    const frame = createStrokeCacheFrame(base, W, H);
    expect(strokeCacheCovers(frame, base, W, H)).toBe(true);
    expect(strokeCacheCovers(frame, { ...base, x: base.x + 100 }, W, H)).toBe(true);
    expect(strokeCacheCovers(frame, { ...base, zoom: base.zoom * 0.7 }, W, H)).toBe(true);
  });

  it("stops covering once the viewport pans past the margin", () => {
    const frame = createStrokeCacheFrame(base, W, H);
    const pastEdge = base.x + (W / 2) * (1 + STROKE_CACHE_MARGIN) / base.zoom + 10;
    expect(strokeCacheCovers(frame, { ...base, x: pastEdge }, W, H)).toBe(false);
  });

  it("keeps reusing pixels throughout a deep zoom until the gesture settles", () => {
    const frame = createStrokeCacheFrame(base, W, H);
    expect(strokeCacheCovers(frame, { ...base, zoom: base.zoom * 1.4 }, W, H)).toBe(true);
    expect(strokeCacheCovers(frame, { ...base, zoom: base.zoom * 16 }, W, H)).toBe(true);
  });

  it("stops covering when the viewport is resized", () => {
    const frame = createStrokeCacheFrame(base, W, H);
    expect(strokeCacheCovers(frame, base, W + 1, H)).toBe(false);
  });
});

describe("StrokeCache reuse", () => {
  afterEach(() => vi.unstubAllGlobals());

  function setup() {
    const cachedContext = { setTransform: vi.fn(), drawImage: vi.fn() };
    const cachedCanvas = { width: 0, height: 0, getContext: () => cachedContext };
    vi.stubGlobal("document", { createElement: () => cachedCanvas });
    const ctx = { canvas: { width: W * 2, height: H * 2 }, drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    return { ctx, cachedContext, cache: new StrokeCache(), paint: vi.fn() };
  }

  it("uses the already-painted committed layer for the first and subsequent zoom frames", () => {
    const { ctx, cachedContext, cache, paint } = setup();
    cache.capture(ctx, base, W, H, 2);
    for (const zoom of [0.6, 1, 2, 8]) cache.draw(ctx, { ...base, zoom }, W, H, 2, paint);
    expect(cachedContext.drawImage).toHaveBeenCalledWith(ctx.canvas, 0, 0);
    expect(paint).not.toHaveBeenCalled();
    expect(ctx.drawImage).toHaveBeenCalledTimes(4);
  });

  it("rebuilds for exposed space, changed artwork, and a new pixel ratio", () => {
    const { ctx, cache, paint } = setup();
    cache.capture(ctx, base, W, H, 2);
    const panned = { ...base, x: base.x + W * 4 };
    cache.draw(ctx, panned, W, H, 2, paint);
    expect(paint).toHaveBeenCalledTimes(1);
    cache.draw(ctx, panned, W, H, 2, paint);
    expect(paint).toHaveBeenCalledTimes(1);
    cache.invalidate();
    cache.draw(ctx, panned, W, H, 2, paint);
    expect(paint).toHaveBeenCalledTimes(2);
    cache.draw(ctx, panned, W, H, 1, paint);
    expect(paint).toHaveBeenCalledTimes(3);
  });
});
