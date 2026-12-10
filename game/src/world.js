// The game's rules and state, with no drawing and no browser in it: the nine-region
// mountain, the seeded quest and its true clue, the gear that gates danger, the foes and
// their encounters, and the pass that changes on the way back down. A turn is one
// keypress: the player moves or acts, then the foes take theirs.
//
// Tiles: '#' wall, '.' floor, ',' grass/scree, '"' trees, '~' crevasse, '%' rubble,
// '<' stairs down, '>' stairs up, '*' summit beacon, '+' gear chest, '^' shrine or
// brazier, '?' carved clue stone, '!' relic pedestal. Foes are letters: w c W i B.
import { FOES, GEAR_NAMES, MAP, PLAYER, QUESTS, REGIONS, REGION_FOES } from './config.js';
import { createRandom, hashSeed, rngChance, rngInt } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_QUEST = 4;
export const EVENT_ENCOUNTER = 8;

const W = MAP.cols;
const H = MAP.rows;

function tileAt(region, x, y) {
  if (x < 0 || y < 0 || x >= W || y >= H) return '#';
  return region.grid[y][x];
}

function setTile(region, x, y, ch) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  region.grid[y][x] = ch;
}

function isFloor(region, x, y) {
  const t = tileAt(region, x, y);
  return t !== '#' && t !== '"' && t !== '%' && t !== '~';
}

function foeAt(region, x, y) {
  for (const foe of region.foes) if (foe.x === x && foe.y === y) return foe;
  return null;
}

/** A random floor tile in a region, at least `clear` from (cx, cy), not on a feature. */
function randomFloor(rng, region, cx, cy, clear) {
  for (let tries = 0; tries < 60; tries += 1) {
    const x = 1 + rngInt(rng, W - 2);
    const y = 1 + rngInt(rng, H - 2);
    if (!isFloor(region, x, y)) continue;
    if (tileAt(region, x, y) !== '.' && tileAt(region, x, y) !== ',') continue;
    if (Math.abs(x - cx) + Math.abs(y - cy) < clear) continue;
    if (foeAt(region, x, y)) continue;
    return { x, y };
  }
  return null;
}

/**
 * One region of the pass. `changed` is the way back down: a different layout, rubble
 * where the old trail was, and foes roused (+2 HP) by the mountain waking.
 */
