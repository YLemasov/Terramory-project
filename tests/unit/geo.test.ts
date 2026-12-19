import { describe, expect, it } from "vitest";
import { approximateLocation, crossesAntimeridian, parseBBox, publicPosition } from "@/lib/geo";

describe("approximateLocation", () => {
  it("moves the point, but stays within ~2 km", () => {
    const exact = { lat: 56.9512345, lng: 24.1134567 };
    const a = approximateLocation(exact.lat, exact.lng);
    expect(a.lat).not.toBe(exact.lat);
    expect(Math.abs(a.lat - exact.lat)).toBeLessThan(0.02);
    expect(Math.abs(a.lng - exact.lng)).toBeLessThan(0.04);
  });

  it("is deterministic and snaps nearby points to the same cell", () => {
    const a = approximateLocation(56.9512, 24.1134);
    const b = approximateLocation(56.9514, 24.1136);
    expect(a).toEqual(b);
    expect(approximateLocation(56.9512, 24.1134)).toEqual(a);
  });

  it("keeps results valid near the poles and the antimeridian", () => {
    for (const [lat, lng] of [[89.99, 179.99], [-89.99, -179.99], [0, 180], [70, -180]]) {
      const r = approximateLocation(lat, lng);
      expect(r.lat).toBeGreaterThanOrEqual(-90);
      expect(r.lat).toBeLessThanOrEqual(90);
      expect(r.lng).toBeGreaterThanOrEqual(-180);
      expect(r.lng).toBeLessThanOrEqual(180);
    }
  });

  it("publicPosition keeps exact points (rounded)", () => {
    expect(publicPosition(1.23456789, 2.3456789, "EXACT")).toEqual({ lat: 1.234568, lng: 2.345679 });
  });
});

describe("parseBBox", () => {
  it("parses a normal box", () => {
    expect(parseBBox("10,20,30,40")).toEqual({ west: 10, south: 20, east: 30, north: 40 });
  });
  it("rejects malformed input", () => {
    expect(parseBBox("1,2,3")).toBeNull();
    expect(parseBBox("a,b,c,d")).toBeNull();
    expect(parseBBox("0,50,10,40")).toBeNull();
    expect(parseBBox(null)).toBeNull();
  });
  it("treats boxes wider than the world as the whole world", () => {
    expect(parseBBox("-300,-10,300,10")).toEqual({ west: -180, south: -10, east: 180, north: 10 });
  });
  it("normalises wrapped longitudes and detects antimeridian crossing", () => {
    const b = parseBBox("170,-10,190,10")!;
    expect(b.west).toBe(170);
    expect(b.east).toBe(-170);
    expect(crossesAntimeridian(b)).toBe(true);
  });
});
