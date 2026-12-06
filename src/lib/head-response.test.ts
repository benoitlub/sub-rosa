import {describe, expect, it} from "vitest";
import {headAngles, headBlend, smoothHeadPose} from "./head-response";

describe("open-window head response", () => {
  it("strengthens rotations without changing sign or using depth", () => {
    expect(headAngles([1, 1, 1], false)).toEqual([.155, -.115]);
    expect(headAngles([1, -1, 1], false)).toEqual([.155, -.115]);
    expect(headAngles([-3, 0, -3], false)).toEqual([-.155, .115]);
    expect(headAngles([1, 1, 1], true)).toEqual([0, 0]);
    expect(headAngles(null, false)).toEqual([0, 0]);
  });
  it("keeps subtle movements soft and tracks a new viewing direction sooner", () => {
    const tiny = smoothHeadPose([0, 0, 0], [.05, 0, 0]);
    expect(tiny[0]).toBeLessThan(.008);
    const changed = smoothHeadPose([.65, 0, 0], [-.65, 0, 0]);
    expect(changed[0]).toBeLessThan(.65 - 1.3 * .13);
    expect(changed[0]).toBeGreaterThan(-.65);
    const next = smoothHeadPose(changed, [-.65, 0, 0]);
    expect(next[0]).toBeLessThan(changed[0]);
    expect(next[0]).toBeGreaterThan(-.65);
  });
  it("speeds up normal frames and bounds a late frame", () => {
    expect(headBlend(1 / 60)).toBeGreaterThan(1 - Math.exp(-8 / 60));
    expect(headBlend(0)).toBe(0);
    expect(headBlend(1)).toBe(headBlend(.07));
  });
});
