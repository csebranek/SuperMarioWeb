import Phaser from 'phaser';
import { FIREBAR } from '../constants';

/**
 * A rotating bar of fireballs anchored on a pivot block. Collision is a
 * simple circle-vs-rect test done by the scene each frame (the segments have
 * no physics bodies).
 */
export class FireBar {
  private segments: Phaser.GameObjects.Image[] = [];
  private angle: number;

  constructor(
    scene: Phaser.Scene,
    private readonly cx: number,
    private readonly cy: number,
    length: number,
    private readonly degPerSec: number,
    startDeg = 0
  ) {
    this.angle = startDeg;
    for (let i = 0; i < length; i++) {
      this.segments.push(scene.add.image(cx, cy, 'fire-segment').setDepth(5));
    }
    this.layout();
  }

  public tick(deltaMs: number): void {
    this.angle = (this.angle + (this.degPerSec * deltaMs) / 1000) % 360;
    this.layout();
  }

  public hits(rect: Phaser.Geom.Rectangle): boolean {
    const r2 = FIREBAR.hitRadius * FIREBAR.hitRadius;
    return this.segments.some((s) => {
      const nx = Phaser.Math.Clamp(s.x, rect.left, rect.right);
      const ny = Phaser.Math.Clamp(s.y, rect.top, rect.bottom);
      return (s.x - nx) ** 2 + (s.y - ny) ** 2 < r2;
    });
  }

  private layout(): void {
    const rad = Phaser.Math.DegToRad(this.angle);
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    this.segments.forEach((s, i) => {
      const d = i * FIREBAR.segmentSpacing;
      s.setPosition(this.cx + dx * d, this.cy + dy * d);
    });
  }
}
