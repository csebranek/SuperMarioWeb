import Phaser from 'phaser';
import { UNDERWATER } from '../constants';

/** Anything a sea creature can steer toward. */
export interface SwimTarget {
  x: number;
  y: number;
}

/**
 * Base class for swimming enemies: a physics sprite with no gravity that arrows can hit.
 * Subclasses steer themselves each frame in `tick()`.
 */
export abstract class SeaCreature extends Phaser.Physics.Arcade.Sprite {
  /** Hit points left. Each arrow takes one off. */
  hp: number;
  /** True once killed. A dead creature stops colliding, sinks, and is destroyed. */
  dead = false;

  constructor(scene: Phaser.Scene, x: number, y: number, texture: string, hp: number) {
    super(scene, x, y, texture);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.hp = hp;
    (this.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
  }

  /** Steers the creature for one frame. */
  abstract tick(timeMs: number, dtMs: number, target: SwimTarget): void;

  /** Takes one arrow hit. Returns true if the hit killed it. */
  hit(): boolean {
    if (this.dead) return false;
    this.hp -= 1;
    this.setTint(0xff7070);
    this.scene.time.delayedCall(90, () => {
      if (this.active && !this.dead) this.clearTint();
    });
    if (this.hp > 0) return false;
    this.kill();
    return true;
  }

  /** Stops the creature and sinks it out of view. */
  kill(): void {
    if (this.dead) return;
    this.dead = true;
    (this.body as Phaser.Physics.Arcade.Body).enable = false;
    this.setTint(0x6688aa);
    this.scene.tweens.add({
      targets: this,
      y: this.y + 60,
      angle: this.angle + 90,
      alpha: 0,
      duration: 700,
      ease: 'Sine.easeIn',
      onComplete: () => this.destroy()
    });
  }
}

/** Patrols a lane. Spots the swimmer nearby and lunges at them. */
export class Shark extends SeaCreature {
  private readonly minX: number;
  private readonly maxX: number;
  private dir: 1 | -1 = 1;
  private readonly phase = Math.random() * Math.PI * 2;

  constructor(scene: Phaser.Scene, x: number, y: number, minX: number, maxX: number) {
    super(scene, x, y, 'shark', UNDERWATER.sharkHp);
    this.minX = minX;
    this.maxX = maxX;
    this.setDepth(3);
    (this.body as Phaser.Physics.Arcade.Body).setSize(46, 18).setOffset(5, 3);
  }

  tick(timeMs: number, _dtMs: number, target: SwimTarget): void {
    if (this.dead) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const dx = target.x - this.x;
    const dy = target.y - this.y;

    if (Math.abs(dx) < UNDERWATER.sharkAggroX && Math.abs(dy) < UNDERWATER.sharkAggroY) {
      // Spotted the swimmer: lunge straight at them.
      const len = Math.hypot(dx, dy) || 1;
      body.setVelocity((dx / len) * UNDERWATER.sharkChaseSpeed, (dy / len) * UNDERWATER.sharkChaseSpeed);
      this.setFlipX(dx < 0);
      return;
    }

    // Patrol: swim back and forth in the lane, bobbing gently, turning at the ends or at rocks.
    if (this.x <= this.minX) this.dir = 1;
    else if (this.x >= this.maxX) this.dir = -1;
    else if (body.blocked.left) this.dir = 1;
    else if (body.blocked.right) this.dir = -1;
    this.setFlipX(this.dir < 0);
    body.setVelocity(this.dir * UNDERWATER.sharkSpeed, Math.sin(timeMs / 500 + this.phase) * 14);
  }
}

/** Drifts slowly. When the swimmer gets close it puffs up and drifts toward them. */
export class Pufferfish extends SeaCreature {
  private puff = 0;
  private readonly phase = Math.random() * Math.PI * 2;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'puffer', UNDERWATER.pufferHp);
    this.setDepth(3);
    (this.body as Phaser.Physics.Arcade.Body).setSize(20, 20).setOffset(3, 3);
  }

  tick(timeMs: number, dtMs: number, target: SwimTarget): void {
    if (this.dead) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    const dx = target.x - this.x;
    const dy = target.y - this.y;
    const dist = Math.hypot(dx, dy);

    if (dist < UNDERWATER.pufferAggro) {
      this.puff = Math.min(1, this.puff + dtMs / 350);
      const k = UNDERWATER.pufferDriftSpeed / (dist || 1);
      body.setVelocity(dx * k, dy * k);
    } else {
      this.puff = Math.max(0, this.puff - dtMs / 700);
      const t = timeMs / 1000 + this.phase;
      body.setVelocity(Math.cos(t) * 22, Math.sin(t * 1.3) * 16);
    }
    this.setScale(1 + 0.4 * this.puff);
  }
}

/** Pulses up and down between two heights, squashing and stretching with each beat. */
export class Jellyfish extends SeaCreature {
  private readonly amp: number;
  private readonly omega = 1.4;
  private phase = 0;

  constructor(scene: Phaser.Scene, x: number, minY: number, maxY: number) {
    super(scene, x, (minY + maxY) / 2, 'jelly', UNDERWATER.jellyHp);
    this.amp = (maxY - minY) / 2;
    this.setDepth(3);
    (this.body as Phaser.Physics.Arcade.Body).setSize(18, 22).setOffset(3, 4);
  }

  tick(_timeMs: number, dtMs: number): void {
    if (this.dead) return;
    const body = this.body as Phaser.Physics.Arcade.Body;
    this.phase += (dtMs / 1000) * this.omega;
    // Velocity is the derivative of a sine path, so the jelly follows that path smoothly.
    body.setVelocity(0, this.amp * this.omega * Math.cos(this.phase));
    const beat = Math.sin(this.phase * 2);
    this.setScale(1 - 0.1 * beat, 1 + 0.15 * beat);
  }
}
