/**
 * Unified input for keyboard and gamepad.
 *
 * Gamepads are read through the HTML5 Gamepad API (navigator.getGamepads()). pollControls() runs
 * once per frame from Phaser's PRE_STEP event (see main.ts), so every scene sees the same snapshot:
 * isDown() reports held state, and wasPressed() reports a press that began this frame.
 *
 * Game actions can be rebound on the gamepad from the controller settings screen; bindings are
 * saved to localStorage. Keyboard bindings are fixed.
 */

export type Action = 'left' | 'right' | 'jump' | 'fire' | 'duck' | 'down' | 'pause';
export const ACTIONS: readonly Action[] = ['left', 'right', 'jump', 'fire', 'duck', 'down', 'pause'];

/** Fixed menu navigation, shared by every menu (not rebindable). */
type MenuName = 'menuUp' | 'menuDown' | 'menuOk' | 'menuBack';
export type ControlName = Action | MenuName;

export const ACTION_LABELS: Record<Action, string> = {
  left: 'Move left',
  right: 'Move right',
  jump: 'Jump',
  fire: 'Fire fireball',
  duck: 'Duck (race)',
  down: 'Down / enter pipe',
  pause: 'Pause'
};

/** Fired on the game event bus after gamepad bindings change. */
export const CONTROLS_CHANGED = 'controls-changed';

export type Binding =
  | { kind: 'button'; index: number }
  | { kind: 'axis'; index: number; dir: -1 | 1 };

export type PadBindings = Record<Action, Binding>;

/** Standard gamepad layout: left stick = axes 0/1, A = button 0, B = button 1, Start = button 9. */
export const DEFAULT_PAD_BINDINGS: PadBindings = {
  left: { kind: 'axis', index: 0, dir: -1 },
  right: { kind: 'axis', index: 0, dir: 1 },
  jump: { kind: 'button', index: 0 },
  fire: { kind: 'button', index: 1 },
  duck: { kind: 'button', index: 2 },
  down: { kind: 'axis', index: 1, dir: 1 },
  pause: { kind: 'button', index: 9 }
};

const AXIS_THRESHOLD = 0.5;
const CAPTURE_THRESHOLD = 0.6;
const STORAGE_KEY = 'superMario.padBindings';

/** Keyboard codes (KeyboardEvent.code) for each control. The first entry is the label shown in hints. */
const KEY_CODES: Record<ControlName, string[]> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['Space', 'ArrowUp', 'KeyW'],
  fire: ['KeyF'],
  duck: ['KeyC'],
  down: ['ArrowDown', 'KeyS'],
  pause: ['Escape', 'KeyP'],
  menuUp: ['ArrowUp', 'KeyW'],
  menuDown: ['ArrowDown', 'KeyS'],
  menuOk: ['Enter', 'Space'],
  menuBack: ['Escape', 'Backspace']
};

/** Gamepad inputs for menu navigation: D-pad or left stick to move, A to confirm, B to go back. */
const MENU_PAD: Record<MenuName, Binding[]> = {
  menuUp: [
    { kind: 'button', index: 12 },
    { kind: 'axis', index: 1, dir: -1 }
  ],
  menuDown: [
    { kind: 'button', index: 13 },
    { kind: 'axis', index: 1, dir: 1 }
  ],
  menuOk: [{ kind: 'button', index: 0 }],
  menuBack: [{ kind: 'button', index: 1 }]
};

const KEY_LABELS: Record<string, string> = {
  Space: 'SPACE',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Escape: 'ESC',
  Enter: 'ENTER'
};

const BUTTON_NAMES = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'Back',
  'Start',
  'L3',
  'R3',
  'D-Up',
  'D-Down',
  'D-Left',
  'D-Right'
];

// ---------------------------------------------------------------------------
// Keyboard state (window listeners, so input works whichever element has focus)

const keysHeld = new Set<string>();
if (typeof window !== 'undefined') {
  window.addEventListener('keydown', (e) => keysHeld.add(e.code));
  window.addEventListener('keyup', (e) => keysHeld.delete(e.code));
  window.addEventListener('blur', () => keysHeld.clear());
}

// ---------------------------------------------------------------------------
// Gamepad helpers

function activePad(): Gamepad | null {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
  for (const pad of navigator.getGamepads()) {
    if (pad && pad.connected) return pad;
  }
  return null;
}

export function isPadConnected(): boolean {
  return activePad() !== null;
}

function bindingActive(b: Binding, pad: Gamepad | null): boolean {
  if (!pad) return false;
  if (b.kind === 'button') return pad.buttons[b.index]?.pressed ?? false;
  return (pad.axes[b.index] ?? 0) * b.dir > AXIS_THRESHOLD;
}

function isAction(name: ControlName): name is Action {
  return (ACTIONS as readonly string[]).includes(name);
}

// ---------------------------------------------------------------------------
// Per-frame state

