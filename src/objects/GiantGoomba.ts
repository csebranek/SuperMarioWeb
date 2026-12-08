import Phaser from 'phaser';
import { GIANT_GOOMBA, TILE, WORLD_HEIGHT } from '../constants';
import { Koopa } from './Koopa';

/**
 * Giant Goomba boss (level 5). Paces back and forth and, now and then, spits a
 * Koopa shell along the ground toward the player. The shells are ordinary
 * sliding shells: jump them, or stomp one to stop it, pick it up and throw it back.
 *
 * Requires `hp` hits (fireballs, stomps or returned shells) to defeat.
 */
export class GiantGoomba extends Phaser.Physics.Arcade.Sprite {
  public alive = true;
  public hp: number = GIANT_GOOMBA.hp;
  /** Until this scene time, touching the boss doesn't hurt the player (set after a stomp). */
  public contactSafeUntil = 0;

  private homeX: number;
  private dir: 1 | -1 = -1;
  /** Scene time of the next shell; 0 while the player is out of range. */
  private nextShellAt = 0;
  private lastPlayerX = 0;
  /** Group the spat shells join, so they behave like any other Koopa shell. */
  private shells: Phaser.Physics.Arcade.Group;
  private spatShells: Koopa[] = [];

  /**
   * @param x center x of the boss
   * @param groundY y of the top of the ground it stands on
   */
  constructor(
    scene: Phaser.Scene,
    x: number,
    groundY: number,
    shells: Phaser.Physics.Arcade.Group,
    hp: number = GIANT_GOOMBA.hp
  ) {
    super(scene, x, groundY, 'goomba');
    this.setScale(GIANT_GOOMBA.scale);
    this.y = groundY - this.displayHeight / 2 - 2;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.homeX = x;
    this.hp = hp;
    this.shells = shells;

    const body = this.body as Phaser.Physics.Arcade.Body;
    // Same proportions as a normal goomba; the body scales with the sprite.
    body.setSize(34, 31).setOffset(3, 5);
    body.setMaxVelocity(GIANT_GOOMBA.paceSpeed, 800);
    body.setVelocityX(GIANT_GOOMBA.paceSpeed * this.dir);
    body.setDragX(0);
    body.pushable = false;
  }

  public tick(now: number, playerX: number): void {
    if (!this.alive) return;
    const body = this.body as Phaser.Physics.Arcade.Body | undefined;
    if (!body) return;
    this.lastPlayerX = playerX;

    // Pace within ±paceRangeTiles of home.
    const range = GIANT_GOOMBA.paceRangeTiles * TILE;
    if (this.x < this.homeX - range) this.dir = 1;
    if (this.x > this.homeX + range) this.dir = -1;
    if (body.blocked.left) this.dir = 1;
    if (body.blocked.right) this.dir = -1;
    body.setVelocityX(GIANT_GOOMBA.paceSpeed * this.dir);

    // Shells: only while the player is close, and only every few seconds.
    if (Math.abs(playerX - this.x) > GIANT_GOOMBA.shellRangePx) {
      this.nextShellAt = 0;
    } else if (this.nextShellAt === 0) {
      this.nextShellAt = now + GIANT_GOOMBA.firstShellMs;
    } else if (now >= this.nextShellAt) {
      this.nextShellAt = now + Phaser.Math.Between(GIANT_GOOMBA.shellMinMs, GIANT_GOOMBA.shellMaxMs);
      // Telegraph: the boss flashes, then spits.
      this.scene.tweens.add({
        targets: this,
        alpha: 0.5,
        duration: GIANT_GOOMBA.shellTelegraphMs / 6,
        yoyo: true,
        repeat: 2
      });
      this.scene.time.delayedCall(GIANT_GOOMBA.shellTelegraphMs, () => {
        if (this.alive && this.active) this.spitShell();
      });
    }

    // Shells that slid off into a pit are gone for good.
    this.spatShells = this.spatShells.filter((k) => {
      if (!k.active) return false;
      if (k.y < WORLD_HEIGHT + 100) return true;
      k.destroy();
      return false;
    });
  }

  /** Launches a sliding shell along the ground, away from the boss on the player's side. */
  private spitShell(): void {
    const body = this.body as Phaser.Physics.Arcade.Body;
    const aim: 1 | -1 = this.lastPlayerX < this.x ? -1 : 1;
    const x = aim === 1 ? body.right + 16 : body.left - 16;
    const shell = new Koopa(this.scene, x, body.bottom - 12);
    this.shells.add(shell);
    // Adding to a group resets the body, so turn it into a sliding shell afterwards.
    shell.stomp();
    shell.kick(this.x);
    this.spatShells.push(shell);
  }

  /** Deduct one HP. Returns true when the Giant Goomba is defeated. */
  public hit(): boolean {
    if (!this.alive) return false;
    this.hp -= 1;
    if (this.hp > 0) {
      this.setTint(0xff6666);
      this.scene.time.delayedCall(120, () => {
        if (this.alive && this.active) this.clearTint();
      });
      return false;
    }
    // Defeated: squashed flat on the spot, like a stomped goomba.
    this.alive = false;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const feetY = body.bottom;
    body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.clearTint();
    this.setAlpha(1);
    this.setTexture('goomba-flat');
    this.y = feetY - this.displayHeight / 2;
    this.scene.time.delayedCall(800, () => this.destroy());
    return true;
  }
}