function genRegion(seed, index, changed, quest) {
  const rng = createRandom(hashSeed(seed, index, changed ? 7 : 0));
  const def = REGIONS[index - 1];
  const grid = Array.from({ length: H }, () => Array(W).fill('#'));
  const region = {
    index, name: def.name, theme: def.theme, icy: !!def.icy, cold: !!def.cold,
    dark: !!def.dark, chasm: !!def.chasm, grid, rooms: [], foes: [], chests: [],
    shrines: [], clues: [], pedestal: null, stairsDown: null, stairsUp: null,
    summit: null, changed, visited: false, explored: new Set(),
  };

  // Rooms: 5 or 6 rectangles, carved out of the rock, then joined in order.
  const roomCount = 5 + rngInt(rng, 2);
  for (let n = 0; n < roomCount; n += 1) {
    const w = 6 + rngInt(rng, 9);
    const h = 4 + rngInt(rng, 5);
    const x = 1 + rngInt(rng, W - w - 2);
    const y = 1 + rngInt(rng, H - h - 2);
    const floor = def.theme === 'grass' || def.theme === 'scree' ? ',' : '.';
    for (let yy = y; yy < y + h; yy += 1) {
      for (let xx = x; xx < x + w; xx += 1) grid[yy][xx] = floor;
    }
    region.rooms.push({ x, y, w, h, cx: x + Math.floor(w / 2), cy: y + Math.floor(h / 2) });
  }
  const carve = (x, y) => {
    if (x < 1 || y < 1 || x >= W - 1 || y >= H - 1) return;
    if (grid[y][x] === '#') grid[y][x] = '.';
  };
  for (let n = 1; n < region.rooms.length; n += 1) {
    const a = region.rooms[n - 1];
    const b = region.rooms[n];
    let x = a.cx;
    let y = a.cy;
    while (x !== b.cx) { carve(x, y); x += x < b.cx ? 1 : -1; }
    while (y !== b.cy) { carve(x, y); y += y < b.cy ? 1 : -1; }
    carve(x, y);
  }

  // Trees in the Pinewood, rubble where the changed pass fell in.
  if (def.theme === 'trees') {
    for (let n = 0; n < 26; n += 1) {
      const spot = randomFloor(rng, region, region.rooms[0].cx, region.rooms[0].cy, 3);
      if (spot) setTile(region, spot.x, spot.y, '"');
    }
  }
  if (changed) {
    for (let n = 0; n < 12; n += 1) {
      const spot = randomFloor(rng, region, region.rooms[0].cx, region.rooms[0].cy, 2);
      if (spot) setTile(region, spot.x, spot.y, '%');
    }
    // A new cut opens where the rockfall fell: a straight hall to the far room.
    const a = region.rooms[0];
    const b = region.rooms[region.rooms.length - 1];
    let x = a.cx;
    let y = a.cy;
    while (x !== b.cx) { if (grid[y][x] === '%') grid[y][x] = '.'; x += x < b.cx ? 1 : -1; }
    while (y !== b.cy) { if (grid[y][x] === '%') grid[y][x] = '.'; y += y < b.cy ? 1 : -1; }
  }

  // The crevasse across the Wind Gap: a band of water no one crosses without a rope.
  if (def.chasm) {
    const bx = 18 + rngInt(rng, 24);
    for (let y = 1; y < H - 1; y += 1) {
      for (let xx = bx; xx <= bx + 1; xx += 1) {
        if (grid[y][xx] === '.' || grid[y][xx] === ',') grid[y][xx] = '~';
      }
    }
  }

  // Stairs: down in the first room, up in the last (the summit beacon on region 9).
  const first = region.rooms[0];
  const last = region.rooms[region.rooms.length - 1];
  region.stairsDown = { x: first.cx, y: first.cy };
  setTile(region, first.cx, first.cy, '<');
  if (index === 9) {
    region.summit = { x: last.cx, y: last.cy };
    setTile(region, last.cx, last.cy, '*');
  } else {
    region.stairsUp = { x: last.cx, y: last.cy };
    setTile(region, last.cx, last.cy, '>');
  }

  // Gear chests: three a region (two on the trailhead), with the gear the pass demands
  // placed where it can be found in time: crampons before the ice, a rope before the
  // crevasse, a cloak before the wind, a lantern before the dark vault. The rope for
  // the Wind Gap's crevasse is cached in the first room, on the climber's side of it.
  const chestCount = index === 1 ? 2 : 3;
  const forced = {};
  if (index === 2) forced[0] = 'lantern';
  if (index === 3) forced[0] = 'crampons';
  if (index === 4) forced[0] = 'cloak';
  if (index === 5) forced[0] = quest.id === 'relic' ? 'key' : 'crampons';
  if (index === 6) { forced[0] = 'rope'; forced[1] = 'lantern'; }
  const lootTable = ['torch', 'herb', 'torch', 'herb', 'rope', 'cloak', 'lantern', 'torch', 'herb', 'crampons'];
  for (let n = 0; n < chestCount; n += 1) {
    const spot = index === 6 && n === 0
      ? roomFloorTile(rng, region, region.rooms[0])
      : randomFloor(rng, region, first.cx, first.cy, 2);
    if (!spot) continue;
    const loot = forced[n] ?? lootTable[rngInt(rng, lootTable.length)];
    region.chests.push({ x: spot.x, y: spot.y, loot, opened: false });
    setTile(region, spot.x, spot.y, '+');
  }

  // Shrines heal; on the curse quest the shrines of regions 4, 6 and 8 are braziers.
  const shrineRegions = quest.id === 'curse' ? [4, 6, 8] : [4, 8];
  if (shrineRegions.includes(index)) {
    const spot = randomFloor(rng, region, first.cx, first.cy, 2);
    if (spot) {
      region.shrines.push({ x: spot.x, y: spot.y, lit: false });
      setTile(region, spot.x, spot.y, '^');
    }
  }

  // Carved clue stones on the lower slopes, for a climber who looks.
  if (index === 1 || index === 2) {
    const spot = randomFloor(rng, region, first.cx, first.cy, 2);
    if (spot) {
      region.clues.push({ x: spot.x, y: spot.y, read: false });
      setTile(region, spot.x, spot.y, '?');
    }
  }

  // The relic's pedestal, in the last room of the vault — beside the stairs, never on them.
  if (quest.id === 'relic' && index === 7) {
    const spot = roomSpot(rng, region, last, first);
    if (spot) {
      region.pedestal = { x: spot.x, y: spot.y };
      setTile(region, spot.x, spot.y, '!');
    }
  }

  // Foes, kept clear of the way in.
  for (const kind of REGION_FOES[index - 1]) {
    const def2 = FOES[kind];
    const spot = randomFloor(rng, region, first.cx, first.cy, 4);
    if (!spot) continue;
    region.foes.push({
      x: spot.x, y: spot.y, glyph: def2.glyph, name: def2.name,
      hp: def2.hp + (changed ? 2 : 0), maxHp: def2.hp + (changed ? 2 : 0),
      dmg: def2.dmg, kind,
      frightened: 0, distracted: 0, roused: changed,
    });
  }
  // The Pale Beast itself, in the last room of its den — never on the stairs.
  if (quest.id === 'beast' && index === 8) {
    const def2 = FOES.beast;
    const spot = roomSpot(rng, region, last, first);
    if (spot) {
      region.foes.push({
        x: spot.x, y: spot.y, glyph: def2.glyph, name: def2.name,
        hp: def2.hp, maxHp: def2.hp, dmg: def2.dmg, kind: 'beast',
        frightened: 0, distracted: 0, roused: false, boss: true,
      });
    }
  }

  // Rubble and trees can fall across a one-wide corridor and cut a room off: clear
  // blockers until the way up, every chest, shrine, clue stone, the pedestal and the
  // beast can all be reached from the way in.
  repairConnectivity(region, rng);
  return region;
}

