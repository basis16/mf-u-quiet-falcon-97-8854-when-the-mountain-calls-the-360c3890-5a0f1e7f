// A small seeded random number generator (splitmix32) with the helpers the world uses:
// the same seed gives the same mountain, which is what makes the screenshot scenes
// repeatable. Region layouts are seeded from hashSeed(seed, region, changed), so a
// region is the same every time it is generated for that seed.

export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x9e3779b9) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 16), 0x21f0aaad);
    t = Math.imul(t ^ (t >>> 15), 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

/** A stable 32-bit hash of a few small integers, for per-region seeds. */
export function hashSeed(...nums) {
  let h = 2166136261 >>> 0;
  for (const n of nums) {
    h ^= n | 0;
    h = Math.imul(h, 16777619);
    h ^= h >>> 13;
  }
  return h >>> 0;
}

/** An integer in [0, n). */
export function rngInt(rng, n) {
  return Math.floor(rng() * n);
}

/** One element of an array, uniformly. */
export function rngPick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

/** True with probability p (0..1). */
export function rngChance(rng, p) {
  return rng() < p;
}