interface ControlState {
  held: boolean;
  pressed: boolean;
}

const NAMES: ControlName[] = [...ACTIONS, 'menuUp', 'menuDown', 'menuOk', 'menuBack'];
const states = new Map<ControlName, ControlState>(
  NAMES.map((n): [ControlName, ControlState] => [n, { held: false, pressed: false }])
);

let padBindings: PadBindings = loadBindings();

function bindingsFor(name: ControlName): Binding[] {
  return isAction(name) ? [padBindings[name]] : MENU_PAD[name];
}

/** Reads keyboard and gamepad once per frame. Called from Phaser's PRE_STEP event. */
export function pollControls(): void {
  const pad = activePad();
  for (const name of NAMES) {
    const state = states.get(name)!;
    const held =
      KEY_CODES[name].some((code) => keysHeld.has(code)) ||
      bindingsFor(name).some((b) => bindingActive(b, pad));
    state.pressed = held && !state.held;
    state.held = held;
  }
}

/** True while the control is held. */
export function isDown(name: ControlName): boolean {
  return states.get(name)?.held ?? false;
}

/** True only on the frame the control was first pressed. */
export function wasPressed(name: ControlName): boolean {
  return states.get(name)?.pressed ?? false;
}

// ---------------------------------------------------------------------------
// Gamepad bindings

export function getPadBindings(): PadBindings {
  return { ...padBindings };
}

export function sameBinding(a: Binding, b: Binding): boolean {
  if (a.kind === 'button') return b.kind === 'button' && a.index === b.index;
  return b.kind === 'axis' && a.index === b.index && a.dir === b.dir;
}

/**
 * Assigns a gamepad input to an action. If another action already uses that input, the two
 * actions swap so no input is shared.
 */
export function setPadBinding(action: Action, binding: Binding): void {
  const next: PadBindings = { ...padBindings };
  for (const other of ACTIONS) {
    if (other !== action && sameBinding(next[other], binding)) next[other] = padBindings[action];
  }
  next[action] = binding;
  padBindings = next;
  saveBindings();
}

export function resetPadBindings(): void {
  padBindings = { ...DEFAULT_PAD_BINDINGS };
  saveBindings();
}

/** The gamepad input currently held (a button, or a stick pushed past the capture threshold). */
export function readGamepadInput(): Binding | null {
  const pad = activePad();
  if (!pad) return null;
  for (let i = 0; i < pad.buttons.length; i++) {
    if (pad.buttons[i].pressed) return { kind: 'button', index: i };
  }
  let best: Binding | null = null;
  let bestMagnitude = CAPTURE_THRESHOLD;
  for (let i = 0; i < pad.axes.length; i++) {
    const v = pad.axes[i];
    if (Math.abs(v) > bestMagnitude) {
      bestMagnitude = Math.abs(v);
      best = { kind: 'axis', index: i, dir: v < 0 ? -1 : 1 };
    }
  }
  return best;
}

function stickName(axis: number): string {
  if (axis <= 1) return 'L-Stick';
  if (axis <= 3) return 'R-Stick';
  return `Axis ${axis}`;
}

/** Human-readable name for a gamepad input, e.g. "A", "Start", "L-Stick ←". */
export function describeBinding(b: Binding): string {
  if (b.kind === 'button') return BUTTON_NAMES[b.index] ?? `Button ${b.index}`;
  const horizontal = b.index % 2 === 0;
  const arrow = horizontal ? (b.dir < 0 ? '←' : '→') : b.dir < 0 ? '↑' : '↓';
  return `${stickName(b.index)} ${arrow}`;
}

/** Short label for an action's gamepad input, for on-screen hints. */
export function padLabel(action: Action): string {
  return describeBinding(padBindings[action]);
}

/** Short label for an action's first keyboard key, for on-screen hints. */
export function keyLabel(action: Action): string {
  const code = KEY_CODES[action][0];
  return KEY_LABELS[code] ?? code.replace(/^Key/, '');
}

function isBinding(v: unknown): v is Binding {
  if (typeof v !== 'object' || v === null) return false;
  const b = v as { kind?: unknown; index?: unknown; dir?: unknown };
  if (typeof b.index !== 'number') return false;
  if (b.kind === 'button') return true;
  return b.kind === 'axis' && (b.dir === 1 || b.dir === -1);
}

function loadBindings(): PadBindings {
  const merged: PadBindings = { ...DEFAULT_PAD_BINDINGS };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return merged;
    const parsed = JSON.parse(raw) as Partial<Record<Action, unknown>>;
    for (const action of ACTIONS) {
      const b = parsed[action];
      if (isBinding(b)) merged[action] = b;
    }
  } catch {
    // Unreadable or unavailable storage: fall back to the defaults.
  }
  return merged;
}

function saveBindings(): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(padBindings));
  } catch {
    // Storage unavailable (private mode, quota): bindings still apply for this session.
  }
}