/** A free floor tile inside one room — for the rope chest the Wind Gap demands. */
function roomFloorTile(rng, region, room) {
  for (let tries = 0; tries < 40; tries += 1) {
    const x = room.x + rngInt(rng, room.w);
    const y = room.y + rngInt(rng, room.h);
    const t = tileAt(region, x, y);
    if (t === '.' || t === ',') return { x, y };
  }
  return null;
}

/** Every tile reachable on foot from `from` (water counts as passable: the climber
 * carries a rope by the time the crevasse matters). */
function reachableSet(region, from) {
  const seen = new Set();
  const queue = [[from.x, from.y]];
  const key = (x, y) => `${x},${y}`;
  seen.add(key(from.x, from.y));
  while (queue.length > 0) {
    const [x, y] = queue.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (seen.has(key(nx, ny))) continue;
      const t = tileAt(region, nx, ny);
      if (t === '#' || t === '"' || t === '%') continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  return seen;
}

function repairConnectivity(region, rng) {
  const mustReach = [];
  if (region.stairsUp) mustReach.push(region.stairsUp);
  if (region.summit) mustReach.push(region.summit);
  for (const c of region.chests) mustReach.push(c);
  for (const s of region.shrines) mustReach.push(s);
  for (const c of region.clues) mustReach.push(c);
  if (region.pedestal) mustReach.push(region.pedestal);
  const boss = region.foes.find((f) => f.boss);
  if (boss) mustReach.push(boss);
  const key = (x, y) => `${x},${y}`;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const reached = reachableSet(region, region.stairsDown);
    if (mustReach.every((p) => reached.has(key(p.x, p.y)))) return;
    const blockers = [];
    for (let y = 1; y < H - 1; y += 1) {
      for (let x = 1; x < W - 1; x += 1) {
        const t = tileAt(region, x, y);
        if (t === '"' || t === '%') blockers.push({ x, y });
      }
    }
    if (blockers.length === 0) return;
    const pick = blockers[rngInt(rng, blockers.length)];
    setTile(region, pick.x, pick.y, '.');
  }
}

/** A free floor tile inside a room, clear of the way in — for the pedestal and the beast. */
function roomSpot(rng, region, room, first) {
  const tries = [
    { x: room.cx + 2, y: room.cy },
    { x: room.cx - 2, y: room.cy },
    { x: room.cx, y: room.cy + 1 },
    { x: room.cx, y: room.cy - 1 },
    { x: room.cx + 1, y: room.cy + 1 },
  ];
  for (const spot of tries) {
    if (isFloor(region, spot.x, spot.y) && (tileAt(region, spot.x, spot.y) === '.' || tileAt(region, spot.x, spot.y) === ',')) return spot;
  }
  return randomFloor(rng, region, first.cx, first.cy, 4);
}

