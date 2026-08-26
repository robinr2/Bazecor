import { describe, expect, it, vi } from "vitest";

// The parser logs through electron-log, which needs an Electron renderer.
vi.mock("electron-log/renderer", () => ({
  default: { info: () => {}, warn: () => {}, error: () => {}, verbose: () => {} },
}));

// eslint-disable-next-line import/first
import {
  packSuperkeyTiming,
  parseSuperkeysRaw,
  serializeSuperkeys,
  unpackSuperkeyTiming,
} from "./superkeys";

// A map as firmware 2.2 returns it: six values per superkey, the whole array,
// unused superkeys filled with 65535. Superkey 8 carries a per-key timing of
// prior 115 and hold 254, which packs to 29694.
const groups = [
  [300, 17452, 1, 1, 1, 0],
  [42, 224, 1, 1, 1, 0],
  [40, 225, 1, 1, 1, 0],
  [44, 225, 1, 1, 1, 0],
  [41, 224, 1, 1, 1, 0],
  [42, 225, 1, 1, 1, 0],
  [41, 225, 1, 1, 1, 0],
  [40, 224, 1, 1, 1, 0],
  [44, 224, 1, 1, 1, 29694],
  [300, 227, 1, 1, 1, 0],
  [1, 17452, 17453, 1, 1, 0],
  [74, 226, 1, 1, 1, 0],
  [77, 230, 1, 1, 1, 0],
  [0, 65535, 65535, 65535, 65535, 65535],
  [65535, 65535, 65535, 65535, 65535, 65535],
];
const deviceMap = groups.flat().join(" ");

describe("packing the per-key timing", () => {
  it("splits the slot into the two byte fields", () => {
    expect(unpackSuperkeyTiming(29694)).toEqual({ minPrior: 115, minHold: 254 });
  });

  it("reads the idle markers of the map as no override", () => {
    expect(unpackSuperkeyTiming(0)).toEqual({ minPrior: 0, minHold: 0 });
    expect(unpackSuperkeyTiming(1)).toEqual({ minPrior: 0, minHold: 0 });
    expect(unpackSuperkeyTiming(65535)).toEqual({ minPrior: 0, minHold: 0 });
  });

  it("joins the two fields back into one slot", () => {
    expect(packSuperkeyTiming(115, 254)).toBe(29694);
    expect(packSuperkeyTiming(0, 0)).toBe(0);
  });

  it("refuses pairs that collide with an idle marker", () => {
    expect(packSuperkeyTiming(0, 1)).toBe(0);
    expect(packSuperkeyTiming(255, 255)).toBe(0);
  });

  it("survives a round trip for every allowed pair", () => {
    for (let prior = 0; prior <= 255; prior += 1) {
      for (const hold of [0, 1, 40, 50, 128, 254, 255]) {
        const raw = packSuperkeyTiming(prior, hold);
        if (raw === 0) continue;
        expect(unpackSuperkeyTiming(raw)).toEqual({ minPrior: prior, minHold: hold });
      }
    }
  });
});

describe("reading a map with a fixed stride", () => {
  const parsed = parseSuperkeysRaw(deviceMap, [], true);

  it("stops at the first unused superkey", () => {
    expect(parsed).toHaveLength(13);
  });

  it("keeps the five actions of each superkey", () => {
    expect(parsed[8].actions).toEqual([44, 224, 1, 1, 1]);
    expect(parsed[10].actions).toEqual([1, 17452, 17453, 1, 1]);
  });

  it("reads the per-key timing", () => {
    expect(parsed[8].minPrior).toBe(115);
    expect(parsed[8].minHold).toBe(254);
  });

  it("leaves every other superkey on the global values", () => {
    parsed.filter((_, index) => index !== 8).forEach(superkey => {
      expect(superkey.minPrior).toBe(0);
      expect(superkey.minHold).toBe(0);
    });
  });
});

describe("writing a map with a fixed stride", () => {
  it("keeps the per-key timing through a read and a write", () => {
    const parsed = parseSuperkeysRaw(deviceMap, [], true);
    const written = serializeSuperkeys(parsed, true).split(" ").map(Number);

    // Thirteen superkeys plus one group that closes the list.
    expect(written).toHaveLength(14 * 6);
    expect(written.slice(8 * 6, 9 * 6)).toEqual([44, 224, 1, 1, 1, 29694]);
    expect(written.slice(13 * 6)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it("reads back what it wrote", () => {
    const parsed = parseSuperkeysRaw(deviceMap, [], true);
    const again = parseSuperkeysRaw(serializeSuperkeys(parsed, true), [], true);
    expect(again).toHaveLength(13);
    expect(again[8].minPrior).toBe(115);
    expect(again[8].minHold).toBe(254);
    expect(again.map(s => s.actions)).toEqual(parsed.map(s => s.actions));
  });

  it("writes a zero into the slot when no timing is set", () => {
    const written = serializeSuperkeys([{ actions: [44, 224, 1, 1, 1], name: "", id: 0 }], true)
      .split(" ")
      .map(Number);
    expect(written.slice(0, 6)).toEqual([44, 224, 1, 1, 1, 0]);
  });
});

describe("the older format stays unchanged", () => {
  // Five actions and a zero separator per superkey, closed by a second zero.
  const legacyMap = "44 224 1 1 1 0 42 225 1 1 1 0 0";

  it("reads superkeys separated by a zero", () => {
    const parsed = parseSuperkeysRaw(legacyMap, []);
    expect(parsed[0].actions).toEqual([44, 224, 1, 1, 1]);
    expect(parsed[1].actions).toEqual([42, 225, 1, 1, 1]);
  });

  it("writes the separator and drops any timing", () => {
    const written = serializeSuperkeys(
      [{ actions: [44, 224, 1, 1, 1], name: "", id: 0, minPrior: 115, minHold: 254 }],
      false,
    );
    expect(written).toBe("44 224 1 1 1 0 0");
  });
});
