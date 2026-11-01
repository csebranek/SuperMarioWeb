import Phaser from 'phaser';
import { ENEMY } from '../constants';

/** Hits closer together than this count as one, so a shell resting on a goomba is one hit. */
const HIT_COOLDOWN_MS = 250;

/**
 * A Goomba walks in one direction at a constant speed, reverses when it hits
 * a wall, and dies when stomped from above.
 */
export class Goomba extends Phaser.Physics.Arcade.Sprite {
  public alive = true;
  /** Hits left before this goomba is destroyed. Subclasses raise this for tougher variants. */
  protected hp = 1;
  private dir: 1 | -1 = -1;
  /** Scene time of the last hit that landed. */
  private lastHitAt = -Infinity;

  constructor(scene: Phaser.Scene, x: number, y: number, texture = 'goomba') {
    super(scene, x, y, texture);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    const body = this.body as Phaser.Physics.Arcade.Body;
    // Matches the enlarged 40x36 goomba texture (about 1.4x the original hitbox).
    body.setSize(34, 31).setOffset(3, 5);
    body.setVelocityX(ENEMY.goombaSpeed * this.dir);
  }

  /** Re-apply walking velocity (call after adding to a group). */
  public kickstart(): void {
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(ENEMY.goombaSpeed * this.dir);
  }

  public tick(): void {
    if (!this.alive) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    // Reverse direction when blocked horizontally.
    if (body.blocked.left || body.blocked.right) {
      this.reverse(ENEMY.goombaSpeed);
    }
    // Ledge detection: when grounded, probe just past the leading foot for a
    // solid tile. If none, reverse so we don't walk off the edge.
    if (body.blocked.down) {
      const probeX = this.dir === 1 ? body.right + 2 : body.left - 4;
      const probeY = body.bottom + 2;
      const hits = this.scene.physics.overlapRect(probeX, probeY, 2, 6, false, true);
      if (hits.length === 0) {
        this.reverse(ENEMY.goombaSpeed);
      }
    }
  }

  private reverse(speed: number): void {
    this.dir = this.dir === 1 ? -1 : 1;
    (this.body as Phaser.Physics.Arcade.Body).setVelocityX(speed * this.dir);
  }

  /**
   * Applies one hit from a stomp, fireball, or shell. Returns true if this hit destroyed the goomba.
   */
  public takeHit(): boolean {
    if (!this.alive) return false;
    const now = this.scene.time.now;
    if (now - this.lastHitAt < HIT_COOLDOWN_MS) return false;
    this.lastHitAt = now;
    this.hp -= 1;
    if (this.hp <= 0) {
      this.stomp();
      return true;
    }
    // Flash so the player can see the hit landed.
    this.scene.tweens.add({ targets: this, alpha: 0.3, yoyo: true, duration: 80, repeat: 2 });
    return false;
  }

  public stomp(): void {
    if (!this.alive) return;
    this.alive = false;
    this.setTexture('goomba-flat');
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    body.checkCollision.none = true;
    this.scene.time.delayedCall(500, () => this.destroy());
  }
}
