import Phaser from 'phaser';

/**
 * Centralised constants. Tweak these to change the "feel" of the game without
 * digging through individual object files.
 */
export const TILE = 32;

export const WORLD = {
  cols: 100,
  rows: 17
} as const;

export const WORLD_WIDTH = WORLD.cols * TILE;
export const WORLD_HEIGHT = WORLD.rows * TILE;

export const PLAYER = {
  // Horizontal motion
  acceleration: 900,    // px/s^2 while a direction key is held
  drag: 1200,           // px/s^2 friction when no key is held (ground)
  maxSpeed: 240,        // horizontal terminal velocity
  // Vertical motion
  jumpVelocity: 520,    // initial upward speed when the jump key is tapped
  jumpHoldBoost: 1100,  // extra upward acceleration while jump is held & rising
  maxFallSpeed: 900,    // vertical terminal velocity
  jumpHoldMs: 220       // max additional time the jump can be "held"
} as const;

export const ENEMY = {
  goombaSpeed: 50,
  koopaSpeed: 70,
  shellSpeed: 320
} as const;

export const FIRE = {
  cooldownMs: 350,
  /** Faster repeat rate once auto-fire is unlocked (holding F). */
  autoCooldownMs: 120,
  /** Total coins collected before holding F auto-fires. */
  autoFireCoins: 50,
  speedX: 380,
  jumpVy: -180,
  bounceVy: -260,
  maxBounces: 3,
  lifetimeMs: 2500
} as const;

export const ARMOR = {
  /** A shield is granted every time the total coin count reaches a multiple of this. */
  coinThreshold: 10
} as const;

export const WARIO = {
  hp: 14,
  paceSpeed: 90,
  paceRangeTiles: 7,
  // Throw attack alternates knife <-> bomb on this interval.
  throwIntervalMs: 1600,
  knifeSpeed: 320,
  knifeLifetimeMs: 4000,
  bombSpeedX: 200,
  bombJumpVy: -430,
  invulnAfterHitMs: 600,
  jumpIntervalMs: 2600,
  jumpVy: -600
} as const;

export const BOSS = {
  hp: 10,
  paceSpeed: 80,
  paceRangeTiles: 8,
  attackIntervalMs: 1800,
  // AOE fires every 5–7 seconds (randomised in Bowser.tick).
  shockwaveMinMs: 5000,
  shockwaveMaxMs: 7000,
  // 4 tiles = 128px trigger range; damage range slightly smaller.
  shockwaveRange: 130,
  shockwaveDamageRange: 110,
  shockwaveTelegraphMs: 600,
  bigFireSpeedX: 220,
  bigFireJumpVy: -380,
  // 600ms invuln per hit — ensures one fireball can never trigger twice.
  invulnAfterHitMs: 600,
  jumpIntervalMs: 2200,
  jumpVy: -650
} as const;

export const FIREBAR = {
  segmentSpacing: 14,
  hitRadius: 6
} as const;

/** Fusion Frenzy-style drill race (see FrenzyScene). Four racers, obstacles scroll in from the right. */
export const FRENZY = {
  laneCount: 4,
  obstacleCount: 36,
  /** Gap in px between one obstacle and the next. */
  gapMin: 260,
  gapMax: 420,
  startSpeed: 250,
  /** Speed gained per second of racing, in px/s. */
  rampPerSec: 3,
  maxSpeed: 330,
  gravity: 1400,
  /** Jump height in px. */
  jumpPeak: 90,
  /** A SPACE press is remembered this long, so a press just before landing still jumps. */
  jumpBufferMs: 150,
  standHeight: 40,
  duckHeight: 18,
  runnerHalfWidth: 12,
  /** Screen x of every racer; obstacles scroll toward it. */
  runnerScreenX: 240,
  /** Hurdles sit on the ground: jump them. */
  hurdleHeight: 26,
  hurdleWidth: 34,
  /** Beams float between these heights: duck under them. */
  beamBottom: 30,
  beamTop: 62,
  beamWidth: 34,
  stumbleMs: 600,
  /** CPU racers start reacting when an obstacle is this many px ahead. */
  cpuReactPx: 70,
  /** CPU chance of handling each obstacle correctly, for CPU 1 to CPU 3. */
  cpuSkill: [0.93, 0.85, 0.74],
  timeLimitMs: 120000,
  cleanPoints: 100,
  /** Placement bonus for 1st to 4th. */
  placePoints: [300, 200, 100, 0]
} as const;

export const COLORS = {
  ground: 0xc56a23,
  groundTop: 0x39b54a,
  brick: 0xb8732e,
  pipe: 0x2bb24b,
  question: 0xf5c542,
  questionUsed: 0x7a5a23,
  coin: 0xffd54a,
  goomba: 0x8a4b2a,
  koopa: 0x2ca44a,
  shell: 0x1f7a36,
  player: 0xd92b2b,
  playerBig: 0xff5757,
  playerFire: 0xfff2c4,
  mushroom: 0xff3030,
  fireFlower: 0xff7a1a,
  fireball: 0xffb347,
  bigFireball: 0xff5500,
  bowser: 0xf2c41a,
  bowserBelly: 0xfff2c4,
  bowserShell: 0x2f8a2f,
  bowserHair: 0xd8261a,
  bowserHorn: 0xfff5d6,
  bowserSpike: 0xffffff,
  shockwave: 0xff8a00,
  armor: 0x8ad6ff,
  flag: 0xffffff,
  pole: 0xeeeeee,
  warioCap: 0xf2d11a,
  warioShirt: 0xf2d11a,
  warioOveralls: 0x6a2db5,
  warioSkin: 0xffd9b0,
  warioMustache: 0x3a2410,
  warioEmblem: 0x1f5fd6,
  knife: 0xd7dde6,
  knifeHandle: 0x5a3a1a,
  bomb: 0x1b1b1b,
  bombFuse: 0xffb347,
  lasso: 0xb9762f,
  castle: 0x8c8c94,
  castleDark: 0x4a4a52,
  castleLight: 0xc4c4cc,
  lava: 0xe8400c,
  lavaGlow: 0xffa21a,
  firebarBlock: 0xb8732e,
  fireSegment: 0xff7a1a,
  bgHill: 0x3f9a52,
  cloud: 0xffffff
} as const;
