import Phaser from 'phaser';
import { ARMOR, TILE, UNDERWATER } from '../constants';
import { Arrow } from '../objects/Arrow';
import { Coin } from '../objects/Coin';
import { Flag } from '../objects/Flag';
import { Jellyfish, Pufferfish, SeaCreature, Shark } from '../objects/SeaCreatures';
import type { PlayerSize } from '../objects/Player';
import { REEF } from '../underwaterLevel';
import { buildUnderwaterTextures } from '../underwaterTextures';
import { buildTextures } from '../textures';
import { playBowSound, playHurtSound, playPopSound } from '../audio/sfx';
import * as controls from '../input/controls';
import {
  EMERGE_KEY,
  HUD_KEY,
  LEVEL_KEY,
  SHIELD_KEY,
  SIZE_KEY,
  UNDERWATER_DONE_KEY,
  resetRunRegistry
} from './PlayScene';

/** Data PlayScene passes when entering: the pipe column to climb back out of. */
interface UnderwaterData {
  returnCol?: number;
}

/** Moves `current` toward `target` by at most `step`. */
function approach(current: number, target: number, step: number): number {
  if (current < target) return Math.min(current + step, target);
  return Math.max(current - step, target);
}

/**
 * Underwater reef, entered from the col-52 pipe on level 1-1.
 * The swimmer moves freely in 2D, shoots arrows automatically while FIRE is held,
 * and clears the reef by reaching the flag at the far end.
 */
export class UnderwaterScene extends Phaser.Scene {
  private swimmer!: Phaser.Physics.Arcade.Sprite;
  private bow!: Phaser.GameObjects.Image;
  private shieldRing!: Phaser.GameObjects.Image;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private coinGroup!: Phaser.Physics.Arcade.StaticGroup;
  private creatures!: Phaser.Physics.Arcade.Group;
  private arrows!: Phaser.Physics.Arcade.Group;
  private music?: Phaser.Sound.BaseSound;

  /** Pipe column to emerge from when the run returns to PlayScene. */
  private returnCol = 52;
  private facing: 1 | -1 = 1;
  private nextShotAt = 0;
  private invulnUntil = 0;
  private shielded = false;
  private alive = true;
  private cleared = false;
  private score = 0;
  private lives = 3;
  private coinsCollected = 0;

  constructor() {
    super('UnderwaterScene');
  }

  init(data: UnderwaterData): void {
    this.returnCol = data?.returnCol ?? 52;
  }

  preload(): void {
    // Normally already built by PlayScene; this guards against starting here directly.
    if (!this.textures.exists('player-small')) buildTextures(this);
    buildUnderwaterTextures(this);
    if (!this.cache.audio.exists('underwater')) this.load.audio('underwater', 'audio/underwater.wav');
  }