export function createWorld(random, seed) {
  const quest = QUESTS[rngInt(random, QUESTS.length)];
  const regions = [];
  for (let index = 1; index <= 9; index += 1) regions.push(genRegion(seed, index, false, quest));
  regions[0].visited = true;

  const state = {
    seed, quest, clueDetail: false, region: 1, regions,
    player: {
      x: regions[0].stairsDown.x, y: regions[0].stairsDown.y,
      hp: PLAYER.maxHp, maxHp: PLAYER.maxHp,
      gear: { axe: true, torch: PLAYER.startTorch, herb: PLAYER.startHerb, rope: 0, crampons: false, cloak: false, lantern: false, key: false },
    },
    log: [],
    turns: 0, kills: 0, gearFound: 0, regionsVisited: 1, maxRegion: 1,
    summitReached: false, questComplete: false, braziersLit: 0,
    encounter: null, over: false, outcome: null, outcomeText: '',
    changedNotice: false,
  };

  function current() {
    return regions[state.region - 1];
  }

  function log(message) {
    state.log.push(message);
    if (state.log.length > 40) state.log.shift();
  }

  function gearList() {
    const g = state.player.gear;
    const parts = ['Iron Axe'];
    if (g.torch > 0) parts.push(`Torch x${g.torch}`);
    if (g.herb > 0) parts.push(`Herb x${g.herb}`);
    if (g.rope > 0) parts.push(`Rope x${g.rope}`);
    if (g.crampons) parts.push('Crampons');
    if (g.cloak) parts.push('Warm Cloak');
    if (g.lantern) parts.push('Lantern');
    if (g.key) parts.push('Brass Key');
    return parts.join(' · ');
  }

  /** How far the climber can see: dark vaults shrink it without a light. */
  function visionRadius() {
    const region = current();
    if (!region.dark) return 8;
    if (state.player.gear.lantern) return 10;
    if (state.player.gear.torch > 0) return 7;
    return 4;
  }

  /** The tiles the climber can see right now; the rest of the map stays as memory. */
  function visibleSet() {
    const region = current();
    const radius = visionRadius();
    const seen = new Set();
    const p = state.player;
    for (let y = 0; y < H; y += 1) {
      for (let x = 0; x < W; x += 1) {
        const dx = x - p.x;
        const dy = y - p.y;
        if (dx * dx + dy * dy <= radius * radius) {
          seen.add(`${x},${y}`);
          region.explored.add(`${x},${y}`);
        }
      }
    }
    return seen;
  }

  function die() {
    state.over = true;
    state.outcome = 'died';
    state.outcomeText = `You fell in region ${state.region}, the ${current().name}. The mountain keeps you.`;
    log('You have died.');
  }

  function checkDeath() {
    if (state.player.hp <= 0 && !state.over) die();
  }

  function completeQuest() {
    if (state.questComplete) return;
    state.questComplete = true;
    log('QUEST COMPLETE — now find your way home.');
  }

  function moveFoes(skip) {
    const region = current();
    const p = state.player;
    for (const foe of [...region.foes]) {
      if (state.over) break;
      if (foe === skip) continue;
      if (foe.frightened > 0) {
        foe.frightened -= 1;
        stepAway(foe);
        continue;
      }
      if (foe.distracted > 0) {
        foe.distracted -= 1;
        wander(foe);
        continue;
      }
      const dist = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
      if (dist <= 6) {
        if (dist === 1) {
          p.hp -= foe.dmg;
          log(`${foe.name} hits you for ${foe.dmg}.`);
          checkDeath();
        } else {
          stepToward(foe, p.x, p.y);
          if (Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y) === 1) {
            p.hp -= foe.dmg;
            log(`${foe.name} hits you for ${foe.dmg}.`);
            checkDeath();
          }
        }
      } else if (rngChance(random, 0.25)) {
        wander(foe);
      }
    }
  }

  function stepToward(foe, tx, ty) {
    const region = current();
    const dx = tx > foe.x ? 1 : tx < foe.x ? -1 : 0;
    const dy = ty > foe.y ? 1 : ty < foe.y ? -1 : 0;
    const options = [];
    if (dx !== 0) options.push([dx, 0]);
    if (dy !== 0) options.push([0, dy]);
    for (const [ox, oy] of options) {
      const nx = foe.x + ox;
      const ny = foe.y + oy;
      if (!isFloor(region, nx, ny)) continue;
      if (foeAt(region, nx, ny)) continue;
      if (nx === state.player.x && ny === state.player.y) continue;
      foe.x = nx;
      foe.y = ny;
      return;
    }
  }

  function stepAway(foe) {
    const region = current();
    const p = state.player;
    const dx = foe.x > p.x ? 1 : foe.x < p.x ? -1 : 0;
    const dy = foe.y > p.y ? 1 : foe.y < p.y ? -1 : 0;
    for (const [ox, oy] of [[dx, 0], [0, dy], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = foe.x + ox;
      const ny = foe.y + oy;
      if (!isFloor(region, nx, ny)) continue;
      if (foeAt(region, nx, ny)) continue;
      if (nx === p.x && ny === p.y) continue;
      foe.x = nx;
      foe.y = ny;
      return;
    }
  }

  function wander(foe) {
    const region = current();
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const [ox, oy] = dirs[rngInt(random, dirs.length)];
    const nx = foe.x + ox;
    const ny = foe.y + oy;
    if (!isFloor(region, nx, ny)) return;
    if (foeAt(region, nx, ny)) return;
    if (nx === state.player.x && ny === state.player.y) return;
    foe.x = nx;
    foe.y = ny;
  }

  /** A turn passes: the cold bites, the foes move, death is checked. `skip` is a foe
   * that already struck this turn (an encounter counterattack), so it does not hit twice. */
  function endTurn(skip) {
    state.turns += 1;
    const region = current();
    if (region.cold && !state.player.gear.cloak && state.turns % 8 === 0) {
      state.player.hp -= 1;
      log('The wind bites through you. (-1 HP)');
    }
    moveFoes(skip);
    checkDeath();
  }

  /** Where the climber arrives in a region: beside the stairs, never on them — so
   * stepping onto the stairs to climb or descend again is always a real move. */
  function landingSpot(region, stairs) {
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const nx = stairs.x + dx;
      const ny = stairs.y + dy;
      const t = tileAt(region, nx, ny);
      if ((t === '.' || t === ',') && !foeAt(region, nx, ny)) return { x: nx, y: ny };
    }
    return stairs;
  }

  function enterRegion(index, fromStairs) {
    // The way back down, after the summit, is never the same pass twice.
    if (index < state.maxRegion && state.summitReached && !regions[index - 1].changed) {
      regions[index - 1] = genRegion(seed, index, true, quest);
      regions[index - 1].visited = true;
      state.changedNotice = true;
      log(`Region ${index} — THE PASS HAS CHANGED! Rockfall blocks the old trail; a new cut opens.`);
    }
    state.region = index;
    const region = current();
    region.visited = true;
    state.regionsVisited = new Set(regions.filter((r) => r.visited).map((r) => r.index)).size;
    if (index > state.maxRegion) state.maxRegion = index;
    const landing = fromStairs === 'down' ? region.stairsUp ?? region.summit : region.stairsDown;
    const spot = landingSpot(region, landing);
    state.player.x = spot.x;
    state.player.y = spot.y;
    if (index === 9 && !state.summitReached) {
      state.summitReached = true;
      log('THE SUMMIT. The whole pass lies below you — now the way back.');
    }
  }

  /**
   * One move. Returns event flags; bumping a foe opens an encounter instead of moving,
   * and stepping on stairs, chests, shrines, clue stones or the pedestal acts on them.
   */
  function move(dx, dy) {
    if (state.over || state.encounter) return 0;
    const region = current();
    const p = state.player;
    const nx = p.x + dx;
    const ny = p.y + dy;
    const tile = tileAt(region, nx, ny);

    if (tile === '#' || tile === '"' || tile === '%') return 0;
    if (tile === '~' && p.gear.rope < 1) {
      log('A crevasse. You need a rope to cross.');
      return 0;
    }
    const foe = foeAt(region, nx, ny);
    if (foe) {
      state.encounter = { foe, turns: 0 };
      log(`${foe.name} blocks the trail!`);
      return EVENT_ENCOUNTER;
    }
    if (region.icy && !p.gear.crampons && rngChance(random, 0.25)) {
      p.hp -= 1;
      log('You slip on the ice! (-1 HP)');
      endTurn();
      return EVENT_HIT;
    }
    p.x = nx;
    p.y = ny;

    if (tile === '>') {
      log(`Up to region ${state.region + 1}, the ${REGIONS[state.region].name}.`);
      endTurn();
      if (!state.over) enterRegion(state.region + 1, 'up');
      return 0;
    }
    if (tile === '<') {
      if (state.region === 1) {
        if (state.questComplete) {
          state.over = true;
          state.outcome = 'won';
          state.outcomeText = `Quest complete — ${quest.name}. You walked out of the pass alive.`;
          log('You walk out of the pass, alive.');
          return EVENT_OVER;
        }
        log('The trailhead. The mountain still calls — the quest is not done.');
        p.x -= dx;
        p.y -= dy;
        return 0;
      }
      log(`Down to region ${state.region - 1}, the ${REGIONS[state.region - 2].name}.`);
      endTurn();
      if (!state.over) enterRegion(state.region - 1, 'down');
      return 0;
    }
    if (tile === '*') {
      log('You stand on the summit. The whole pass lies below.');
      endTurn();
      return 0;
    }
    const chest = region.chests.find((c) => c.x === nx && c.y === ny && !c.opened);
    if (chest) {
      chest.opened = true;
      setTile(region, nx, ny, '.');
      const g = state.player.gear;
      if (chest.loot === 'torch') g.torch += 2;
      else if (chest.loot === 'herb') g.herb += 2;
      else if (chest.loot === 'rope') g.rope += 1;
      else if (chest.loot === 'crampons') g.crampons = true;
      else if (chest.loot === 'cloak') g.cloak = true;
      else if (chest.loot === 'lantern') g.lantern = true;
      else if (chest.loot === 'key') g.key = true;
      state.gearFound += 1;
      log(`You open a gear chest: ${GEAR_NAMES[chest.loot]}.`);
      endTurn();
      return 0;
    }
    const shrine = region.shrines.find((s) => s.x === nx && s.y === ny);
    if (shrine) {
      if (quest.id === 'curse' && !shrine.lit) {
        if (p.gear.torch < 1) {
          log('A cold brazier. It needs a torch to light.');
          endTurn();
          return 0;
        }
        p.gear.torch -= 1;
        shrine.lit = true;
        state.braziersLit += 1;
        log(`You light a brazier. (${state.braziersLit}/3 burning)`);
        if (state.braziersLit >= 3) {
          completeQuest();
          log('The frost curse breaks like spring ice!');
        }
        endTurn();
        return EVENT_QUEST;
      }
      p.hp = Math.min(p.maxHp, p.hp + 6);
      log('A roadside shrine. You rest and recover 6 HP.');
      endTurn();
      return 0;
    }
    const clue = region.clues.find((c) => c.x === nx && c.y === ny && !c.read);
    if (clue) {
      clue.read = true;
      state.clueDetail = true;
      setTile(region, nx, ny, '.');
      log(`Carved stone: "${quest.detail}"`);
      endTurn();
      return 0;
    }
    if (region.pedestal && region.pedestal.x === nx && region.pedestal.y === ny) {
      if (!p.gear.key) {
        log('A brass-locked pedestal. You need the Brass Key.');
        endTurn();
        return 0;
      }
      setTile(region, nx, ny, '.');
      region.pedestal = null;
      completeQuest();
      log('You lift the Sunken Bell from its pedestal. It rings once, low and glad.');
      endTurn();
      return EVENT_QUEST;
    }
    endTurn();
    return 0;
  }

  /**
   * Resolve an open encounter. 1 strike with the axe, 2 hurl a torch, 3 sneak past,
   * 4 fall back: each costs something different, so the choice changes how it ends.
   */
  function chooseEncounter(choice) {
    const enc = state.encounter;
    if (!enc || state.over) return 0;
    const region = current();
    const foe = enc.foe;
    const p = state.player;
    let events = 0;

    if (choice === 1) {
      const dmg = PLAYER.baseDmg + rngInt(random, 3);
      foe.hp -= dmg;
      log(`You strike the ${foe.name} for ${dmg}.`);
      if (foe.hp <= 0) {
        killFoe(foe);
        state.encounter = null;
        endTurn();
        return events;
      }
      p.hp -= foe.dmg;
      log(`${foe.name} tears back for ${foe.dmg}.`);
      events |= EVENT_HIT;
      state.encounter = null;
      endTurn(foe);
      checkDeath();
      return events;
    } else if (choice === 2) {
      if (p.gear.torch < 1) {
        log('No torch to throw.');
        return 0;
      }
      p.gear.torch -= 1;
      foe.hp -= 8;
      log(`You hurl a burning torch: ${foe.name} takes 8.`);
      if (foe.hp <= 0) {
        killFoe(foe);
        state.encounter = null;
        endTurn();
        return events;
      }
      if (rngChance(random, 0.5)) {
        foe.frightened = 5;
        log(`${foe.name} shrieks and flees the flame!`);
        state.encounter = null;
        endTurn();
        return events;
      }
      p.hp -= foe.dmg;
      log(`${foe.name} snarls through the flame for ${foe.dmg}.`);
      events |= EVENT_HIT;
      state.encounter = null;
      endTurn(foe);
      checkDeath();
      return events;
    } else if (choice === 3) {
      if (rngChance(random, 0.6)) {
        foe.distracted = 4;
        const ox = p.x;
        const oy = p.y;
        p.x = foe.x;
        p.y = foe.y;
        foe.x = ox;
        foe.y = oy;
        log(`You slip past the ${foe.name}, quiet as snowfall.`);
        state.encounter = null;
        endTurn();
        return events;
      }
      p.hp -= foe.dmg;
      log(`The ${foe.name} spots you! It hits for ${foe.dmg}.`);
      events |= EVENT_HIT;
      state.encounter = null;
      endTurn(foe);
      checkDeath();
      return events;
    } else if (choice === 4) {
      // Step away from the foe, if the ground behind you allows it.
      const dx = p.x > foe.x ? 1 : p.x < foe.x ? -1 : 0;
      const dy = p.y > foe.y ? 1 : p.y < foe.y ? -1 : 0;
      let stepped = false;
      for (const [ox, oy] of [[dx, 0], [0, dy], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = p.x + ox;
        const ny = p.y + oy;
        if (!isFloor(region, nx, ny)) continue;
        if (foeAt(region, nx, ny)) continue;
        p.x = nx;
        p.y = ny;
        stepped = true;
        break;
      }
      log(stepped ? `You fall back from the ${foe.name}.` : `No room to fall back from the ${foe.name}!`);
      state.encounter = null;
      endTurn();
      checkDeath();
      return events;
    }
    return 0;
  }

  function killFoe(foe) {
    const region = current();
    region.foes = region.foes.filter((f) => f !== foe);
    state.kills += 1;
    log(`The ${foe.name} falls.`);
    if (foe.boss) {
      completeQuest();
      log('The Pale Beast is driven out! The den is quiet at last.');
    }
  }

  /** Drink a healing herb: +12 HP, a turn passes. */
  function useHerb() {
    if (state.over || state.encounter) return 0;
    const p = state.player;
    if (p.gear.herb < 1) {
      log('No herbs left.');
      return 0;
    }
    if (p.hp >= p.maxHp) {
      log('Already at full health.');
      return 0;
    }
    p.gear.herb -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 12);
    log('You chew a bitter herb. (+12 HP)');
    endTurn();
    return 0;
  }

  // ---- pathfinding and objectives, for the screenshot autopilot ----
  /** Breadth-first path to (tx, ty). Stairs are never a shortcut — a first pass
   * refuses to route through them, so the autopilot does not change region by
   * accident; a second pass allows them, so a room past the stairs is not a trap. */
  function findPath(tx, ty) {
    return bfs(tx, ty, false) ?? bfs(tx, ty, true);
  }

  /** A path that never steps on stairs: null when the only way through is a stair. */
  function findPathNoStairs(tx, ty) {
    return bfs(tx, ty, false);
  }

  function bfs(tx, ty, allowStairs) {
    const region = current();
    const p = state.player;
    const key = (x, y) => `${x},${y}`;
    const prev = new Map();
    const seen = new Set([key(p.x, p.y)]);
    const queue = [[p.x, p.y]];
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      if (x === tx && y === ty) {
        const path = [];
        let cx = x;
        let cy = y;
        while (!(cx === p.x && cy === p.y)) {
          const [px, py] = prev.get(key(cx, cy));
          path.unshift({ dx: cx - px, dy: cy - py });
          cx = px;
          cy = py;
        }
        return path;
      }
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const ny = y + dy;
        if (seen.has(key(nx, ny))) continue;
        const t = tileAt(region, nx, ny);
        if (t === '#' || t === '"' || t === '%') continue;
        if ((t === '<' || t === '>') && !allowStairs && !(nx === tx && ny === ty)) continue;
        if (t === '~' && p.gear.rope < 1) continue;
        // Foes are passable here on purpose: a foe on the only way through is
        // fought, not walked around — moving onto one opens an encounter, and
        // the path is recomputed every turn once it falls.
        seen.add(key(nx, ny));
        prev.set(key(nx, ny), [x, y]);
        queue.push([nx, ny]);
      }
    }
    return null;
  }

  /** The autopilot's next target in this region: gear first, then the quest, then the stairs. */
  function nextTarget() {
    const list = candidateTargets();
    return list.length > 0 ? list[0] : null;
  }

  /**
   * The autopilot's targets in priority order — chests nearest first, then the
   * quest's objective, then the stairs — so it can skip one whose only path crosses
   * the stairs and take the next instead of changing region by accident.
   */
  function candidateTargets() {
    const region = current();
    const p = state.player;
    const byDistance = (spots) => [...spots].sort((a, b) =>
      (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)));
    const nearest = (spots) => {
      const sorted = byDistance(spots);
      return sorted.length > 0 ? sorted[0] : null;
    };
    const list = [];
    if (!state.questComplete) {
      for (const c of byDistance(region.chests.filter((c) => !c.opened))) {
        list.push({ x: c.x, y: c.y, kind: 'chest' });
      }
      if (quest.id === 'relic' && !p.gear.key && region.index < 5) list.push(stairsTarget('up'));
      if (quest.id === 'relic' && p.gear.key && region.pedestal) list.push({ x: region.pedestal.x, y: region.pedestal.y, kind: 'pedestal' });
      if (quest.id === 'curse') {
        const brazier = nearest(region.shrines.filter((s) => !s.lit));
        if (brazier) list.push({ x: brazier.x, y: brazier.y, kind: 'brazier' });
      }
      if (quest.id === 'beast') {
        const beast = region.foes.find((f) => f.boss);
        if (beast) list.push({ x: beast.x, y: beast.y, kind: 'beast' });
      }
      if (region.index === 9) list.push({ x: region.summit.x, y: region.summit.y, kind: 'summit' });
      list.push(stairsTarget('up'));
      return list.filter(Boolean);
    }
    if (!state.summitReached) {
      if (region.index === 9) list.push({ x: region.summit.x, y: region.summit.y, kind: 'summit' });
      else list.push(stairsTarget('up'));
      return list.filter(Boolean);
    }
    for (const c of byDistance(region.chests.filter((c) => !c.opened))) {
      list.push({ x: c.x, y: c.y, kind: 'chest' });
    }
    if (region.index === 1) list.push({ x: region.stairsDown.x, y: region.stairsDown.y, kind: 'home' });
    else list.push(stairsTarget('down'));
    return list.filter(Boolean);
  }

  function stairsTarget(dir) {
    const region = current();
    const s = dir === 'up' ? region.stairsUp : region.stairsDown;
    return s ? { x: s.x, y: s.y, kind: dir === 'up' ? 'stairsUp' : 'stairsDown' } : null;
  }

  log(`Seed ${seed}. Quest: ${quest.name}.`);
  log(`Clue: ${quest.clue}`);

  return {
    state, reset,
    move, chooseEncounter, useHerb, findPath, findPathNoStairs, nextTarget,
    candidateTargets, visibleSet, gearList, current,
  };

  function reset() {
    // A fresh world is built by createWorld; reset restores this one to its first turn,
    // keeping the same regions array object the closures read.
    const fresh = createWorld(createRandom(seed), seed);
    regions.length = 0;
    for (const r of fresh.state.regions) regions.push(r);
    for (const key of Object.keys(state)) delete state[key];
    Object.assign(state, fresh.state);
    state.regions = regions;
  }
}
