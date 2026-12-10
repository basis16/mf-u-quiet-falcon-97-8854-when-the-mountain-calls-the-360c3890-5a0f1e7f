// Boot and the one loop: the game is turn-based, so a keypress is a turn — the world
// advances once, then the renderer paints what is there. The game moves between four
// screens: title, play, paused and game over, with an encounter panel over play.
//
// ?seed=N fixes the mountain. ?shot=start|play|return|end (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for
// a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_OVER, EVENT_QUEST } from './world.js';
import { ACTION_CONFIRM, ACTION_HERB, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), seed);
const renderer = createRenderer(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    screen = SCREEN_PLAY;
    announce(`Playing. Quest: ${world.state.quest.name}.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.outcome === 'won' && world.state.outcome) {
      best += 1;
      saveBest(best);
    }
    announce(world.state.outcomeText);
  }

  function frame() {
    requestAnimationFrame(frame);
    const actions = input.takeActions();
    const choice = input.takeChoice();
    const state = world.state;

    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      if (actions & ACTION_CONFIRM) startGame();
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (state.encounter) {
        if (choice >= 1 && choice <= 4) {
          const events = world.chooseEncounter(choice);
          if (events & EVENT_OVER) endGame();
        }
      } else {
        if (actions & ACTION_HERB) {
          world.useHerb();
          if (state.over) endGame();
        }
        const dir = input.heldDirection();
        if (dir) {
          const events = world.move(dir[0], dir[1]);
          if (events & EVENT_OVER) endGame();
          else if (events & EVENT_QUEST) announce(`Quest progress: ${state.quest.name}.`);
          else if (events & EVENT_HIT) announce('You were hit.');
        }
      }
    }

    renderer.draw(world, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting turns pass unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('When the Mountain Calls. Press Enter to climb.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
