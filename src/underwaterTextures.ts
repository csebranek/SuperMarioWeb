import Phaser from 'phaser';

/**
 * Textures for the underwater reef, drawn at runtime like the rest of the game.
 * Safe to call more than once: it does nothing if the textures already exist.
 */
export function buildUnderwaterTextures(scene: Phaser.Scene): void {
  if (scene.textures.exists('shark')) return;

  const make = (key: string, w: number, h: number, draw: (g: Phaser.GameObjects.Graphics) => void) => {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    draw(g);
    g.generateTexture(key, w, h);
    g.destroy();
  };

  // Sea floor: sandy tile with a few pebbles.
  make('tile-sand', 32, 32, (g) => {
    g.fillStyle(0xd9b777, 1);
    g.fillRect(0, 0, 32, 32);
    g.fillStyle(0xf0d9a4, 1);
    g.fillRect(0, 0, 32, 4);
    g.fillStyle(0xb8935a, 1);
    g.fillCircle(7, 14, 2);
    g.fillCircle(22, 9, 3);
    g.fillCircle(16, 25, 2);
    g.fillCircle(27, 24, 1.5);
    g.lineStyle(1, 0x6e5630, 0.6);
    g.strokeRect(0, 0, 32, 32);
  });

  // Reef rock: teal-grey stone with cracks.
  make('tile-reef', 32, 32, (g) => {
    g.fillStyle(0x3d6b73, 1);
    g.fillRect(0, 0, 32, 32);
    g.fillStyle(0x58929a, 1);
    g.fillRect(0, 0, 32, 5);
    g.fillStyle(0x2a4f57, 1);
    g.fillRect(4, 12, 8, 3);
    g.fillRect(18, 22, 10, 3);
    g.lineStyle(2, 0x1e3a40, 0.8);
    g.lineBetween(0, 20, 12, 14);
    g.lineBetween(20, 6, 32, 12);
    g.lineStyle(1, 0x1e3a40, 1);
    g.strokeRect(0, 0, 32, 32);
  });

  // Arrow pointing right: shaft, steel head, fletching at the back.
  make('arrow-shot', 22, 6, (g) => {
    g.fillStyle(0x8b5a2b, 1);
    g.fillRect(0, 2, 16, 2);
    g.fillStyle(0xbfc7cf, 1);
    g.fillTriangle(15, 0, 22, 3, 15, 6);
    g.fillStyle(0xe8e8e8, 1);
    g.fillTriangle(0, 0, 5, 2, 0, 3);
    g.fillTriangle(0, 6, 5, 4, 0, 3);
  });

  // Bow: an arc bulging to the right with a string. The arrow's aim rotates it.
  make('bow', 12, 30, (g) => {
    g.lineStyle(3, 0x7a4a1e, 1);
    g.beginPath();
    g.arc(-2, 15, 13, -Math.PI / 3, Math.PI / 3, false);
    g.strokePath();
    g.lineStyle(1, 0xf2f2f2, 1);
    g.lineBetween(4.5, 3.7, 4.5, 26.3);
  });

  // Shark (56x24), facing right: grey body, fin, pale belly, teeth.
  make('shark', 56, 24, (g) => {
    g.fillStyle(0x5f7d8e, 1);
    g.fillTriangle(24, 5, 33, 5, 27, 0);
    g.fillTriangle(0, 3, 12, 12, 0, 21);
    g.fillEllipse(30, 13, 48, 16);
    g.fillStyle(0xdfe8ee, 1);
    g.fillEllipse(30, 17, 40, 7);
    g.fillStyle(0xffffff, 1);
    g.fillTriangle(46, 16, 50, 16, 48, 19);
    g.fillTriangle(50, 16, 54, 16, 52, 19);
    g.fillStyle(0x111111, 1);
    g.fillCircle(44, 10, 2);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(44.6, 9.4, 0.7);
    g.lineStyle(1, 0x3d4f5b, 1);
    g.lineBetween(36, 8, 36, 17);
  });

  // Pufferfish (26x26): yellow ball with spikes all round.
  make('puffer', 26, 26, (g) => {
    g.lineStyle(2, 0xc77a1a, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.lineBetween(13 + Math.cos(a) * 8, 13 + Math.sin(a) * 8, 13 + Math.cos(a) * 12.5, 13 + Math.sin(a) * 12.5);
    }
    g.fillStyle(0xf4c542, 1);
    g.fillCircle(13, 13, 8.5);
    g.fillStyle(0xe6a82a, 1);
    g.fillEllipse(13, 16, 12, 7);
    g.fillStyle(0x111111, 1);
    g.fillCircle(16, 11, 1.8);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(16.6, 10.4, 0.6);
  });

  // Jellyfish (24x30): pink dome with trailing tentacles.
  make('jelly', 24, 30, (g) => {
    g.fillStyle(0xf38ad0, 0.85);
    g.fillEllipse(12, 10, 22, 18);
    g.fillStyle(0xffffff, 0.5);
    g.fillEllipse(9, 7, 6, 4);
    g.lineStyle(2, 0xf38ad0, 0.9);
    for (const x of [5, 9, 12, 15, 19]) {
      g.lineBetween(x, 17, x + ((x % 3) - 1) * 2, 29);
    }
  });

  // Air bubble (8x8): a thin light ring.
  make('bubble', 8, 8, (g) => {
    g.lineStyle(1, 0xcfefff, 0.9);
    g.strokeCircle(4, 4, 3.5);
  });
}
