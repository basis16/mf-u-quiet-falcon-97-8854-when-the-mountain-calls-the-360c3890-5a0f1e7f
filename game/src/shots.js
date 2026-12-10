// The screenshot scenes behind ?shot=start|play|return|end. Each one plays the real
// rules forward from a fresh world, steered by a simple autopilot — walk to the nearest
// unopened chest, then to the quest's objective, then to the summit, then home — so the
// frame is what a real run looks like and the same seed always gives the same frame.
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

/** Most steps any scene may take before it gives up and shows what it reached. */
const STEP_LIMIT = 40000;

/** One autopilot turn: heal when hurt, face a foe standing next to you, answer an
 * encounter, else walk toward the target. */
function autopilotStep(world) {
  const state = world.state;
  if (state.over) return;
  if (state.encounter) {
    // Strike, unless hurt and carrying a torch to throw.
    const choice = state.player.hp <= 15 && state.player.gear.torch > 0 ? 2 : 1;
    world.chooseEncounter(choice);
    return;
  }
  if (state.player.hp <= 18 && state.player.gear.herb > 0) {
    world.useHerb();
    return;
  }
  // A foe standing next to you gets faced, not walked away from: bump it and fight.
  // Only adjacent foes count — a foe two steps off, past a wall, is chased in
  // circles if the autopilot walks at it, and the pathing already walks through a
  // foe that stands on the way.
  const region = world.current();
  const p = state.player;
  let near = null;
  let nearDist = Infinity;
  for (const foe of region.foes) {
    const d = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y);
    if (d === 1 && d < nearDist) { nearDist = d; near = foe; }
  }
  if (near) {
    const path = world.findPath(near.x, near.y);
    if (path && path.length > 0) {
      world.move(path[0].dx, path[0].dy);
      return;
    }
  }
  // Walk the candidates in priority order, taking the first whose path never steps
  // on the stairs: a chest past the stairs is skipped, not walked through, so the
  // autopilot never changes region by accident on the way back down.
  for (const target of world.candidateTargets()) {
    const path = world.findPathNoStairs(target.x, target.y);
    if (path && path.length > 0) {
      world.move(path[0].dx, path[0].dy);
      return;
    }
  }
  // Nothing reachable without the stairs: take the stairs the priority list names
  // (its last entry), never a chest past them.
  const candidates = world.candidateTargets();
  const fallback = candidates.length > 0 ? candidates[candidates.length - 1] : null;
  if (!fallback) return;
  const path = world.findPath(fallback.x, fallback.y);
  if (!path || path.length === 0) return;
  world.move(path[0].dx, path[0].dy);
}

/**
 * Set `world` to the named scene (start, play, return or end; any other name is start)
 * and return the screen to draw over it and the runs won to show.
 */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name !== 'play' && name !== 'return' && name !== 'end') {
    return { screen: SCREEN_TITLE, best: 0 };
  }

  if (name === 'play') {
    // Climb to region 5, then walk into the nearest ordinary foe and stop with the
    // encounter's choice open.
    let steps = 0;
    while (state.region < 5 && !state.over && steps < STEP_LIMIT) {
      autopilotStep(world);
      steps += 1;
    }
    steps = 0;
    while (!state.encounter && !state.over && steps < STEP_LIMIT) {
      const region = world.current();
      if (region.foes.length === 0) break;
      let nearest = null;
      let bestDist = Infinity;
      for (const foe of region.foes) {
        const d = Math.abs(foe.x - state.player.x) + Math.abs(foe.y - state.player.y);
        if (d < bestDist) { bestDist = d; nearest = foe; }
      }
      if (!nearest) break;
      const path = world.findPath(nearest.x, nearest.y);
      if (!path || path.length === 0) break;
      world.move(path[0].dx, path[0].dy);
      steps += 1;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }

  if (name === 'return') {
    // Finish the quest, reach the summit, then walk down to region 4: the pass there
    // has changed, and the frame shows it.
    let steps = 0;
    while ((!state.questComplete || !state.summitReached) && !state.over && steps < STEP_LIMIT) {
      autopilotStep(world);
      steps += 1;
    }
    steps = 0;
    while (state.region > 4 && !state.over && steps < STEP_LIMIT) {
      autopilotStep(world);
      steps += 1;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: 0 };
  }

  // end: play the whole run out, to the summit and home, and show how it ended.
  let steps = 0;
  while (!state.over && steps < STEP_LIMIT) {
    autopilotStep(world);
    steps += 1;
  }
  return { screen: SCREEN_OVER, best: state.outcome === 'won' ? 1 : 0 };
}
