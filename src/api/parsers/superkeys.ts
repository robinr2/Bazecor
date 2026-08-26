import log from "electron-log/renderer";
import { SuperkeysType } from "@Renderer/types/superkeys";

// A superkey has five actions: tap, hold, tap and hold, double tap, double tap
// and hold.
export const SUPERKEY_ACTION_SLOTS = 5;

// Firmware 2.2 and later stores six values per superkey. The sixth value is
// unused by stock firmware, which writes a zero there. Patched firmware reads it
// as a per-key timing pair.
export const SUPERKEY_MAP_STRIDE = 6;

// The map uses these raw values to mark an action or a slot as unused.
const IDLE_VALUES = [0, 1, 65535];

const isIdle = (value: number) => IDLE_VALUES.includes(value);

/**
 * Split the sixth slot of a superkey into the two timing values it carries.
 *
 * The high byte is the minimum prior interval, the low byte is the minimum hold
 * time, both in milliseconds. A field of zero means that the global value of
 * that setting stays in use.
 */
export const unpackSuperkeyTiming = (raw: number) => {
  if (isIdle(raw)) return { minPrior: 0, minHold: 0 };
  return { minPrior: (raw >> 8) & 0xff, minHold: raw & 0xff };
};

/**
 * Join the two timing values into the single value of the sixth slot.
 *
 * Returns zero when the pair carries no information, or when it would collide
 * with one of the idle markers of the map.
 */
export const packSuperkeyTiming = (minPrior = 0, minHold = 0) => {
  const raw = ((minPrior & 0xff) << 8) | (minHold & 0xff);
  return isIdle(raw) ? 0 : raw;
};

const applyStoredNames = (superkeys: SuperkeysType[], stored: SuperkeysType[]) =>
  superkeys.map((superky, i) => {
    const superk = superky;
    if (stored.length > i && stored.length > 0) {
      superk.name = stored[i].name;
    }
    return superk;
  });

/**
 * Read the superkey map of firmware that stores a fixed number of values per
 * superkey.
 *
 * The stride is fixed, so the sixth slot cannot be mistaken for a separator.
 * The list ends at the first superkey whose tap and hold actions are both
 * unused.
 */
const parseFixedStride = (raw: string, stored: SuperkeysType[]) => {
  const values = raw.split(" ").map(Number);
  const superkeys: SuperkeysType[] = [];

  for (let offset = 0; offset + SUPERKEY_MAP_STRIDE <= values.length; offset += SUPERKEY_MAP_STRIDE) {
    const group = values.slice(offset, offset + SUPERKEY_MAP_STRIDE);
    if (isIdle(group[0]) && isIdle(group[1])) break;
    const { minPrior, minHold } = unpackSuperkeyTiming(group[SUPERKEY_ACTION_SLOTS]);
    superkeys.push({
      actions: group.slice(0, SUPERKEY_ACTION_SLOTS),
      name: "",
      id: superkeys.length,
      minPrior,
      minHold,
    });
  }

  if (superkeys.length === 0) {
    log.warn("Discarded Superkeys, the map holds no configured superkey", raw.length);
    return [];
  }

  return applyStoredNames(superkeys, stored);
};

/**
 * Read the superkey map.
 *
 * @param raw The answer of the superkeys.map command.
 * @param stored The superkeys of this neuron, used for the names.
 * @param fixedStride True for firmware that stores six values per superkey.
 *   Pass the sk20 capability flag here. The default keeps the older behaviour,
 *   where a zero separates the superkeys.
 */
export const parseSuperkeysRaw = (raw: string, stored: SuperkeysType[], fixedStride = false) => {
  if (fixedStride) return parseFixedStride(raw, stored);

  const superArray = raw.split(" 0 0")[0].split(" ").map(Number);

  let superkey: number[] = [];
  const superkeys: SuperkeysType[] = [];
  let iter = 0;
  let superindex = 0;

  if (superArray.length < 1) {
    log.warn("Discarded Superkeys due to short length of string", raw, raw.length);
    return [];
  }
  while (superArray.length > iter) {
    if (superArray[iter] === 0) {
      superkeys[superindex] = { actions: superkey, name: "", id: superindex };
      superindex += 1;
      superkey = [];
    } else {
      superkey.push(superArray[iter]);
    }
    iter += 1;
  }
  superkeys[superindex] = { actions: superkey, name: "", id: superindex };

  if (superkeys[0].actions.length === 0 || superkeys[0].actions.length > SUPERKEY_ACTION_SLOTS) {
    log.warn(`Superkeys were empty`);
    return [];
  }

  const finalSuper = applyStoredNames(superkeys, stored);
  log.info("final superkeys", finalSuper);
  return finalSuper;
};

const paddedActions = (superkey: SuperkeysType) => {
  const actions = superkey.actions.map(act => (act === 0 || act === null || act === undefined ? 1 : act));
  if (actions.length < SUPERKEY_ACTION_SLOTS) {
    return actions.concat(Array(SUPERKEY_ACTION_SLOTS - actions.length).fill(1));
  }
  return actions.slice(0, SUPERKEY_ACTION_SLOTS);
};

/**
 * Write the superkey map.
 *
 * @param superkeys The superkeys to send.
 * @param fixedStride True for firmware that stores six values per superkey. In
 *   that mode the per-key timing of each superkey is kept. The default keeps the
 *   older behaviour, where a zero separates the superkeys and the timing is
 *   lost.
 */
export const serializeSuperkeys = (superkeys: SuperkeysType[], fixedStride = false) => {
  if (
    superkeys.length === 0 ||
    (superkeys.length === 1 && superkeys[0].actions.length === 0) ||
    (superkeys.length === 1 && superkeys[0].actions.length === 1 && superkeys[0].actions[0] === 0)
  ) {
    return Array(512).fill("65535").join(" ");
  }

  if (fixedStride) {
    const groups = superkeys.map(superkey => [
      ...paddedActions(superkey),
      packSuperkeyTiming(superkey.minPrior, superkey.minHold),
    ]);
    // One empty group closes the list, the same way the trailing zero does in
    // the older format.
    groups.push(Array(SUPERKEY_MAP_STRIDE).fill(0));
    const mapped = groups.flat().join(" ");
    log.info("Mapped superkeys (fixed stride): ", mapped);
    return mapped;
  }

  const mapped = superkeys
    .map(superkey => paddedActions(superkey).concat([0]))
    .flat()
    .concat([0])
    .join(" ");
  log.info("Mapped superkeys: ", mapped);
  return mapped;
};
