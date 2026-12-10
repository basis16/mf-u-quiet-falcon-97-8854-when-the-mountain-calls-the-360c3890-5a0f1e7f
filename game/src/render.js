// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. The map is ASCII cells; the side panel names the seed, the region, the quest,
// the clue and the gear; encounters, the title and the run's end are big panels, so each
// reads when a screenshot is shrunk.
import { BAR, FONT, MAP, PALETTE, PANEL, VIEW } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const CREDITS = 'CREDITS — original ASCII art & code; no external assets. Built for make.fun.';

const TILE_COLORS = {
  '#': PALETTE.wall,
  '.': PALETTE.floor,
  ',': PALETTE.grass,
  '"': '#5a8a4a',
  '~': PALETTE.water,
  '%': PALETTE.rubble,
  '<': PALETTE.stairs,
  '>': PALETTE.stairs,
  '*': PALETTE.summit,
  '+': PALETTE.feature,
  '^': PALETTE.shrine,
  '?': PALETTE.clue,
  '!': PALETTE.feature,
};

function wrapText(text, maxChars) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    if ((line + ' ' + word).trim().length > maxChars && line !== '') {
      lines.push(line);
      line = word;
    } else {
      line = (line + ' ' + word).trim();
    }
  }
  if (line !== '') lines.push(line);
  return lines;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / VIEW.width, height / VIEW.height);
    view.x = (width - VIEW.width * view.scale) / 2;
    view.y = (height - VIEW.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, bold) {
    const key = `${size}${bold ? 'b' : ''}`;
    if (!fonts.has(key)) fonts.set(key, `${bold ? 'bold ' : ''}${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.fillText(value, x, y);
  }

  function drawMap(state, visible) {
    const region = state.regions[state.region - 1];
    context.textBaseline = 'top';
    for (let y = 0; y < MAP.rows; y += 1) {
      for (let x = 0; x < MAP.cols; x += 1) {
        const key = `${x},${y}`;
        const px = MAP.originX + x * MAP.cellW;
        const py = MAP.originY + y * MAP.cellH;
        if (!region.explored.has(key)) continue;
        const seen = visible.has(key);
        let ch = region.grid[y][x];
        let color = TILE_COLORS[ch] ?? PALETTE.text;
        const foe = region.foes.find((f) => f.x === x && f.y === y);
        if (foe) {
          ch = foe.glyph;
          color = foe.roused ? '#ff6b5e' : foe.color;
        }
        if (state.player.x === x && state.player.y === y) {
          ch = '@';
          color = PALETTE.player;
        }
        if (!seen) color = PALETTE.dim;
        text(ch, px, py, 19, color, 'left', ch === '@');
      }
    }
  }

  function drawHud(state) {
    const region = state.regions[state.region - 1];
    context.textBaseline = 'top';
    text('WHEN THE MOUNTAIN CALLS', 16, 14, 22, PALETTE.text, 'left', true);
    const mid = `SEED ${state.seed}  ·  REGION ${state.region}/9 — ${region.name.toUpperCase()}${region.changed ? '  ·  PASS CHANGED' : ''}`;
    text(mid, VIEW.width / 2, 16, 20, region.changed ? '#ff9d5c' : PALETTE.quest, 'center', true);
    const p = state.player;
    const hpText = `HP ${p.hp}/${p.maxHp}   TURN ${state.turns}`;
    text(hpText, VIEW.width - 16, 16, 20, p.hp <= 10 ? PALETTE.hp : PALETTE.text, 'right', true);
    // HP bar under the numbers.
    const barW = 150;
    const barX = VIEW.width - 16 - barW;
    context.fillStyle = '#2a3040';
    context.fillRect(barX, 42, barW, 8);
    context.fillStyle = p.hp <= 10 ? PALETTE.hp : PALETTE.hpGood;
    context.fillRect(barX, 42, Math.max(0, (barW * p.hp) / p.maxHp), 8);
  }

  function drawPanel(state) {
    const region = state.regions[state.region - 1];
    const p = state.player;
    const x = PANEL.x;
    const w = PANEL.width;
    let y = PANEL.top;
    context.textBaseline = 'top';
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, 596);
    context.strokeStyle = PALETTE.panelEdge;
    context.strokeRect(x + 0.5, y + 0.5, w, 596);
    const ix = x + 16;
    const iw = w - 32;

    const section = (title, color) => {
      y += 18;
      text(title, ix, y, 16, color, 'left', true);
      y += 24;
    };
    const lines = (arr, size, color) => {
      for (const line of arr) {
        text(line, ix, y, size ?? 17, color ?? PALETTE.text, 'left');
        y += 22;
      }
    };

    section(`SEED ${state.seed}  ·  REGION ${state.region}/9`, PALETTE.muted);
    lines([`${region.name}${region.changed ? '  — PASS CHANGED' : ''}`], 19, region.changed ? '#ff9d5c' : PALETTE.text);
    if (region.changed) lines(['Rockfall blocks the old trail.', 'A new cut opens through the rock.'], 16, '#ff9d5c');

    section('QUEST', PALETTE.quest);
    lines(wrapText(state.quest.name, 40), 18, PALETTE.text);
    if (state.questComplete) {
      lines(['COMPLETE — return to the Trailhead.'], 16, PALETTE.hpGood);
    } else if (state.quest.id === 'curse') {
      lines([`Braziers lit: ${state.braziersLit}/3`], 16, PALETTE.muted);
    } else if (state.quest.id === 'relic') {
      lines([p.gear.key ? 'Brass Key found — find the pedestal.' : 'The Brass Key is lost in the icefall.'], 16, PALETTE.muted);
    } else {
      lines(['Slay the Pale Beast in the den.'], 16, PALETTE.muted);
    }

    section('CLUE', PALETTE.clue);
    lines(wrapText(`"${state.quest.clue}"`, 40), 17, PALETTE.clue);
    if (state.clueDetail) lines(wrapText(state.quest.detail, 40), 16, PALETTE.muted);

    section('GEAR', PALETTE.feature);
    lines(wrapText(gearText(state), 40), 17, PALETTE.text);

    section('LOG', PALETTE.muted);
    const tail = state.log.slice(-7);
    for (const line of tail) lines(wrapText(line, 40), 15, PALETTE.muted);
  }

  function gearText(state) {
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

  function drawBar(state) {
    context.textBaseline = 'top';
    const hint = state.encounter
      ? 'Choose: 1 strike · 2 hurl a torch · 3 sneak past · 4 fall back'
      : 'Move: arrows or WASD · bump a foe to face it · H herb · P pause · Enter confirm';
    text(hint, 16, BAR.y + 8, 16, PALETTE.muted, 'left');
    text(CREDITS, VIEW.width - 16, BAR.y + 32, 13, PALETTE.dim, 'right');
  }

  function dimScreen(alpha) {
    context.fillStyle = `rgba(13, 15, 20, ${alpha})`;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
  }

  function drawTitlePanel(state, best) {
    // A solid backdrop, not a dim: the side panel's text must not bleed through
    // the title and fight it for the reader's eye.
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    context.textBaseline = 'top';
    text('WHEN THE MOUNTAIN CALLS', cx, 92, 52, PALETTE.accent, 'center', true);
    text('An ASCII roguelike  ·  nine regions  ·  one quest  ·  the way back is never the same', cx, 164, 20, PALETTE.muted, 'center');
    text(`SEED ${state.seed}`, cx, 216, 26, PALETTE.quest, 'center', true);
    text(`QUEST — ${state.quest.name}`, cx, 258, 26, PALETTE.text, 'center', true);
    const clueLines = wrapText(`Clue: "${state.quest.clue}"`, 62);
    clueLines.forEach((line, i) => text(line, cx, 296 + i * 28, 20, PALETTE.clue, 'center'));
    text(`GEAR — ${gearText(state)}`, cx, 296 + clueLines.length * 28 + 12, 19, PALETTE.text, 'center');
    const y0 = 296 + clueLines.length * 28 + 58;
    text('Move with arrows or WASD. Bump a foe to face it — then choose.', cx, y0, 19, PALETTE.muted, 'center');
    text('Climb to the summit, finish the quest, and walk back down alive.', cx, y0 + 28, 19, PALETTE.muted, 'center');
    text('Press Enter to climb', cx, y0 + 84, 24, PALETTE.accent, 'center', true);
    if (best > 0) text(`Runs won on this machine: ${best}`, cx, y0 + 122, 17, PALETTE.muted, 'center');
    text(CREDITS, cx, VIEW.height - 34, 14, PALETTE.dim, 'center');
  }

  function drawEncounterPanel(state) {
    const enc = state.encounter;
    const foe = enc.foe;
    const p = state.player;
    dimScreen(0.72);
    const w = 860;
    const h = 380;
    const x = (VIEW.width - w) / 2;
    const y = (VIEW.height - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, w - 2, h - 2);
    context.lineWidth = 1;
    const cx = VIEW.width / 2;
    context.textBaseline = 'top';
    text(`${foe.name} blocks the trail!`, cx, y + 28, 32, '#ff9d5c', 'center', true);
    text(`${foe.glyph}  HP ${foe.hp}/${foe.maxHp}  ·  hits for ${foe.dmg}      You: HP ${p.hp}/${p.maxHp}`, cx, y + 82, 20, PALETTE.text, 'center');
    text('An ordinary encounter — and a real choice. Each costs a turn.', cx, y + 118, 19, PALETTE.muted, 'center');
    const choices = [
      `1  Strike with your axe  (5–7 dmg; it hits back)`,
      `2  Hurl a torch  (8 dmg; beasts may flee) — Torches: ${p.gear.torch}`,
      `3  Sneak past  (60% — fail and it hits you free)`,
      `4  Fall back a step`,
    ];
    choices.forEach((line, i) => text(line, cx, y + 158 + i * 34, 22, i === 1 && p.gear.torch < 1 ? PALETTE.dim : PALETTE.text, 'center', i === 0));
    text(`Your gear shapes this fight: ${gearText(state)}`, cx, y + 308, 17, PALETTE.feature, 'center');
    text('Press 1, 2, 3 or 4', cx, y + 340, 17, PALETTE.accent, 'center', true);
  }

  function drawEndPanel(state, best) {
    // Solid backdrop, as on the title: no panel text bleeding through the outcome.
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    const cx = VIEW.width / 2;
    context.textBaseline = 'top';
    const won = state.outcome === 'won';
    text(won ? 'THE MOUNTAIN LETS YOU GO' : 'THE MOUNTAIN KEEPS YOU', cx, 110, 48, won ? PALETTE.hpGood : PALETTE.hp, 'center', true);
    const outcomeLines = wrapText(state.outcomeText, 58);
    outcomeLines.forEach((line, i) => text(line, cx, 186 + i * 30, 24, PALETTE.text, 'center'));
    const y0 = 186 + outcomeLines.length * 30 + 26;
    const stats = [
      `Seed ${state.seed}  ·  Quest: ${state.quest.name} — ${state.questComplete ? 'complete' : 'unfinished'}`,
      `Regions reached: ${state.maxRegion}/9  ·  Summit: ${state.summitReached ? 'reached' : 'not reached'}`,
      `Turns: ${state.turns}  ·  Foes slain: ${state.kills}  ·  Gear found: ${state.gearFound}`,
      `Runs won on this machine: ${best}`,
    ];
    stats.forEach((line, i) => text(line, cx, y0 + i * 30, 20, PALETTE.muted, 'center'));
    text('Press Enter to climb again', cx, y0 + 4 * 30 + 26, 22, PALETTE.accent, 'center', true);
    text(CREDITS, cx, VIEW.height - 34, 14, PALETTE.dim, 'center');
  }

  function drawPausedPanel() {
    dimScreen(0.7);
    context.textBaseline = 'top';
    text('PAUSED', VIEW.width / 2, VIEW.height / 2 - 60, 44, PALETTE.text, 'center', true);
    text('The mountain waits. Press P to carry on.', VIEW.width / 2, VIEW.height / 2 + 4, 20, PALETTE.muted, 'center');
  }

  /** Paint one frame: the map and panels, then the overlay for the screen the game is on. */
  function draw(world, screen, best) {
    const state = world.state;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const visible = world.visibleSet();
    drawMap(state, visible);
    drawHud(state);
    drawPanel(state);
    drawBar(state);
    if (screen === SCREEN_TITLE) drawTitlePanel(state, best);
    else if (screen === SCREEN_OVER) drawEndPanel(state, best);
    else if (screen === SCREEN_PAUSED) drawPausedPanel();
    else if (state.encounter) drawEncounterPanel(state);
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
