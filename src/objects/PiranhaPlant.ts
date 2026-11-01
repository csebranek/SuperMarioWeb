import Phaser from 'phaser';

/** Full height of a plant above its pipe or the ground, in px. */
export const PIRANHA_HEIGHT = 40;
const RISE_SPEED = 60; // px/s
const HIDE_MIN_MS = 1800;
const HIDE_MAX_MS = 3000;
const UP_MS = 1400;
const MOUTH_MS = 300;
/** Below this visible height the plant can't hurt yet. */
const MIN_HIT_HEIGHT = 8;

type PlantState = 'hidden' | 'rising' | 'up' | 'falling';

/**
 * Piranha plant: rises out of a warp pipe or the ground, snaps for a moment, then retreats.
 * It hurts the player on contact and dies to a fireball. It has no physics body; the scene
 * checks contact against hitRect().
 */
export class PiranhaPlant extends Phaser.GameObjects.Sprite {
  public alive = true;
  private phase: PlantState = 'hidden';
  private timerMs: number;
  private mouthMs = 0;
  private mouthOpen = false;
  /** Px of the plant currently out of its pipe or the ground. */
  private riseHeight = 0;
  private readonly surfaceY: number;

  /**
   * @param x center x of the plant
   * @param surfaceY y of the top of the pipe or ground it comes out of
   */
  constructor(scene: Phaser.Scene, x: number, surfaceY: number) {
    super(scene, x, surfaceY + PIRANHA_HEIGHT, 'piranha-shut');
    this.surfaceY = surfaceY;
    // Drawn behind the pipe/ground tiles so it appears to come out of them.
    this.setOrigin(0.5, 1).setDepth(-1);
    scene.add.existing(this);
    this.timerMs = Phaser.Math.Between(HIDE_MIN_MS, HIDE_MAX_MS);
    this.applyPosition();
  }

  public tick(deltaMs: number): void {
    if (!this.alive) return;
    const dt = deltaMs / 1000;

    switch (this.phase) {
      case 'hidden':
        this.timerMs -= deltaMs;
        if (this.timerMs <= 0) {
          this.phase = 'rising';
        }
        break;
      case 'rising':
        this.riseHeight = Math.min(PIRANHA_HEIGHT, this.riseHeight + RISE_SPEED * dt);
        if (this.riseHeight >= PIRANHA_HEIGHT) {
          this.phase = 'up';
          this.timerMs = UP_MS;
          this.mouthMs = 0;
        }
        break;
      case 'up':
        this.timerMs -= deltaMs;
        this.mouthMs += deltaMs;
        if (this.mouthMs >= MOUTH_MS) {
          this.mouthMs = 0;
          this.mouthOpen = !this.mouthOpen;
          this.setTexture(this.mouthOpen ? 'piranha-open' : 'piranha-shut');
        }
        if (this.timerMs <= 0) this.phase = 'falling';
        break;
      case 'falling':
        this.riseHeight = Math.max(0, this.riseHeight - RISE_SPEED * dt);
        if (this.riseHeight <= 0) {
          this.phase = 'hidden';
          this.timerMs = Phaser.Math.Between(HIDE_MIN_MS, HIDE_MAX_MS);
          this.mouthOpen = false;
          this.setTexture('piranha-shut');
        }
        break;
    }
    this.applyPosition();
  }

  /** Area where the plant can hurt, or null while it is too far out of its pipe to matter. */
  public hitRect(): Phaser.Geom.Rectangle | null {
    if (!this.alive || this.riseHeight < MIN_HIT_HEIGHT) return null;
    return new Phaser.Geom.Rectangle(this.x - 11, this.surfaceY - this.riseHeight, 22, this.riseHeight);
  }

  /** Death: the plant spins and shrinks back out of view with a small puff, then is removed. */
  public kill(): void {
    if (!this.alive) return;
    this.alive = false;
    const puff = this.scene.add.circle(this.x, this.y - 12, 8, 0xffffff, 0.9).setDepth(this.depth + 1);
    this.scene.tweens.add({
      targets: puff,
      scale: 2.5,
      alpha: 0,
      duration: 350,
      onComplete: () => puff.destroy()
    });
    this.scene.tweens.add({
      targets: this,
      angle: 720,
      scale: 0,
      alpha: 0,
      duration: 500,
      ease: 'Quad.easeIn',
      onComplete: () => this.destroy()
    });
  }

  private applyPosition(): void {
    this.y = this.surfaceY + PIRANHA_HEIGHT - this.riseHeight;
  }
}