  create(): void {
    // Reset per-visit state: this scene instance is reused every time the pipe is taken.
    this.alive = true;
    this.cleared = false;
    this.facing = 1;
    this.nextShotAt = 0;
    this.invulnUntil = 0;
    this.score = (this.registry.get('score') as number | undefined) ?? 0;
    this.lives = (this.registry.get('lives') as number | undefined) ?? 3;
    this.coinsCollected = (this.registry.get('coins') as number | undefined) ?? 0;
    this.shielded = !!this.registry.get(SHIELD_KEY);

    const width = REEF.width;
    const height = REEF.height;
    this.physics.world.gravity.set(0, 0);
    this.physics.world.setBounds(0, 0, width, height);
    this.cameras.main.setBounds(0, 0, width, height);
    this.cameras.main.setBackgroundColor('#0a4a7a');

    this.buildScenery();
    this.startMusic();

    this.solids = this.physics.add.staticGroup();
    this.coinGroup = this.physics.add.staticGroup();
    this.creatures = this.physics.add.group();
    this.arrows = this.physics.add.group();

    // Sea floor (two tile rows) and reef rocks rising from it.
    const floorRow = REEF.floorY / TILE;
    for (let col = 0; col < width / TILE; col++) {
      this.addSolid(col, floorRow, 'tile-sand');
      this.addSolid(col, floorRow + 1, 'tile-sand');
    }
    for (const rock of REEF.rocks) {
      for (let col = rock.col; col < rock.col + rock.cols; col++) {
        for (let row = floorRow - rock.rows; row < floorRow; row++) this.addSolid(col, row, 'tile-reef');
      }
    }

    for (const c of REEF.coins) this.coinGroup.add(new Coin(this, c.x, c.y));

    for (const s of REEF.sharks) this.creatures.add(new Shark(this, s.x, s.y, s.minX, s.maxX));
    for (const p of REEF.puffers) this.creatures.add(new Pufferfish(this, p.x, p.y));
    for (const j of REEF.jellies) this.creatures.add(new Jellyfish(this, j.x, j.minY, j.maxY));

    // The swimmer, with a bow and a shield ring drawn over them.
    this.swimmer = this.physics.add.sprite(REEF.start.x, REEF.start.y, 'player-small');
    this.swimmer.setDepth(5);
    const swimBody = this.swimmer.body as Phaser.Physics.Arcade.Body;
    swimBody.setSize(18, 26).setOffset(2, 1);
    swimBody.setCollideWorldBounds(true);
    this.bow = this.add.image(REEF.start.x, REEF.start.y, 'bow').setDepth(6);
    this.shieldRing = this.add.image(REEF.start.x, REEF.start.y, 'armor-ring').setDepth(6).setVisible(false);

    this.cameras.main.startFollow(this.swimmer, true, 0.12, 0.12);
    this.cameras.main.setDeadzone(160, 100);

    // Collisions and overlaps.
    this.physics.add.collider(this.swimmer, this.solids);
    this.physics.add.collider(this.creatures, this.solids);
    this.physics.add.overlap(this.swimmer, this.coinGroup, (_s, coin) => {
      (coin as Coin).destroy();
      this.collectCoin();
    });
    this.physics.add.overlap(this.swimmer, this.creatures, (_s, creature) => {
      if (!(creature as SeaCreature).dead) this.hurtSwimmer();
    });
    this.physics.add.overlap(this.arrows, this.solids, (arrow) => (arrow as Arrow).embed());
    this.physics.add.overlap(this.arrows, this.creatures, (arrow, creature) =>
      this.onArrowHit(arrow as Arrow, creature as SeaCreature)
    );

    const flag = new Flag(this, REEF.flagCol * TILE + TILE / 2, REEF.floorY + TILE / 2);
    this.physics.add.overlap(this.swimmer, flag, () => this.completeReef());

    // Pause on the way out and keep the HUD visible (UIScene stays running).
    if (!this.scene.isActive('UIScene')) this.scene.launch('UIScene');
    this.scene.bringToTop('UIScene');
    this.registry.set('levelName', REEF.name);
    this.pushHud();

    this.showToast(`UNDERWATER!  Hold  ${controls.keyLabel('fire')}  to loose arrows`, 3800);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stopMusic());
  }

  update(time: number, delta: number): void {
    if (this.alive && !this.cleared && controls.wasPressed('pause')) {
      this.openPause();
      return;
    }
    if (!this.alive || this.cleared) return;

    this.swim(delta);
    this.shoot(time);
    for (const child of this.creatures.getChildren()) {
      const creature = child as SeaCreature;
      if (creature.active) creature.tick(time, delta, this.swimmer);
    }
    this.updateBowAndShield(time);
    this.updateSwimmerLook();
  }

  // --- Setup helpers --------------------------------------------------------

  private addSolid(col: number, row: number, key: string): void {
    this.solids.create(col * TILE + TILE / 2, row * TILE + TILE / 2, key).refreshBody();
  }

  /** Background gradient, light rays, seaweed, coral, and rising bubbles. */
  private buildScenery(): void {
    const screenW = this.cameras.main.width;
    const screenH = this.cameras.main.height;
    const width = REEF.width;
    const floorY = REEF.floorY;

    // Water gradient: fixed to the screen so it always fills the view.
    this.add
      .graphics()
      .setScrollFactor(0)
      .setDepth(-50)
      .fillGradientStyle(0x2a8fc7, 0x2a8fc7, 0x03264a, 0x03264a, 1)
      .fillRect(0, 0, screenW, screenH);

    // Faint sunlight rays slanting down from the surface.
    const rays = this.add.graphics().setDepth(-45);
    rays.fillStyle(0xffffff, 0.07);
    for (let x = 0; x < width; x += 260) {
      rays.fillPoints(
        [
          { x, y: 0 },
          { x: x + 70, y: 0 },
          { x: x + 180, y: REEF.height },
          { x: x + 110, y: REEF.height }
        ],
        true
      );
    }

    // Seaweed and coral on the sea floor, drawn behind the rocks.
    const deco = this.add.graphics().setDepth(-10);
    for (let x = 40; x < width; x += Phaser.Math.Between(90, 160)) {
      const h = Phaser.Math.Between(70, 130);
      deco.lineStyle(5, 0x2e8b57, 1);
      deco.beginPath();
      deco.moveTo(x, floorY);
      deco.lineTo(x + 10, floorY - h * 0.5);
      deco.lineTo(x - 8, floorY - h * 0.8);
      deco.lineTo(x + 6, floorY - h);
      deco.strokePath();
    }
    for (let x = 60; x < width; x += Phaser.Math.Between(110, 200)) {
      const r = Phaser.Math.Between(8, 16);
      deco.fillStyle(Phaser.Utils.Array.GetRandom([0xff7f9f, 0xff9e4a, 0xc86bff]), 1);
      deco.fillCircle(x, floorY - r + 2, r);
    }

    // Bubbles rising from the sea floor.
    this.time.addEvent({
      delay: 450,
      loop: true,
      callback: () => this.spawnBubble()
    });
  }

  private spawnBubble(): void {
    const x = Phaser.Math.Between(0, REEF.width);
    const bubble = this.add.image(x, REEF.floorY - 4, 'bubble').setDepth(-5).setAlpha(0.8);
    this.tweens.add({
      targets: bubble,
      y: -20,
      x: x + Phaser.Math.Between(-20, 20),
      alpha: 0.2,
      duration: Phaser.Math.Between(2200, 3400),
      ease: 'Sine.easeIn',
      onComplete: () => bubble.destroy()
    });
  }

  private startMusic(): void {
    this.music = this.sound.add('underwater', { loop: true, volume: 0.3 });
    this.music.play();
  }

  private stopMusic(): void {
    if (!this.music) return;
    this.music.stop();
    this.music.destroy();
    this.music = undefined;
  }

  // --- Swimming and shooting -------------------------------------------------

  /** Eases the swimmer toward the held direction, with a JUMP press acting as a stroke. */
  private swim(dtMs: number): void {
    const body = this.swimmer.body as Phaser.Physics.Arcade.Body;
    const step = UNDERWATER.swimAccel * (dtMs / 1000);
    const left = controls.isDown('left');
    const right = controls.isDown('right');
    const up = controls.isDown('jump');
    const down = controls.isDown('down') || controls.isDown('duck');

    const h = (right ? 1 : 0) - (left ? 1 : 0);
    if (h !== 0) this.facing = h > 0 ? 1 : -1;

    const targetVx = h * UNDERWATER.swimSpeedX;
    // With no vertical key (or both at once) the swimmer slowly sinks.
    const targetVy = up === down ? UNDERWATER.sink : up ? -UNDERWATER.swimSpeedY : UNDERWATER.swimSpeedY;
    body.setVelocityX(approach(body.velocity.x, targetVx, step));
    body.setVelocityY(approach(body.velocity.y, targetVy, step));

    if (controls.wasPressed('jump') && body.velocity.y > -UNDERWATER.strokeKick) {
      body.setVelocityY(-UNDERWATER.strokeKick);
    }
  }

  /** Direction the bow points: the held arrow keys, or straight ahead when none are held. */
  private aimVector(): { x: number; y: number } {
    let x = (controls.isDown('right') ? 1 : 0) - (controls.isDown('left') ? 1 : 0);
    const y = (controls.isDown('down') || controls.isDown('duck') ? 1 : 0) - (controls.isDown('jump') ? 1 : 0);
    if (x === 0 && y === 0) x = this.facing;
    const len = Math.hypot(x, y);
    return { x: x / len, y: y / len };
  }

  /** Fires automatically while FIRE is held, one arrow per cooldown. */
  private shoot(time: number): void {
    if (!controls.isDown('fire') || time < this.nextShotAt) return;
    this.nextShotAt = time + UNDERWATER.fireCooldownMs;

    const aim = this.aimVector();
    const body = this.swimmer.body as Phaser.Physics.Arcade.Body;
    const arrow = new Arrow(this, this.swimmer.x + aim.x * 14, this.swimmer.y + aim.y * 14);
    this.arrows.add(arrow);
    // Launch after adding to the group, since groups can reset a body's velocity.
    arrow.launch(aim.x, aim.y, body.velocity.x * 0.3);
    playBowSound(this.sound);
  }

  private onArrowHit(arrow: Arrow, creature: SeaCreature): void {
    if (arrow.stuck || creature.dead) return;
    arrow.embed();
    if (!creature.hit()) return;
    playPopSound(this.sound);
    this.addScore(this.pointsFor(creature));
  }

  private pointsFor(creature: SeaCreature): number {
    if (creature instanceof Shark) return UNDERWATER.sharkPoints;
    if (creature instanceof Pufferfish) return UNDERWATER.pufferPoints;
    return UNDERWATER.jellyPoints;
  }

  private updateBowAndShield(time: number): void {
    const aim = this.aimVector();
    this.bow.setPosition(this.swimmer.x + aim.x * 12, this.swimmer.y + aim.y * 12);
    this.bow.setRotation(Math.atan2(aim.y, aim.x));
    this.shieldRing.setPosition(this.swimmer.x, this.swimmer.y).setVisible(this.shielded);

    // Blink while invulnerable after a hit.
    const blinking = this.invulnUntil > time && Math.floor(time / 80) % 2 === 0;
    this.swimmer.setAlpha(blinking ? 0.3 : 1);
    this.bow.setAlpha(this.swimmer.alpha);
  }

  /** Flips the swimmer to face its direction and tilts it with its vertical speed. */
  private updateSwimmerLook(): void {
    const body = this.swimmer.body as Phaser.Physics.Arcade.Body;
    this.swimmer.setFlipX(this.facing < 0);
    this.swimmer.setAngle(Phaser.Math.Clamp(body.velocity.y * 0.06 * this.facing, -30, 30));
  }

  // --- Damage, pickups, and progress -----------------------------------------

  private collectCoin(): void {
    this.coinsCollected += 1;
    this.addScore(UNDERWATER.coinPoints);
    if (this.coinsCollected % ARMOR.coinThreshold === 0 && !this.shielded) {
      this.shielded = true;
      this.showToast(`${this.coinsCollected} COINS!  SHIELD ACQUIRED`, 2400);
      this.pushHud();
    }
  }

  /** A shark or puffer touched the swimmer: the shield absorbs one hit, otherwise it is fatal. */
  private hurtSwimmer(): void {
    const now = this.time.now;
    if (!this.alive || this.cleared || now < this.invulnUntil) return;
    playHurtSound(this.sound);

    if (this.shielded) {
      this.shielded = false;
      this.registry.set(SHIELD_KEY, false);
      this.invulnUntil = now + UNDERWATER.invulnMs;
      const body = this.swimmer.body as Phaser.Physics.Arcade.Body;
      body.setVelocity(-this.facing * 220, -90);
      this.showToast('SHIELD BLOCKED THE HIT!', 1800);
      this.pushHud();
      return;
    }
    this.die();
  }

  private die(): void {
    if (!this.alive) return;
    this.alive = false;
    this.lives -= 1;
    (this.swimmer.body as Phaser.Physics.Arcade.Body).enable = false;
    this.tweens.add({ targets: [this.swimmer, this.bow], angle: 180, alpha: 0.5, duration: 900 });
    this.pushHud();
    this.cameras.main.shake(250, 0.01);

    this.time.delayedCall(1200, () => {
      if (this.lives <= 0) {
        resetRunRegistry(this.registry);
        this.scene.stop('UIScene');
        this.scene.start('GameOverScene', { score: this.score, won: false });
        return;
      }
      this.saveProgress(false);
      // Same rule as a death on the main stage: lose one power level.
      const downSize: PlayerSize = this.registry.get(SIZE_KEY) === 'fire' ? 'big' : 'small';
      this.registry.set(SIZE_KEY, downSize);
      this.registry.set(EMERGE_KEY, this.returnCol);
      this.scene.start('PlayScene');
    });
  }

  /** Clears the reef: the flag is reached. Marks it done and returns to the pipe on level 1-1. */
  private completeReef(): void {
    if (this.cleared || !this.alive) return;
    this.cleared = true;
    this.addScore(UNDERWATER.clearPoints);
    this.showToast('REEF CLEARED!', 2400);

    this.time.delayedCall(1200, () => {
      const done = (this.registry.get(UNDERWATER_DONE_KEY) as number[] | undefined) ?? [];
      const level = (this.registry.get(LEVEL_KEY) as number | undefined) ?? 0;
      if (!done.includes(level)) this.registry.set(UNDERWATER_DONE_KEY, [...done, level]);
      this.saveProgress(true);
      this.registry.set(EMERGE_KEY, this.returnCol);
      this.scene.start('PlayScene');
    });
  }

  /** Writes the run's score, lives, coins, and shield back to the registry for PlayScene. */
  private saveProgress(keepShield: boolean): void {
    this.registry.set('score', this.score);
    this.registry.set('lives', this.lives);
    this.registry.set('coins', this.coinsCollected);
    this.registry.set(SHIELD_KEY, keepShield ? this.shielded : false);
  }

  private addScore(n: number): void {
    this.score += n;
    this.pushHud();
  }

  private pushHud(): void {
    this.registry.set(HUD_KEY, {
      score: this.score,
      coins: this.coinsCollected,
      lives: this.lives,
      level: REEF.name,
      armor: this.shielded,
      power: (this.registry.get(SIZE_KEY) as PlayerSize | undefined) ?? 'small',
      bossHp: undefined
    });
  }

  private openPause(): void {
    this.scene.pause();
    this.scene.launch('PauseScene', { from: 'UnderwaterScene' });
  }

  private showToast(text: string, durationMs = 3000): void {
    const cam = this.cameras.main;
    const label = this.add
      .text(cam.width / 2, 70, text, {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#ffffff',
        backgroundColor: '#000000aa',
        padding: { x: 10, y: 6 }
      })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(90);
    this.tweens.add({
      targets: label,
      alpha: 0,
      delay: Math.max(0, durationMs - 600),
      duration: 600,
      onComplete: () => label.destroy()
    });
  }
}
