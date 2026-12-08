import { WORLD } from './constants';

export interface QBlock { col: number; row: number; contents: 'coin' | 'mushroom'; }
export interface Tile { col: number; row: number; }
export interface Pipe { col: number; height: number; }
export interface GroundSpan { start: number; end: number; }
/** Rotating bar of fireballs. (col,row) is the pivot block; `speed` is deg/sec (negative = counter-clockwise). */
export interface FireBarData {
  col: number;
  row: number;
  length: number;
  speed: number;
  start?: number;
}

export interface LevelData {
  name: string;
  groundSpans: GroundSpan[];
  pipes: Pipe[];
  bricks: Tile[];
  qBlocks: QBlock[];
  coins: Tile[];
  goombas: number[];
  koopas: number[];
  fireFlowers?: Tile[];
  bowser?: { col: number; hp?: number };
  wario?: { col: number; hp?: number };
  /** Giant Goomba boss: paces around `col` and spits Koopa shells now and then. */
  giantGoomba?: { col: number; hp?: number };
  /** Finale cage: Princess Peach waits here until Bowser is defeated. `col` is the cage's column. */
  princess?: { col: number };
  /** Castle/underground look: grey bricks, black sky, lava fills every gap in the ground. */
  castle?: boolean;
  /** Night look: star sky, moon and pine silhouettes, cooler tinted blocks, night music. */
  night?: boolean;
  /** Goombas in this level are purple and take two hits to destroy. */
  purpleGoombas?: boolean;
  fireBars?: FireBarData[];
  /**
   * Piranha plants. `fromPipe: true` puts one in the warp pipe at `col` (which must be a pipe column);
   * otherwise it rises out of the ground at `col`.
   */
  piranhas?: { col: number; fromPipe: boolean }[];
  /** Pipe (col) the player can enter with DOWN to reach a bonus area; they emerge from `returnCol`. */
  bonusPipe?: { col: number; returnCol: number; level: LevelData };
  /** Horizontal exit tube in a bonus area: the mouth faces left, so run right into it to leave. */
  exitPipe?: { col: number; length: number };
  /** Pipe (col) that leads down into an underwater reef; closed again once cleared. */
  underwaterPipe?: { col: number };
  /** Column of the end-of-level flag, or -1 for no flag (bonus areas). */
  flagCol: number;
  playerStart: { col: number; row: number };
}

const W = WORLD.cols - 1; // rightmost column index

const tileRow = (row: number, start: number, end: number): Tile[] => {
  const out: Tile[] = [];
  for (let col = start; col <= end; col++) out.push({ col, row });
  return out;
};

/**
 * Underground lava gauntlet reached from level 3. Lava fills every gap in the
 * floor; rotating fire bars guard each jump.
 */
const BONUS_END = 100;
const BONUS_PLATFORMS: GroundSpan[] = [
  { start: 0, end: 12 },
  { start: 17, end: 24 },
  { start: 29, end: 36 },
  { start: 41, end: 48 },
  { start: 53, end: 60 },
  { start: 65, end: 72 },
  { start: 77, end: 84 },
  { start: 89, end: BONUS_END }
];
const BONUS_GAPS = [[13, 16], [25, 28], [37, 40], [49, 52], [61, 64], [73, 76], [85, 88]];
const BONUS_LEVEL: LevelData = {
  name: 'Underground Bonus',
  castle: true,
  groundSpans: BONUS_PLATFORMS,
  pipes: [],
  bricks: [
    // Ceiling and end walls.
    ...tileRow(0, 0, BONUS_END + 1), ...tileRow(1, 0, BONUS_END + 1), ...tileRow(2, 0, BONUS_END + 1),
    ...[3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].flatMap((row) => [
      { col: 0, row }, { col: BONUS_END + 1, row }
    ]),
    // Low ledges holding extra coins.
    ...tileRow(12, 19, 22), ...tileRow(12, 43, 46)
  ],
  qBlocks: [],
  coins: [
    // Start platform + each landing (at walking height, so running through collects them).
    ...[4, 6, 8, 10].map((col) => ({ col, row: 14 })),
    ...[19, 21, 23, 31, 33, 35, 43, 45, 47, 55, 57, 59, 67, 69, 71, 79, 81, 83, 91, 93].map((col) => ({ col, row: 14 })),
    // Coins hanging in the middle of each gap.
    ...BONUS_GAPS.flatMap(([a]) => [{ col: a + 1, row: 13 }, { col: a + 2, row: 13 }]),
    // Ledge coins.
    ...tileRow(11, 19, 22), ...tileRow(11, 43, 46)
  ],
  goombas: [21, 45],
  koopas: [70],
  fireBars: [
    { col: 15, row: 6, length: 7, speed: 70 },
    { col: 26, row: 9, length: 8, speed: -80 },
    { col: 33, row: 14, length: 3, speed: 90 },
    { col: 38, row: 10, length: 7, speed: 90 },
    { col: 50, row: 9, length: 8, speed: -90 },
    { col: 57, row: 14, length: 3, speed: -90 },
    { col: 62, row: 10, length: 6, speed: 100 }
  ],
  exitPipe: { col: 96, length: 4 },
  flagCol: -1,
  playerStart: { col: 2, row: 14 }
};

