// Keyboard input for a turn-based game: each press is one turn. Arrow keys and WASD
// move; the number keys answer an open encounter; H drinks a herb; P pauses; Enter or
// Space confirms. Held movement keys repeat, so holding a key keeps walking — the
// repeats are real turns, never lost and never counted twice for one-shot presses.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_HERB = 4;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const HERB = new Set(['KeyH']);
const CHOICES = new Map([
  ['Digit1', 1], ['Digit2', 2], ['Digit3', 3], ['Digit4', 4],
  ['Numpad1', 1], ['Numpad2', 2], ['Numpad3', 3], ['Numpad4', 4],
]);

export function createInput() {
  // The last movement key pressed (repeats keep walking that way); cleared on keyup.
  let held = null;
  let actions = 0;
  let choice = 0;

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held = [0, -1];
    else if (DOWN.has(event.code)) held = [0, 1];
    else if (LEFT.has(event.code)) held = [-1, 0];
    else if (RIGHT.has(event.code)) held = [1, 0];
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (HERB.has(event.code)) {
      if (!event.repeat) actions |= ACTION_HERB;
    } else if (CHOICES.has(event.code)) {
      if (!event.repeat) choice = CHOICES.get(event.code);
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code) || DOWN.has(event.code) || LEFT.has(event.code) || RIGHT.has(event.code)) held = null;
  });
  // A key released while the tab is hidden never sends keyup: let go on blur.
  window.addEventListener('blur', () => {
    held = null;
  });

  return {
    /** The held movement direction, or null. */
    heldDirection() {
      return held;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** The encounter choice pressed since the last call (1-4), or 0. */
    takeChoice() {
      const taken = choice;
      choice = 0;
      return taken;
    },
  };
}
