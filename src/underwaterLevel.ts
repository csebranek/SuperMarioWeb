/**
 * Layout for the underwater reef, entered from the col-52 pipe on level 1-1.
 *
 * Coordinates are pixels unless noted. The sea floor fills the bottom two tile rows,
 * so its top sits at `floorY`. The swimmer can move anywhere above the floor; the
 * top of the water (y = 0) is a hard ceiling.
 */

const TILE_PX = 32;

export interface ReefLayout {
  name: string;
  /** Width of the reef in pixels. */
  width: number;
  /** Height of the water column in pixels. */
  height: number;
  /** Top of the sea floor in pixels. */
  floorY: number;
  /** Column of the end flag (the flag sits on the floor). */
  flagCol: number;
  start: { x: number; y: number };
  /** Reef rocks in tile units: `cols` wide, `rows` tall, rising from the sea floor. */
  rocks: { col: number; cols: number; rows: number }[];
  /** Sharks patrol between `minX` and `maxX` and lunge at the swimmer when close. */
  sharks: { x: number; y: number; minX: number; maxX: number }[];
  /** Pufferfish puff up and drift toward the swimmer when near. */
  puffers: { x: number; y: number }[];
  /** Jellyfish pulse up and down between `minY` and `maxY`. */
  jellies: { x: number; minY: number; maxY: number }[];
  coins: { x: number; y: number }[];
}

/** Evenly spaced coins from x0 to x1 at height y. */
function coinTrail(x0: number, x1: number, y: number, step = 40): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (let x = x0; x <= x1; x += step) out.push({ x, y });
  return out;
}

export const REEF: ReefLayout = {
  name: '1-1 Sunken Reef',
  width: 120 * TILE_PX,
  height: 17 * TILE_PX,
  floorY: 15 * TILE_PX,
  flagCol: 116,
  start: { x: 96, y: 240 },
  rocks: [
    { col: 20, cols: 2, rows: 4 },
    { col: 37, cols: 2, rows: 3 },
    { col: 50, cols: 2, rows: 5 },
    { col: 69, cols: 3, rows: 3 },
    { col: 85, cols: 2, rows: 5 },
    { col: 101, cols: 2, rows: 4 }
  ],
  sharks: [
    { x: 520, y: 300, minX: 400, maxX: 900 },
    { x: 1400, y: 200, minX: 1250, maxX: 1950 },
    { x: 2400, y: 250, minX: 2300, maxX: 2950 },
    { x: 3400, y: 300, minX: 3300, maxX: 3700 }
  ],
  puffers: [
    { x: 900, y: 380 },
    { x: 1800, y: 270 },
    { x: 2600, y: 360 },
    { x: 3100, y: 200 },
    { x: 3500, y: 380 }
  ],
  jellies: [
    { x: 1200, minY: 120, maxY: 360 },
    { x: 2000, minY: 200, maxY: 420 },
    { x: 3000, minY: 100, maxY: 300 }
  ],
  coins: [
    ...coinTrail(160, 500, 300),
    ...coinTrail(560, 760, 220),
    ...coinTrail(1300, 1500, 300),
    ...coinTrail(1980, 2240, 290),
    ...coinTrail(2800, 3150, 260, 45),
    ...coinTrail(3350, 3650, 260, 45)
  ]
};
