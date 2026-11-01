import Phaser from 'phaser';
import { UNDERWATER } from '../constants';

/**
 * An arrow loosed from the swimmer's bow. Flies straight, sticks into whatever it hits,
 * then fades out. Create it, add it to a group, then call `launch()`.
 */
export class Arrow extends Phaser.Physics.Arcade.Sprite {
  /** True once the arrow has hit something (or timed out) and is fading out. */
  stuck = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'arrow-shot');
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.setDepth(4);
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
  }

  /** Sends the arrow along (dirX, dirY), a unit vector, with a share of the swimmer's sideways speed. */
  launch(dirX: number, dirY: number, inheritVx: number): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    this.setRotation(Math.atan2(dirY, dirX));
    body.setVelocity(dirX * UNDERWATER.arrowSpeed + inheritVx, dirY * UNDERWATER.arrowSpeed);
    this.scene.time.delayedCall(UNDERWATER.arrowLifetimeMs, () => {
      if (this.active && !this.stuck) this.embed();
    });
  }

  /** Stops the arrow where it is and fades it out. */
  embed(): void {
    if (this.stuck) return;
    this.stuck = true;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(0, 0);
    body.enable = false;
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      delay: 400,
      duration: 300,
      onComplete: () => this.destroy()
    });
  }
}
