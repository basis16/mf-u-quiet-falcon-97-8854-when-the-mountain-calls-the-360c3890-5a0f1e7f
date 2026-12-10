// Every tuning number, colour and name in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. The mountain is nine regions high; the climb is region 1 (Trailhead) up to
// region 9 (Summit), and the way back down is never the same pass twice.

export const VIEW = { width: 1280, height: 720 };

// The map grid: 62 columns by 26 rows of ASCII cells.
export const MAP = { cols: 62, rows: 26, cellW: 13, cellH: 23, originX: 16, originY: 60 };

// Side panel geometry (right of the map) and the bottom bar.
export const PANEL = { x: 840, width: 424, top: 60 };
export const BAR = { y: 664 };

export const PLAYER = { maxHp: 40, baseDmg: 5, startTorch: 2, startHerb: 2 };

// One quest per seed: recover a relic, break a curse, or drive out a beast.
export const QUESTS = [
  {
    id: 'relic',
    name: 'Recover the Sunken Bell',
    short: 'Sunken Bell',
    clue: 'The bell sleeps in the vault below the icefall, behind brass.',
    detail: 'The vault door opens only with the Brass Key, lost in the icefall.',
  },
  {
    id: 'curse',
    name: 'Break the Frost Curse',
    short: 'Frost Curse',
    clue: 'Three braziers burn the curse away: shrine, gap and den.',
    detail: 'Light the braziers at the Old Shrine, the Wind Gap and the Beast\'s Den. Each needs a torch.',
  },
  {
    id: 'beast',
    name: 'Drive out the Pale Beast',
    short: 'Pale Beast',
    clue: 'The Pale Beast nests in the den below the summit. Bring an axe.',
    detail: 'It fears fire: a thrown torch may drive it off before it tears you apart.',
  },
];

// The nine regions of the pass, bottom to top. icy: the floor slips without crampons.
// cold: the wind bites without a warm cloak. dark: sight shrinks without a light.
// chasm: a crevasse only a rope lets you cross.
export const REGIONS = [
  { name: 'Trailhead', theme: 'grass' },
  { name: 'Pinewood', theme: 'trees' },
  { name: 'Scree Slope', theme: 'scree' },
  { name: 'Old Shrine', theme: 'shrine' },
  { name: 'Icefall', theme: 'ice', icy: true },
  { name: 'Wind Gap', theme: 'wind', cold: true, chasm: true },
  { name: 'Relic Vault', theme: 'vault', dark: true },
  { name: "Beast's Den", theme: 'den' },
  { name: 'Summit', theme: 'summit' },
];

export const FOES = {
  wolf: { glyph: 'w', name: 'Crag Wolf', hp: 8, dmg: 2, color: '#d8a24a' },
  cat: { glyph: 'c', name: 'Crag Cat', hp: 6, dmg: 3, color: '#e08a5a' },
  wraith: { glyph: 'W', name: 'Shrine Wraith', hp: 12, dmg: 3, color: '#b48ce8' },
  sprite: { glyph: 'i', name: 'Ice Sprite', hp: 10, dmg: 2, color: '#8fd3e8' },
  beast: { glyph: 'B', name: 'Pale Beast', hp: 20, dmg: 5, color: '#f2f2f2' },
};

// Which foes live in each region (by key above); region 9 holds a single wraith.
export const REGION_FOES = [
  ['wolf', 'wolf'],
  ['wolf', 'wolf', 'wolf'],
  ['cat', 'cat', 'cat'],
  ['wraith', 'wraith', 'cat'],
  ['sprite', 'sprite', 'sprite'],
  ['cat', 'cat', 'wraith'],
  ['wraith', 'wraith', 'wraith'],
  ['wolf', 'wolf', 'cat', 'cat'],
  ['wraith'],
];

export const GEAR_NAMES = {
  axe: 'Iron Axe',
  torch: 'Torch',
  herb: 'Healing Herb',
  rope: 'Rope',
  crampons: 'Crampons',
  cloak: 'Warm Cloak',
  lantern: 'Lantern',
  key: 'Brass Key',
};

export const PALETTE = {
  backdrop: '#0d0f14',
  panel: '#141a26',
  panelEdge: '#3a4356',
  text: '#e8e6df',
  muted: '#9aa3b2',
  dim: '#5c6675',
  accent: '#ffd75e',
  hp: '#e5534b',
  hpGood: '#7bc96f',
  quest: '#8fd3e8',
  clue: '#c9a86a',
  wall: '#4a5568',
  floor: '#232c3d',
  grass: '#3d5a34',
  ice: '#7fa8b8',
  rubble: '#6b5a44',
  water: '#3a6a8a',
  player: '#ffd75e',
  feature: '#f2c94c',
  shrine: '#b48ce8',
  stairs: '#7bc96f',
  summit: '#ffd75e',
};

export const FONT = 'ui-monospace, "Cascadia Mono", "Courier New", monospace';

/** Where the count of runs won is kept between visits (this browser only). */
export const BEST_KEY = 'mountain-calls.wins';