/**
 * 20 hand-crafted levels, each progressively harder.
 *
 * Conventions:
 *   - Row 15 is the top of the ground; row 16 is the bottom of the ground.
 *   - Player and enemies stand on top of the ground at row 14 (center y).
 *   - Pits are simply gaps in `groundSpans`.
 *   - Flag is placed near the right side; the level always ends with ground
 *     under the flag so the player can land on it.
 */
export const LEVELS: LevelData[] = [
  // 1 — tutorial (fire flower placed early so you can grab it).
  {
    name: '1 First Steps',
    groundSpans: [
      { start: 0, end: 30 },
      { start: 34, end: 60 },
      { start: 64, end: W }
    ],
    pipes: [{ col: 22, height: 2 }, { col: 28, height: 2 }, { col: 52, height: 2 }],
    bricks: [
      { col: 40, row: 11 }, { col: 41, row: 11 }, { col: 43, row: 11 }, { col: 44, row: 11 }
    ],
    qBlocks: [
      { col: 42, row: 9, contents: 'mushroom' },
      { col: 50, row: 9, contents: 'coin' }
    ],
    coins: [
      { col: 5, row: 13 }, { col: 8, row: 13 }, { col: 12, row: 13 },
      { col: 40, row: 9 }, { col: 44, row: 9 }
    ],
    goombas: [25, 45, 55, 75],
    koopas: [],
    fireFlowers: [{ col: 15, row: 14 }],
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 2 — introduces koopas + slightly more pits.
  {
    name: '2 Watch the Shells',
    piranhas: [
      { col: 18, fromPipe: true }, { col: 30, fromPipe: true }, { col: 46, fromPipe: false },
      { col: 54, fromPipe: true }, { col: 74, fromPipe: true }
    ],
    groundSpans: [
      { start: 0, end: 20 },
      { start: 24, end: 38 },
      { start: 42, end: 58 },
      { start: 62, end: W }
    ],
    pipes: [
      { col: 18, height: 2 }, { col: 30, height: 3 }, { col: 36, height: 2 },
      { col: 54, height: 3 }, { col: 74, height: 2 }, { col: 88, height: 3 }
    ],
    bricks: [
      { col: 13, row: 11 }, { col: 14, row: 11 }, { col: 15, row: 11 },
      { col: 48, row: 11 }, { col: 49, row: 11 }, { col: 50, row: 11 }
    ],
    qBlocks: [
      { col: 15, row: 7, contents: 'mushroom' },
      { col: 49, row: 7, contents: 'coin' }
    ],
    coins: [
      { col: 10, row: 13 }, { col: 27, row: 13 }, { col: 45, row: 13 },
      { col: 70, row: 13 }, { col: 80, row: 13 }
    ],
    goombas: [12, 50, 70],
    koopas: [33, 65],
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 3 — introduces the Fire Flower.
  {
    name: '3 Fire & Fury',
    piranhas: [{ col: 60, fromPipe: true }],
    groundSpans: [{ start: 0, end: W }],
    // Stand on the col-12 pipe and press DOWN; you come back out of the col-40 pipe.
    bonusPipe: { col: 12, returnCol: 40, level: BONUS_LEVEL },
    pipes: [{ col: 12, height: 2 }, { col: 40, height: 2 }, { col: 60, height: 3 }],
    bricks: [
      // Raised platform for the fire flower.
      { col: 26, row: 11 }, { col: 27, row: 11 }, { col: 28, row: 11 }, { col: 29, row: 11 },
      // Cover.
      { col: 55, row: 11 }, { col: 56, row: 11 }
    ],
    qBlocks: [
      { col: 18, row: 9, contents: 'mushroom' },
      { col: 40, row: 9, contents: 'coin' }
    ],
    coins: [
      { col: 5, row: 13 }, { col: 9, row: 13 }, { col: 14, row: 13 },
      { col: 27, row: 9 }, { col: 28, row: 9 },
      { col: 38, row: 13 }, { col: 42, row: 13 }, { col: 46, row: 13 },
      { col: 52, row: 13 }, { col: 55, row: 9 }, { col: 56, row: 9 }
    ],
    // Two goombas + a koopa guard the fire flower platform.
    goombas: [22, 31, 50],
    koopas: [33],
    fireFlowers: [{ col: 28, row: 10 }],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 4 — staircases up and down.
  {
    name: '4 Staircase Stomp',
    // Pit between the up and down staircases: falling in is fatal.
    groundSpans: [
      { start: 0, end: 33 },
      { start: 40, end: W }
    ],
    pipes: [{ col: 18, height: 2 }],
    bricks: [
      // up staircase
      { col: 30, row: 14 },
      { col: 31, row: 14 }, { col: 31, row: 13 },
      { col: 32, row: 14 }, { col: 32, row: 13 }, { col: 32, row: 12 },
      { col: 33, row: 14 }, { col: 33, row: 13 }, { col: 33, row: 12 }, { col: 33, row: 11 },
      // gap then down staircase
      { col: 40, row: 14 }, { col: 40, row: 13 }, { col: 40, row: 12 }, { col: 40, row: 11 },
      { col: 41, row: 14 }, { col: 41, row: 13 }, { col: 41, row: 12 },
      { col: 42, row: 14 }, { col: 42, row: 13 },
      { col: 43, row: 14 },
      // big floating platform
      { col: 60, row: 10 }, { col: 61, row: 10 }, { col: 62, row: 10 }, { col: 63, row: 10 }
    ],
    qBlocks: [
      { col: 50, row: 9, contents: 'mushroom' },
      { col: 75, row: 9, contents: 'coin' }
    ],
    coins: [
      { col: 33, row: 10 }, { col: 40, row: 10 },
      { col: 60, row: 8 }, { col: 63, row: 8 }
    ],
    goombas: [10, 25, 50, 70, 85],
    koopas: [55, 78],
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 5 — pit gauntlet, then the Giant Goomba.
  {
    name: '5 Mind the Gap',
    groundSpans: [
      { start: 0, end: 12 },
      { start: 16, end: 22 },
      { start: 26, end: 32 },
      { start: 36, end: 44 },
      { start: 48, end: 56 },
      { start: 60, end: 70 },
      { start: 74, end: W }
    ],
    pipes: [],
    bricks: [
      { col: 14, row: 11 }, { col: 24, row: 11 }, { col: 34, row: 11 },
      { col: 46, row: 11 }, { col: 58, row: 11 }, { col: 72, row: 11 }
    ],
    qBlocks: [
      { col: 14, row: 8, contents: 'mushroom' },
      { col: 34, row: 8, contents: 'coin' },
      { col: 58, row: 8, contents: 'coin' }
    ],
    coins: [
      { col: 5, row: 13 }, { col: 20, row: 13 }, { col: 40, row: 13 },
      { col: 52, row: 13 }, { col: 65, row: 13 }, { col: 80, row: 13 }
    ],
    goombas: [10, 28, 50],
    koopas: [40, 65],
    // One early, one right before the boss arena.
    fireFlowers: [{ col: 8, row: 14 }, { col: 76, row: 14 }],
    giantGoomba: { col: 84 },
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 6 — pipe forest.
  {
    name: '6 Pipe Forest',
    piranhas: [{ col: 26, fromPipe: true }, { col: 70, fromPipe: true }],
    groundSpans: [{ start: 0, end: W }],
    pipes: [
      { col: 12, height: 2 }, { col: 18, height: 3 },
      { col: 26, height: 4 }, { col: 34, height: 3 },
      { col: 42, height: 5 }, { col: 52, height: 2 },
      { col: 60, height: 4 }, { col: 70, height: 3 },
      { col: 80, height: 2 }
    ],
    bricks: [],
    qBlocks: [
      { col: 30, row: 8, contents: 'mushroom' },
      { col: 56, row: 11, contents: 'coin' }
    ],
    coins: [
      { col: 13, row: 11 }, { col: 19, row: 10 }, { col: 27, row: 9 },
      { col: 35, row: 10 }, { col: 53, row: 11 }, { col: 71, row: 10 }
    ],
    goombas: [8, 22, 38, 50, 65, 78],
    koopas: [46, 84],
    // The col-80 pipe leads down into the underwater reef (DOWN to enter).
    underwaterPipe: { col: 80 },
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 7 — wide pits, requires running jumps.
  {
    name: '7 Leap of Faith',
    piranhas: [{ col: 28, fromPipe: true }],
    groundSpans: [
      { start: 0, end: 14 },
      { start: 21, end: 30 },
      { start: 37, end: 46 },
      { start: 53, end: 62 },
      { start: 69, end: W }
    ],
    pipes: [{ col: 28, height: 2 }, { col: 60, height: 3 }],
    bricks: [
      { col: 17, row: 10 }, { col: 18, row: 10 },
      { col: 33, row: 10 }, { col: 34, row: 10 },
      { col: 49, row: 10 }, { col: 50, row: 10 },
      { col: 65, row: 10 }, { col: 66, row: 10 }
    ],
    qBlocks: [
      { col: 18, row: 8, contents: 'mushroom' },
      { col: 50, row: 8, contents: 'coin' }
    ],
    coins: [
      { col: 17, row: 8 }, { col: 33, row: 8 }, { col: 49, row: 8 }, { col: 65, row: 8 },
      { col: 75, row: 13 }, { col: 82, row: 13 }
    ],
    goombas: [10, 25, 42, 58, 75, 86],
    koopas: [40, 78],
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 8 — vertical-ish, lots of bricks to bounce on.
  {
    name: '8 Sky High',
    piranhas: [{ col: 60, fromPipe: false }],
    groundSpans: [{ start: 0, end: W }],
    pipes: [{ col: 8, height: 2 }],
    bricks: [
      { col: 14, row: 12 }, { col: 15, row: 12 },
      { col: 20, row: 10 }, { col: 21, row: 10 }, { col: 22, row: 10 },
      { col: 28, row: 8 }, { col: 29, row: 8 }, { col: 30, row: 8 },
      { col: 36, row: 6 }, { col: 37, row: 6 }, { col: 38, row: 6 },
      { col: 46, row: 8 }, { col: 47, row: 8 },
      { col: 54, row: 10 }, { col: 55, row: 10 }, { col: 56, row: 10 },
      { col: 64, row: 12 }, { col: 65, row: 12 },
      { col: 74, row: 10 }, { col: 75, row: 10 }, { col: 76, row: 10 },
      { col: 84, row: 12 }
    ],
    qBlocks: [
      { col: 21, row: 8, contents: 'mushroom' },
      { col: 37, row: 4, contents: 'coin' },
      { col: 75, row: 8, contents: 'coin' }
    ],
    coins: [
      { col: 14, row: 10 }, { col: 22, row: 8 }, { col: 29, row: 6 }, { col: 37, row: 4 },
      { col: 47, row: 6 }, { col: 55, row: 8 }, { col: 65, row: 10 }
    ],
    goombas: [12, 32, 50, 70, 88],
    koopas: [42, 80],
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 9 — enemy swarm.
  {
    name: '9 Swarm',
    groundSpans: [
      { start: 0, end: 25 },
      { start: 29, end: 55 },
      { start: 59, end: W }
    ],
    pipes: [{ col: 35, height: 2 }, { col: 65, height: 2 }],
    bricks: [
      { col: 20, row: 11 }, { col: 21, row: 11 }, { col: 22, row: 11 },
      { col: 45, row: 11 }, { col: 46, row: 11 }, { col: 47, row: 11 },
      { col: 70, row: 11 }, { col: 71, row: 11 }, { col: 72, row: 11 }
    ],
    qBlocks: [
      { col: 21, row: 9, contents: 'mushroom' },
      { col: 71, row: 9, contents: 'coin' }
    ],
    coins: [
      { col: 5, row: 13 }, { col: 12, row: 13 }, { col: 18, row: 13 },
      { col: 40, row: 13 }, { col: 50, row: 13 },
      { col: 75, row: 13 }, { col: 82, row: 13 }, { col: 88, row: 13 }
    ],
    goombas: [10, 14, 18, 38, 42, 50, 60, 68, 75, 82, 88],
    koopas: [22, 46, 72],
    flagCol: 95,
    playerStart: { col: 2, row: 14 }
  },

  // 10 — koopa highway, with Wario guarding the flag.
  {
    name: '10 Shell Highway',
    piranhas: [{ col: 60, fromPipe: true }],
    groundSpans: [{ start: 0, end: W }],
    pipes: [{ col: 30, height: 3 }, { col: 60, height: 3 }],
    bricks: [
      { col: 12, row: 11 }, { col: 13, row: 11 }, { col: 14, row: 11 },
      { col: 40, row: 11 }, { col: 41, row: 11 }, { col: 42, row: 11 }, { col: 43, row: 11 },
      { col: 70, row: 11 }, { col: 71, row: 11 }, { col: 72, row: 11 }
    ],
    qBlocks: [
      { col: 13, row: 7, contents: 'mushroom' },
      { col: 41, row: 7, contents: 'coin' },
      { col: 71, row: 7, contents: 'coin' }
    ],
    coins: [
      { col: 10, row: 13 }, { col: 25, row: 13 }, { col: 50, row: 13 },
      { col: 67, row: 13 }, { col: 85, row: 13 }
    ],
    goombas: [20, 50, 80],
    koopas: [8, 18, 36, 48, 58, 75],
    // Right before the boss arena, as Wario is meant to be fought with fireballs.
    fireFlowers: [{ col: 78, row: 14 }],
    wario: { col: 88 },
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 11 — moonlit night run: short islands joined by brick bridges, fire bars over the pits.
  {
    name: '11 Moonlit Run',
    purpleGoombas: true,
    piranhas: [{ col: 16, fromPipe: true }, { col: 65, fromPipe: true }],
    night: true,
    groundSpans: [
      { start: 0, end: 9 },
      { start: 13, end: 19 },
      { start: 23, end: 27 },
      { start: 31, end: 39 },
      { start: 43, end: 47 },
      { start: 51, end: 59 },
      { start: 63, end: 67 },
      { start: 71, end: 79 },
      { start: 83, end: W }
    ],
    pipes: [{ col: 16, height: 3 }, { col: 35, height: 4 }, { col: 65, height: 5 }, { col: 86, height: 2 }],
    bricks: [
      // Brick bridges arching over the pits.
      { col: 10, row: 11 }, { col: 11, row: 11 }, { col: 12, row: 11 },
      { col: 20, row: 11 }, { col: 21, row: 11 }, { col: 22, row: 11 },
      { col: 40, row: 11 }, { col: 41, row: 11 }, { col: 42, row: 11 },
      { col: 60, row: 11 }, { col: 61, row: 11 }, { col: 62, row: 11 },
      { col: 80, row: 11 }, { col: 81, row: 11 }, { col: 82, row: 11 }
    ],
    qBlocks: [
      { col: 11, row: 9, contents: 'mushroom' },
      { col: 21, row: 9, contents: 'coin' },
      { col: 41, row: 9, contents: 'coin' },
      { col: 61, row: 9, contents: 'mushroom' },
      { col: 81, row: 9, contents: 'coin' }
    ],
    coins: [
      // Walking height on each island.
      { col: 3, row: 13 }, { col: 6, row: 13 }, { col: 14, row: 13 }, { col: 25, row: 13 },
      { col: 33, row: 13 }, { col: 38, row: 13 }, { col: 45, row: 13 }, { col: 54, row: 13 },
      { col: 57, row: 13 }, { col: 64, row: 13 }, { col: 74, row: 13 }, { col: 77, row: 13 },
      { col: 85, row: 13 }, { col: 89, row: 13 },
      // On top of each bridge.
      { col: 10, row: 10 }, { col: 12, row: 10 }, { col: 20, row: 10 }, { col: 22, row: 10 },
      { col: 40, row: 10 }, { col: 42, row: 10 }, { col: 60, row: 10 }, { col: 62, row: 10 },
      { col: 80, row: 10 }, { col: 82, row: 10 }
    ],
    goombas: [6, 14, 25, 33, 45, 54, 75, 88],
    koopas: [18, 38, 55, 76],
    fireFlowers: [{ col: 4, row: 14 }],
    // Short, slow bars: a full-height jump over these pits should usually get through.
    fireBars: [
      { col: 29, row: 8, length: 3, speed: 60 },
      { col: 49, row: 8, length: 3, speed: -60 },
      { col: 69, row: 8, length: 3, speed: 60 }
    ],
    flagCol: 97,
    playerStart: { col: 2, row: 14 }
  },

  // 12 — goomba gauntlet over a broken causeway.
  {
    name: '12 Goomba Gauntlet',
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 58, fromPipe: true }],
    groundSpans: [
      { start: 0, end: 16 },
      { start: 20, end: 30 },
      { start: 34, end: 48 },
      { start: 52, end: 66 },
      { start: 70, end: W }
    ],
    pipes: [{ col: 24, height: 2 }, { col: 58, height: 3 }],
    bricks: [
      { col: 12, row: 11 }, { col: 13, row: 11 },
      { col: 38, row: 10 }, { col: 39, row: 10 }, { col: 40, row: 10 },
      { col: 60, row: 11 }, { col: 61, row: 11 },
      { col: 80, row: 9 }, { col: 81, row: 9 }, { col: 82, row: 9 }
    ],
    qBlocks: [
      { col: 13, row: 8, contents: 'mushroom' },
      { col: 39, row: 7, contents: 'coin' },
      { col: 81, row: 6, contents: 'coin' }
    ],
    coins: [
      { col: 6, row: 13 }, { col: 22, row: 13 }, { col: 27, row: 13 },
      { col: 44, row: 13 }, { col: 55, row: 13 }, { col: 74, row: 13 },
      { col: 85, row: 13 }, { col: 90, row: 13 }
    ],
    goombas: [10, 14, 22, 27, 36, 40, 44, 55, 62, 74, 82, 90],
    koopas: [30, 64],
    fireFlowers: [{ col: 8, row: 14 }],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 13 — koopa caverns: shells everywhere, low brick ceilings.
  {
    name: '13 Koopa Caverns',
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 28, fromPipe: true }, { col: 58, fromPipe: true }],
    groundSpans: [{ start: 0, end: W }],
    pipes: [
      { col: 16, height: 3 }, { col: 28, height: 4 },
      { col: 44, height: 2 }, { col: 58, height: 4 }, { col: 74, height: 3 }
    ],
    bricks: [
      { col: 20, row: 9 }, { col: 21, row: 9 }, { col: 22, row: 9 }, { col: 23, row: 9 },
      { col: 36, row: 10 }, { col: 37, row: 10 }, { col: 38, row: 10 },
      { col: 50, row: 9 }, { col: 51, row: 9 }, { col: 52, row: 9 },
      { col: 66, row: 10 }, { col: 67, row: 10 }, { col: 68, row: 10 },
      { col: 84, row: 9 }, { col: 85, row: 9 }, { col: 86, row: 9 }
    ],
    qBlocks: [
      { col: 22, row: 6, contents: 'mushroom' },
      { col: 51, row: 6, contents: 'coin' },
      { col: 85, row: 6, contents: 'coin' }
    ],
    coins: [
      { col: 10, row: 13 }, { col: 32, row: 13 }, { col: 48, row: 13 },
      { col: 62, row: 13 }, { col: 80, row: 13 }, { col: 92, row: 13 }
    ],
    goombas: [40, 70, 90],
    koopas: [8, 14, 26, 34, 42, 54, 62, 72, 82, 94],
    fireFlowers: [{ col: 5, row: 14 }],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 14 — sky fortress: floating platforms over a deep pit gauntlet.
  {
    name: '14 Sky Fortress',
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 70, fromPipe: true }],
    groundSpans: [
      { start: 0, end: 10 },
      { start: 15, end: 21 },
      { start: 26, end: 32 },
      { start: 40, end: 48 },
      { start: 54, end: 60 },
      { start: 66, end: 74 },
      { start: 80, end: W }
    ],
    pipes: [{ col: 44, height: 3 }, { col: 70, height: 4 }],
    bricks: [
      { col: 12, row: 10 }, { col: 13, row: 10 },
      { col: 23, row: 9 }, { col: 24, row: 9 },
      { col: 28, row: 11 },
      { col: 34, row: 8 }, { col: 35, row: 8 }, { col: 36, row: 8 },
      { col: 50, row: 9 }, { col: 51, row: 9 },
      { col: 62, row: 8 }, { col: 63, row: 8 },
      { col: 76, row: 10 }, { col: 77, row: 10 }
    ],
    qBlocks: [
      { col: 13, row: 7, contents: 'mushroom' },
      { col: 35, row: 5, contents: 'coin' },
      { col: 51, row: 6, contents: 'coin' },
      { col: 88, row: 11, contents: 'coin' }
    ],
    coins: [
      { col: 12, row: 8 }, { col: 23, row: 7 }, { col: 35, row: 6 },
      { col: 50, row: 7 }, { col: 62, row: 6 }, { col: 76, row: 8 },
      { col: 85, row: 13 }, { col: 92, row: 13 }
    ],
    goombas: [8, 18, 28, 44, 58, 70, 85, 92],
    koopas: [20, 46, 68, 88],
    fireFlowers: [{ col: 5, row: 14 }],
    flagCol: 97,
    playerStart: { col: 2, row: 14 }
  },

  // 15 — castle gates: the way into Bowser's castle. No boss.
  {
    name: '15 Castle Gates',
    night: true,
    purpleGoombas: true,
    groundSpans: [
      { start: 0, end: 18 },
      { start: 22, end: 34 },
      { start: 38, end: 54 },
      { start: 58, end: 72 },
      { start: 76, end: W }
    ],
    pipes: [{ col: 30, height: 3 }, { col: 64, height: 3 }],
    bricks: [
      { col: 14, row: 10 }, { col: 15, row: 10 },
      { col: 44, row: 9 }, { col: 45, row: 9 }, { col: 46, row: 9 },
      { col: 68, row: 10 }, { col: 69, row: 10 },
      // raised ledges before the flag
      { col: 82, row: 11 }, { col: 83, row: 11 },
      { col: 92, row: 11 }, { col: 93, row: 11 }
    ],
    qBlocks: [
      { col: 15, row: 7, contents: 'mushroom' },
      { col: 45, row: 6, contents: 'coin' },
      { col: 50, row: 9, contents: 'coin' }
    ],
    coins: [
      { col: 6, row: 13 }, { col: 12, row: 13 }, { col: 26, row: 13 },
      { col: 42, row: 13 }, { col: 48, row: 13 }, { col: 62, row: 13 },
      { col: 79, row: 13 }, { col: 88, row: 13 }
    ],
    goombas: [10, 26, 42, 50, 62, 70],
    koopas: [16, 48, 66],
    fireFlowers: [{ col: 5, row: 14 }, { col: 60, row: 14 }],
    flagCol: 98,
    playerStart: { col: 2, row: 14 }
  },

  // 16 — castle ramparts: pits along the outer wall, two of them under a short fire bar.
  {
    name: '16 Castle Ramparts',
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 37, fromPipe: true }, { col: 90, fromPipe: true }],
    groundSpans: [
      { start: 0, end: 17 },
      { start: 21, end: 31 },
      { start: 36, end: 48 },
      { start: 52, end: 63 },
      { start: 68, end: 78 },
      { start: 82, end: W }
    ],
    // Pipes and ledges sit where a full jump off them still lands on ground, not in a pit.
    pipes: [{ col: 37, height: 2 }, { col: 90, height: 2 }],
    bricks: [
      { col: 4, row: 11 }, { col: 5, row: 11 }, { col: 6, row: 11 },
      { col: 84, row: 11 }, { col: 85, row: 11 }, { col: 86, row: 11 }
    ],
    qBlocks: [
      { col: 5, row: 8, contents: 'mushroom' },
      { col: 85, row: 8, contents: 'coin' }
    ],
    coins: [
      { col: 12, row: 13 }, { col: 16, row: 13 }, { col: 23, row: 13 }, { col: 29, row: 13 },
      { col: 40, row: 13 }, { col: 44, row: 13 }, { col: 47, row: 13 }, { col: 54, row: 13 },
      { col: 62, row: 13 }, { col: 70, row: 13 }, { col: 74, row: 13 }, { col: 77, row: 13 },
      { col: 88, row: 13 }, { col: 94, row: 13 },
      // On the brick ledges.
      { col: 4, row: 10 }, { col: 6, row: 10 }, { col: 84, row: 10 }, { col: 86, row: 10 },
      // Over the two wide pits.
      { col: 33, row: 11 }, { col: 34, row: 11 }, { col: 65, row: 11 }, { col: 66, row: 11 }
    ],
    // The run-ups to both fire bar pits (cols 39-48 and 68-78) are kept clear of enemies.
    goombas: [10, 14, 26, 57, 87, 94],
    koopas: [24, 60],
    fireFlowers: [{ col: 9, row: 14 }],
    fireBars: [
      { col: 50, row: 8, length: 3, speed: 60 },
      { col: 80, row: 8, length: 3, speed: -60 }
    ],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 17 — hall of flames: solid castle floor, fire bars to hop over and one to stay under.
  {
    name: '17 Hall of Flames',
    castle: true,
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 46, fromPipe: true }, { col: 72, fromPipe: true }],
    groundSpans: [{ start: 0, end: W }],
    pipes: [{ col: 20, height: 2 }, { col: 46, height: 3 }, { col: 72, height: 3 }],
    // Ledges are placed so a jump off one comes down well short of the next fire bar.
    bricks: [
      { col: 23, row: 11 }, { col: 24, row: 11 }, { col: 25, row: 11 },
      { col: 49, row: 11 }, { col: 50, row: 11 }, { col: 51, row: 11 }, { col: 52, row: 11 },
      { col: 75, row: 10 }, { col: 76, row: 10 }, { col: 77, row: 10 }
    ],
    qBlocks: [
      { col: 24, row: 8, contents: 'mushroom' },
      { col: 51, row: 8, contents: 'coin' },
      { col: 76, row: 7, contents: 'coin' }
    ],
    coins: [
      { col: 6, row: 13 }, { col: 10, row: 13 }, { col: 17, row: 13 }, { col: 23, row: 13 },
      { col: 30, row: 13 }, { col: 36, row: 13 }, { col: 41, row: 13 }, { col: 44, row: 13 },
      { col: 51, row: 13 }, { col: 59, row: 13 }, { col: 62, row: 13 }, { col: 67, row: 13 },
      { col: 70, row: 13 }, { col: 78, row: 13 }, { col: 86, row: 13 }, { col: 93, row: 13 },
      // On the brick ledges.
      { col: 23, row: 10 }, { col: 25, row: 10 }, { col: 49, row: 10 }, { col: 52, row: 10 },
      { col: 75, row: 9 }, { col: 77, row: 9 }
    ],
    goombas: [8, 28, 34, 42, 54, 60, 68, 80, 88],
    koopas: [18, 50, 76, 94],
    fireFlowers: [{ col: 5, row: 14 }, { col: 50, row: 14 }],
    fireBars: [
      // Pivots on the floor: jump them early.
      { col: 14, row: 14, length: 3, speed: 60 },
      { col: 38, row: 14, length: 3, speed: -60 },
      { col: 64, row: 14, length: 3, speed: 60 },
      // Overhead: fine to walk under, risky to jump under.
      { col: 90, row: 10, length: 3, speed: -60 }
    ],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 18 — broken bridge: wide pits between islands; coins mark the jump arcs.
  {
    name: '18 Broken Bridge',
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 88, fromPipe: true }],
    groundSpans: [
      { start: 0, end: 10 },
      { start: 15, end: 21 },
      { start: 26, end: 36 },
      { start: 42, end: 47 },
      { start: 52, end: 64 },
      { start: 70, end: 75 },
      { start: 80, end: W }
    ],
    // No pipes or ledges before the pits: a full jump off one would land in the next pit.
    pipes: [{ col: 88, height: 2 }],
    bricks: [
      { col: 84, row: 11 }, { col: 85, row: 11 }, { col: 86, row: 11 }
    ],
    qBlocks: [
      { col: 5, row: 9, contents: 'mushroom' },
      { col: 85, row: 8, contents: 'coin' }
    ],
    coins: [
      { col: 8, row: 13 }, { col: 17, row: 13 }, { col: 20, row: 13 }, { col: 30, row: 13 },
      { col: 35, row: 13 }, { col: 44, row: 13 }, { col: 46, row: 13 }, { col: 54, row: 13 },
      { col: 63, row: 13 }, { col: 72, row: 13 }, { col: 74, row: 13 }, { col: 83, row: 13 },
      { col: 90, row: 13 }, { col: 94, row: 13 },
      // Arcs over the pits.
      { col: 12, row: 11 }, { col: 13, row: 11 }, { col: 23, row: 11 }, { col: 24, row: 11 },
      { col: 38, row: 10 }, { col: 39, row: 10 }, { col: 40, row: 10 },
      { col: 49, row: 11 }, { col: 50, row: 11 },
      { col: 66, row: 10 }, { col: 67, row: 10 }, { col: 68, row: 10 },
      { col: 77, row: 11 }, { col: 78, row: 11 }
    ],
    // The two small islands after the widest pits (42-47 and 70-75) have no enemies.
    goombas: [18, 33, 55, 62, 86, 94],
    koopas: [8, 35, 61, 92],
    fireFlowers: [{ col: 3, row: 14 }],
    // Both bars hang over solid ground, clear of where the pit jumps start and land.
    fireBars: [
      { col: 32, row: 10, length: 3, speed: -60 },
      { col: 58, row: 10, length: 3, speed: 60 }
    ],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 19 — throne road: the last corridor. Piranha pipes, a brick pyramid, fire bars and a crowd.
  {
    name: '19 Throne Road',
    castle: true,
    night: true,
    purpleGoombas: true,
    piranhas: [{ col: 16, fromPipe: true }, { col: 38, fromPipe: true }, { col: 82, fromPipe: true }],
    groundSpans: [{ start: 0, end: W }],
    pipes: [
      { col: 16, height: 3 }, { col: 38, height: 4 }, { col: 62, height: 3 }, { col: 82, height: 4 }
    ],
    bricks: [
      { col: 8, row: 11 }, { col: 9, row: 11 }, { col: 10, row: 11 },
      // One-block steps in front of the two tall pipes.
      { col: 37, row: 14 }, { col: 81, row: 14 },
      // Pyramid.
      { col: 48, row: 14 },
      { col: 49, row: 14 }, { col: 49, row: 13 },
      { col: 50, row: 14 }, { col: 50, row: 13 }, { col: 50, row: 12 },
      { col: 51, row: 14 }, { col: 51, row: 13 },
      { col: 52, row: 14 },
      { col: 57, row: 11 }, { col: 58, row: 11 }, { col: 59, row: 11 }
    ],
    qBlocks: [
      { col: 9, row: 8, contents: 'mushroom' },
      { col: 58, row: 8, contents: 'mushroom' }
    ],
    coins: [
      { col: 4, row: 13 }, { col: 13, row: 13 }, { col: 21, row: 13 }, { col: 27, row: 13 },
      { col: 33, row: 13 }, { col: 41, row: 13 }, { col: 46, row: 13 }, { col: 54, row: 13 },
      { col: 60, row: 13 }, { col: 65, row: 13 }, { col: 69, row: 13 }, { col: 72, row: 13 },
      { col: 78, row: 13 }, { col: 86, row: 13 }, { col: 94, row: 13 },
      // Pyramid peak and brick ledges.
      { col: 50, row: 11 },
      { col: 8, row: 10 }, { col: 10, row: 10 }, { col: 57, row: 10 }, { col: 59, row: 10 }
    ],
    goombas: [12, 20, 26, 45, 56, 60, 70, 88],
    koopas: [10, 42, 66, 92],
    // The second flower is for the fight with Bowser on the next level.
    fireFlowers: [{ col: 5, row: 14 }, { col: 90, row: 14 }],
    // Floor pivots, each out of reach of a jump off the pipe or ledge before it.
    fireBars: [
      { col: 30, row: 14, length: 3, speed: 60 },
      { col: 75, row: 14, length: 3, speed: -60 }
    ],
    flagCol: 96,
    playerStart: { col: 2, row: 14 }
  },

  // 20 — Bowser's Keep: the finale. Defeat Bowser to free Princess Peach from her cage and win.
  {
    name: "20 Bowser's Keep",
    castle: true,
    night: true,
    purpleGoombas: true,
    groundSpans: [{ start: 0, end: W }],
    pipes: [],
    bricks: [
      { col: 16, row: 11 }, { col: 17, row: 11 }, { col: 18, row: 11 },
      { col: 36, row: 10 }, { col: 37, row: 10 },
      { col: 56, row: 11 }, { col: 57, row: 11 }, { col: 58, row: 11 },
      { col: 72, row: 9 }, { col: 73, row: 9 }
    ],
    qBlocks: [
      { col: 10, row: 9, contents: 'mushroom' },
      { col: 37, row: 7, contents: 'coin' },
      { col: 62, row: 8, contents: 'mushroom' }
    ],
    coins: [
      { col: 5, row: 13 }, { col: 13, row: 13 }, { col: 22, row: 13 }, { col: 30, row: 13 },
      { col: 44, row: 13 }, { col: 52, row: 13 }, { col: 66, row: 13 }, { col: 78, row: 13 },
      { col: 17, row: 10 }, { col: 57, row: 10 }
    ],
    goombas: [14, 28, 40, 60, 70],
    koopas: [24, 50, 76],
    fireFlowers: [{ col: 6, row: 14 }, { col: 64, row: 14 }],
    fireBars: [{ col: 44, row: 8, length: 4, speed: 90 }],
    bowser: { col: 84, hp: 20 },
    princess: { col: 94 },
    flagCol: -1,
    playerStart: { col: 2, row: 14 }
  }
];
