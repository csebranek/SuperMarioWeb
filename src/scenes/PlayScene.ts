import Phaser from 'phaser';
import { TILE, WORLD_WIDTH, WORLD_HEIGHT, ARMOR, BOSS, FIRE, GIANT_GOOMBA } from '../constants';
import { buildTextures } from '../textures';
import { LEVELS, LevelData } from '../levels';
import { tileCenter } from '../utils';
import { Player, PlayerSize } from '../objects/Player';
import { Goomba } from '../objects/Goomba';
import { PurpleGoomba } from '../objects/PurpleGoomba';
import { Koopa } from '../objects/Koopa';
import { Coin } from '../objects/Coin';
import { Mushroom } from '../objects/Mushroom';
import { Flag } from '../objects/Flag';
import { FireFlower } from '../objects/FireFlower';
import { Fireball } from '../objects/Fireball';
import { BigFireball } from '../objects/BigFireball';
import { Bowser } from '../objects/Bowser';
import { Wario } from '../objects/Wario';
import { GiantGoomba } from '../objects/GiantGoomba';
import { ThrowingKnife } from '../objects/ThrowingKnife';
import { Bomb } from '../objects/Bomb';
import { FireBar } from '../objects/FireBar';
import { PiranhaPlant } from '../objects/PiranhaPlant';
import { playHurtSound } from '../audio/sfx';
import * as controls from '../input/controls';

interface SolidData {
  type: 'ground' | 'brick' | 'pipe' | 'q' | 'used';
  contents?: 'coin' | 'mushroom';
}

export const HUD_KEY = 'hud';
export const LEVEL_KEY = 'levelIndex';
export const SIZE_KEY = 'playerSize';
/** True while the player is in the level's underground bonus area. */
export const BONUS_KEY = 'inBonus';
/** Pipe column to climb out of when returning from the bonus area. */
export const EMERGE_KEY = 'emergeCol';
/** Level indices whose underground area has been finished; their entry pipe stays closed. */
export const BONUS_DONE_KEY = 'bonusDone';
/** Whether the player still holds a shield, carried between levels and bonus trips. */
export const SHIELD_KEY = 'shield';
export const AUTOFIRE_KEY = 'autoFire';
/** Level indices whose underwater reef has been cleared; their underwater pipe stays closed. */
export const UNDERWATER_DONE_KEY = 'underwaterDone';
/** How long the Wario celebration clip plays before the level music resumes (ms). */
const CELEBRATE_MS = 2900;

/** Resets the run (score, lives, progress). */
export function resetRunRegistry(registry: Phaser.Data.DataManager): void {
  registry.set('score', 0);
  registry.set('lives', 3);
  registry.set('coins', 0);
  registry.set(SHIELD_KEY, false);
  registry.set(AUTOFIRE_KEY, false);
  registry.set(LEVEL_KEY, 0);
  registry.set(SIZE_KEY, 'small');
  registry.set(BONUS_KEY, false);
  registry.set(BONUS_DONE_KEY, []);
  registry.set(UNDERWATER_DONE_KEY, []);
}

export class PlayScene extends Phaser.Scene {
  private player!: Player;
  private solids!: Phaser.Physics.Arcade.StaticGroup;
  private lava!: Phaser.Physics.Arcade.StaticGroup;
  private fireBars: FireBar[] = [];
  private piranhas: PiranhaPlant[] = [];
  private heldShell?: Koopa;
  private music?: Phaser.Sound.BaseSound;
  private inBonus = false;
  /** True while a pipe enter/exit animation is playing. */
  private busy = false;
  private coins!: Phaser.Physics.Arcade.StaticGroup;
  private goombas!: Phaser.Physics.Arcade.Group;
  private koopas!: Phaser.Physics.Arcade.Group;
  private mushrooms!: Phaser.Physics.Arcade.Group;
  private fireFlowers!: Phaser.Physics.Arcade.StaticGroup;
  private fireballs!: Phaser.Physics.Arcade.Group;
  private bigFireballs!: Phaser.Physics.Arcade.Group;
  private warioProjectiles!: Phaser.Physics.Arcade.Group;
  private flag?: Flag;
  private bowser?: Bowser;
  private wario?: Wario;
  private giantGoomba?: GiantGoomba;
  /** Finale cage and the princess inside it (level 20 only). */
  private cage?: Phaser.GameObjects.Image;
  private princess?: Phaser.GameObjects.Image;
  /** Set once Wario is on screen, so the battle track starts only then. */
  private battleStarted = false;
  private onPole = false;

  private score = 0;
  private lives = 3;
  private coinsCollected = 0;
  private levelCleared = false;
  private levelIndex = 0;
  private level!: LevelData;
  /** Dev-only debug readout (column/row under the player). Only created when import.meta.env.DEV. */
  private debugText?: Phaser.GameObjects.Text;

  constructor() {
    super('PlayScene');
  }

  preload(): void {
    if (!this.textures.exists('player-small')) buildTextures(this);
    if (!this.cache.audio.exists('overworld')) this.load.audio('overworld', 'audio/overworld.wav');
    if (!this.cache.audio.exists('scary')) this.load.audio('scary', 'audio/scary.wav');
    if (!this.cache.audio.exists('castle')) this.load.audio('castle', 'audio/castle.wav');
    if (!this.cache.audio.exists('battle')) this.load.audio('battle', 'audio/battle.wav');
    if (!this.cache.audio.exists('celebrate')) this.load.audio('celebrate', 'audio/celebrate.wav');
  }

  create(): void {
    this.levelIndex = (this.registry.get(LEVEL_KEY) as number | undefined) ?? 0;
    this.score = (this.registry.get('score') as number | undefined) ?? 0;
    this.lives = (this.registry.get('lives') as number | undefined) ?? 3;
    this.coinsCollected = (this.registry.get('coins') as number | undefined) ?? 0;
    const persistedSize =
      (this.registry.get(SIZE_KEY) as PlayerSize | undefined) ?? 'small';
    this.levelCleared = false;
    this.bowser = undefined;
    this.wario = undefined;
    this.giantGoomba = undefined;
    this.cage = undefined;
    this.princess = undefined;
    this.battleStarted = false;
    this.heldShell = undefined;
    this.fireBars = [];
    this.piranhas = [];
    this.busy = false;
    this.onPole = false;
    const mainLevel = LEVELS[this.levelIndex];
    this.inBonus = !!this.registry.get(BONUS_KEY) && !!mainLevel.bonusPipe;
    this.level = this.inBonus ? mainLevel.bonusPipe!.level : mainLevel;
    const emergeCol = this.registry.get(EMERGE_KEY) as number | undefined;
    this.registry.remove(EMERGE_KEY);

    this.physics.world.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT + 600);
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.setBackgroundColor(
      this.level.castle ? '#000000' : this.level.night ? '#0b1030' : '#5c94fc'
    );
    if (!this.level.castle) this.buildBackground();

    // Background music. The battle track takes over once Wario is on screen (see update()).
    this.startTrack(this.baseTrack());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.music?.stop();
      this.music?.destroy();
      this.music = undefined;
    });

    this.solids = this.physics.add.staticGroup();
    this.lava = this.physics.add.staticGroup();
    this.coins = this.physics.add.staticGroup();
    this.fireFlowers = this.physics.add.staticGroup();
    this.goombas = this.physics.add.group();
    this.koopas = this.physics.add.group();
    this.mushrooms = this.physics.add.group();
    this.fireballs = this.physics.add.group();
    this.bigFireballs = this.physics.add.group();
    this.warioProjectiles = this.physics.add.group();

    this.buildLevel();
    this.spawnPlayer(persistedSize);
    if (emergeCol !== undefined) this.emergeFromPipe(emergeCol);
    this.wireCollisions();

    this.cameras.main.startFollow(this.player, true, 0.15, 0.15);
    this.cameras.main.setDeadzone(120, 80);

    this.registry.set('levelName', this.level.name);
    this.pushHud();

    if (!this.scene.isActive('UIScene')) this.scene.launch('UIScene');
    this.scene.bringToTop('UIScene');

    // Debug readout: dev server only (npm run dev). Production builds never create it.
    if (import.meta.env.DEV) {
      // Top-right, in a dark box so it stays readable over any background.
      this.debugText = this.add
        .text(this.cameras.main.width - 12, 44, '', {
          fontFamily: 'monospace',
          fontSize: '18px',
          color: '#ffe14d',
          backgroundColor: '#000000cc',
          padding: { x: 8, y: 4 }
        })
        .setOrigin(1, 0)
        .setScrollFactor(0)
        .setDepth(90);
    }

    // Announce the boss on any level that has one.
    if (this.level.bowser) {
      this.showToast('BOWSER APPROACHES!', 3200);
    }
    if (this.level.wario) {
      this.showToast('WARIO IS HERE!  Use fireballs to beat him', 3600);
    }
    if (this.level.giantGoomba) {
      this.showToast('GIANT GOOMBA AHEAD!  Stomp it or throw its shells back', 3600);
    }
  }

  /** Music for normal play: castle loop in the lava bonus and castle levels, night loop, else overworld. */
  private baseTrack(): string {
    if (this.level.castle) return 'castle';
    return this.level.night ? 'scary' : 'overworld';
  }

  /** Swaps the background music for the given loop. */
  private startTrack(key: string): void {
    this.music?.stop();
    this.music?.destroy();
    this.music = this.sound.add(key, { loop: true, volume: 0.35 });
    this.music.play();
  }

  /** Scatters decorative, non-colliding clouds/hills/bushes/grass behind the level. */
  private buildBackground(): void {
    if (this.level.night) {
      this.buildNightBackground();
      return;
    }
    const groundY = 15 * TILE; // top of the ground tiles

    // True if every sampled x position (in pixels) has ground beneath it —
    // used to keep ground-hugging scenery from floating over pits.
    const isGrounded = (x: number, halfWidth: number): boolean => {
      const cols = [x - halfWidth, x, x + halfWidth].map((px) => Math.floor(px / TILE));
      return cols.every((col) => this.level.groundSpans.some((s) => col >= s.start && col <= s.end));
    };

    // Clouds drift slowly in the distance, with randomized size/height/spacing.
    for (let x = 100; x < WORLD_WIDTH; x += Phaser.Math.Between(320, 560)) {
      const y = Phaser.Math.Between(40, 140);
      const scale = Phaser.Math.FloatBetween(0.45, 0.8);
      this.add.image(x, y, 'bg-cloud').setScale(scale).setScrollFactor(0.3).setDepth(-40);
    }

    // Rolling hills sit on the horizon, behind the bushes — also skipped
    // wherever they'd overhang a pit.
    for (let x = 60; x < WORLD_WIDTH; x += Phaser.Math.Between(260, 380)) {
      if (!isGrounded(x, 90)) continue;
      this.add.image(x, groundY, 'bg-hill').setOrigin(0.5, 1).setScrollFactor(1).setDepth(-30);
    }

    // Bushes hug the ground line just in front of the hills — smaller, more
    // randomly spaced/sized, and skipped wherever they'd overhang a pit.
    for (let x = 40; x < WORLD_WIDTH; x += Phaser.Math.Between(280, 460)) {
      const scale = Phaser.Math.FloatBetween(0.5, 0.8);
      if (!isGrounded(x, (90 * scale) / 2)) continue;
      this.add
        .image(x, groundY, 'bg-bush')
        .setOrigin(0.5, 1)
        .setScale(scale)
        .setScrollFactor(1)
        .setDepth(-20);
    }

    // Small grass tufts are scattered more densely along the ground — also
    // randomized in size and skipped over pits.
    for (let x = 20; x < WORLD_WIDTH; x += Phaser.Math.Between(100, 200)) {
      const scale = Phaser.Math.FloatBetween(0.6, 1);
      if (!isGrounded(x, (40 * scale) / 2)) continue;
      this.add
        .image(x, groundY, 'bg-grass')
        .setOrigin(0.5, 1)
        .setScale(scale)
        .setScrollFactor(1)
        .setDepth(-20);
    }
  }

  /** Night variant: starry sky, a moon and dark pine silhouettes instead of the day scenery. */
  private buildNightBackground(): void {
    const groundY = 15 * TILE;
    for (let i = 0; i < 140; i++) {
      const x = Phaser.Math.Between(0, WORLD_WIDTH);
      const y = Phaser.Math.Between(20, 300);
      const r = Math.random() < 0.2 ? 2 : 1;
      this.add
        .circle(x, y, r, 0xffffff, Phaser.Math.FloatBetween(0.4, 1))
        .setScrollFactor(0.2)
        .setDepth(-45);
    }
    this.add.circle(860, 90, 34, 0xfff6c8).setScrollFactor(0.2).setDepth(-44);

    const pines = this.add.graphics().setDepth(-30);
    pines.fillStyle(0x0d1a33, 1);
    for (let x = 30; x < WORLD_WIDTH; x += Phaser.Math.Between(70, 130)) {
      const col = Math.floor(x / TILE);
      if (!this.level.groundSpans.some((s) => col >= s.start && col <= s.end)) continue;
      const w = Phaser.Math.Between(40, 64);
      const h = Phaser.Math.Between(90, 170);
      pines.fillTriangle(x - w / 2, groundY, x + w / 2, groundY, x, groundY - h);
    }
  }

  private buildLevel(): void {
    const groundKey = this.level.castle ? 'tile-castle' : 'tile-ground';
    const brickKey = this.level.castle ? 'tile-castle' : 'tile-brick';
    for (const span of this.level.groundSpans) {
      for (let c = span.start; c <= span.end; c++) {
        this.addSolid(c, 15, groundKey, 'ground');
        this.addSolid(c, 16, groundKey, 'ground');
      }
    }
    // Once a level's underground area is finished, its entry pipe closes (plain pipe, no marker).
    const entryOpen = !!this.level.bonusPipe && !this.bonusLocked();
    const underwaterOpen = !!this.level.underwaterPipe && !this.underwaterLocked();
    for (const pipe of this.level.pipes) {
      // Open entrance pipes are purple with a lip and a marker arrow.
      const isEntry =
        (entryOpen && pipe.col === this.level.bonusPipe?.col) ||
        (underwaterOpen && pipe.col === this.level.underwaterPipe?.col);
      for (let i = 0; i < pipe.height; i++) {
        const isTop = i === pipe.height - 1;
        const key = isEntry ? (isTop ? 'tile-pipe-entry-top' : 'tile-pipe-entry') : 'tile-pipe';
        this.addSolid(pipe.col, 14 - i, key, 'pipe');
        this.addSolid(pipe.col + 1, 14 - i, key, 'pipe');
      }
      if (isEntry) this.addEntryMarker(pipe);
    }
    // Horizontal exit tube (bonus areas): two tiles tall, mouth on the left.
    const exit = this.level.exitPipe;
    if (exit) {
      for (let c = exit.col; c < exit.col + exit.length; c++) {
        const key = c === exit.col ? 'tile-pipe-side-lip' : 'tile-pipe-side-body';
        this.addSolid(c, 13, key, 'pipe');
        this.addSolid(c, 14, key, 'pipe');
      }
      this.addExitMarker(exit);
    }
    for (const b of this.level.bricks) {
      this.addSolid(b.col, b.row, brickKey, 'brick');
    }
    for (const q of this.level.qBlocks) {
      const tile = this.addSolid(q.col, q.row, 'tile-question', 'q');
      (tile.getData('solid') as SolidData).contents = q.contents;
    }
    for (const c of this.level.coins) {
      const pos = tileCenter(c.col, c.row);
      this.coins.add(new Coin(this, pos.x, pos.y));
    }
    for (const col of this.level.goombas) {
      const pos = tileCenter(col, 14);
      const g = this.level.purpleGoombas
        ? new PurpleGoomba(this, pos.x, pos.y)
        : new Goomba(this, pos.x, pos.y);
      this.goombas.add(g);
      g.kickstart();
    }
    for (const col of this.level.koopas) {
      const pos = tileCenter(col, 14);
      const k = new Koopa(this, pos.x, pos.y);
      this.koopas.add(k);
      k.kickstart();
    }
    if (this.level.fireFlowers) {
      for (const f of this.level.fireFlowers) {
        const p = tileCenter(f.col, f.row);
        this.fireFlowers.add(new FireFlower(this, p.x, p.y));
      }
    }
    if (this.level.bowser) {
      const p = tileCenter(this.level.bowser.col, 13);
      this.bowser = new Bowser(this, p.x, p.y, this.bigFireballs, (sx, sy) =>
        this.triggerShockwave(sx, sy), this.level.bowser.hp
      );
    }
    if (this.level.wario) {
      const p = tileCenter(this.level.wario.col, 13);
      this.wario = new Wario(
        this,
        p.x,
        p.y,
        this.warioProjectiles,
        (sx, sy) => this.triggerShockwave(sx, sy),
        this.level.wario.hp
      );
    }
    if (this.level.giantGoomba) {
      const x = this.level.giantGoomba.col * TILE + TILE / 2;
      this.giantGoomba = new GiantGoomba(this, x, 15 * TILE, this.koopas, this.level.giantGoomba.hp);
    }
    if (this.level.princess) {
      // Finale: Peach waits in a cage on the ground until Bowser is defeated.
      const cx = this.level.princess.col * TILE + TILE / 2;
      const groundTop = 15 * TILE;
      this.princess = this.add.image(cx, groundTop - 8, 'princess').setOrigin(0.5, 1).setDepth(2);
      this.cage = this.add.image(cx, groundTop, 'cage').setOrigin(0.5, 1).setDepth(3);
    }

    this.buildHazards();
    this.buildPiranhas();
    if (this.level.flagCol >= 0) {
      const fp = tileCenter(this.level.flagCol, 15);
      this.flag = new Flag(this, fp.x, fp.y);
    }
  }

  /** Lava fills every gap between ground spans; fire bars hang off pivot blocks. */
  private buildHazards(): void {
    if (this.level.castle) {
      const spans = [...this.level.groundSpans].sort((a, b) => a.start - b.start);
      for (let i = 0; i < spans.length - 1; i++) {
        for (let col = spans[i].end + 1; col < spans[i + 1].start; col++) {
          for (const row of [15, 16]) {
            const p = tileCenter(col, row);
            this.lava.create(p.x, p.y, 'tile-lava');
          }
        }
      }
    }
    const pivots = new Set<string>();
    for (const fb of this.level.fireBars ?? []) {
      const key = `${fb.col},${fb.row}`;
      if (!pivots.has(key)) {
        pivots.add(key);
        this.addSolid(fb.col, fb.row, 'tile-firebar', 'brick');
      }
      const c = tileCenter(fb.col, fb.row);
      this.fireBars.push(new FireBar(this, c.x, c.y, fb.length, fb.speed, fb.start ?? 0));
    }
  }

  /** Places piranha plants: in the listed warp pipes, or rising out of the ground. */
  private buildPiranhas(): void {
    for (const p of this.level.piranhas ?? []) {
      if (p.fromPipe) {
        const pipe = this.level.pipes.find((pp) => pp.col === p.col);
        if (!pipe) continue;
        this.piranhas.push(new PiranhaPlant(this, (pipe.col + 1) * TILE, (15 - pipe.height) * TILE));
      } else {
        this.piranhas.push(new PiranhaPlant(this, p.col * TILE + TILE / 2, 15 * TILE));
      }
    }
  }

  /** Plants hurt the player on contact and die to fireballs. */
  private updatePiranhas(delta: number): void {
    for (const plant of this.piranhas) {
      if (!plant.alive) continue;
      plant.tick(delta);
      if (this.busy || !this.player.alive) continue;

      const hit = plant.hitRect();
      if (!hit) continue;
      const b = this.player.body as Phaser.Physics.Arcade.Body;
      if (Phaser.Geom.Intersects.RectangleToRectangle(new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height), hit)) {
        this.damagePlayer();
        continue;
      }
      // Fireballs and sliding shells (thrown or kicked) both destroy a plant.
      const fb = this.fireballs
        .getChildren()
        .find((o) => (o as Fireball).active && Phaser.Geom.Intersects.RectangleToRectangle((o as Fireball).getBounds(), hit)) as
        | Fireball
        | undefined;
      const shell = this.koopas
        .getChildren()
        .find(
          (o) =>
            (o as Koopa).active &&
            (o as Koopa).state === 'sliding' &&
            Phaser.Geom.Intersects.RectangleToRectangle((o as Koopa).getBounds(), hit)
        );
      if (fb || shell) {
        fb?.destroy();
        plant.kill();
        this.addScore(100);
      }
    }
    this.piranhas = this.piranhas.filter((p) => p.alive);
  }

  private addSolid(
    col: number,
    row: number,
    key: string,
    type: SolidData['type']
  ): Phaser.Physics.Arcade.Sprite {
    const pos = tileCenter(col, row);
    const sprite = this.solids.create(pos.x, pos.y, key) as Phaser.Physics.Arcade.Sprite;
    sprite.setData('solid', { type } as SolidData);
    if (this.level.night) sprite.setTint(0x8c9cc8);
    sprite.refreshBody();
    return sprite;
  }

  private spawnPlayer(persistedSize: PlayerSize): void {
    const p = tileCenter(this.level.playerStart.col, this.level.playerStart.row);
    this.player = new Player(this, p.x, p.y);
    if (persistedSize === 'big') this.player.powerUp('mushroom');
    if (persistedSize === 'fire') this.player.powerUp('fire');
    if (this.registry.get(SHIELD_KEY)) this.player.grantArmor();
    this.player.autoFire = !!this.registry.get(AUTOFIRE_KEY);
    this.player.onShootFireball = (x, y, dir) => this.shootFireball(x, y, dir);
  }

  private wireCollisions(): void {
    this.physics.add.collider(this.player, this.solids, (_p, tile) => {
      const data = (tile as Phaser.Physics.Arcade.Sprite).getData('solid') as SolidData | undefined;
      const body = this.player.body as Phaser.Physics.Arcade.Body;
      if (data?.type === 'q' && body.blocked.up) {
        this.bumpQuestionBlock(tile as Phaser.Physics.Arcade.Sprite, data);
      }
    });

    this.physics.add.collider(this.goombas, this.solids);
    this.physics.add.collider(this.koopas, this.solids);
    this.physics.add.collider(this.mushrooms, this.solids);
    this.physics.add.collider(this.fireballs, this.solids);
    this.physics.add.collider(this.bigFireballs, this.solids);
    this.physics.add.collider(this.warioProjectiles, this.solids);
    if (this.bowser) this.physics.add.collider(this.bowser, this.solids);
    if (this.wario) this.physics.add.collider(this.wario, this.solids);
    if (this.giantGoomba) this.physics.add.collider(this.giantGoomba, this.solids);

    this.physics.add.collider(this.goombas, this.koopas, (g, k) => {
      const koopa = k as Koopa;
      if (koopa.state === 'sliding' && (g as Goomba).takeHit()) {
        this.addScore(100);
      }
    });

    this.physics.add.overlap(this.player, this.goombas, (_p, gObj) =>
      this.handlePlayerEnemy(gObj as Goomba)
    );
    this.physics.add.overlap(this.player, this.koopas, (_p, kObj) => {
      const k = kObj as Koopa;
      if (!this.player.alive || k.state === 'held') return;
      if (this.time.now < k.safeUntil) return;
      // Touching a stationary shell picks it up (F throws it); a second shell gets kicked.
      if (k.state === 'shell') {
        if (this.heldShell) {
          k.kick(this.player.x);
        } else {
          k.pickUp();
          this.heldShell = k;
        }
        return;
      }
      this.handlePlayerKoopa(k);
    });

    this.physics.add.overlap(this.player, this.coins, (_p, coin) => {
      (coin as Coin).destroy();
      this.coinsCollected += 1;
      this.addScore(50);
      this.onCoinCollected();
    });
    this.physics.add.overlap(this.player, this.mushrooms, (_p, m) => {
      (m as Mushroom).destroy();
      this.player.powerUp('mushroom');
      this.addScore(1000);
    });
    this.physics.add.overlap(this.player, this.fireFlowers, (_p, f) => {
      (f as FireFlower).destroy();
      const wasFire = this.player.isFire();
      this.player.powerUp('fire');
      this.addScore(1500);
      if (wasFire) {
        // A second fire flower while already in fire form also grants rapid fire.
        this.player.autoFire = true;
        this.showToast('RAPID FIRE!  Hold  F  for rapid fireballs');
      } else {
        this.showToast(
          this.player.autoFire
            ? 'FIRE POWER!  Hold  F  for rapid fireballs'
            : 'FIRE POWER!  Press  F  to shoot fireballs'
        );
      }
    });

    // Fireball ↔ enemies.
    this.physics.add.overlap(this.fireballs, this.goombas, (fb, gObj) => {
      const g = gObj as Goomba;
      if (!g.alive) return;
      (fb as Fireball).destroy();
      this.addScore(g.takeHit() ? 150 : 30);
    });
    this.physics.add.overlap(this.fireballs, this.koopas, (fb, kObj) => {
      const k = kObj as Koopa;
      (fb as Fireball).destroy();
      // Treat as a stomp on walking koopas.
      if (k.state === 'walk') k.stomp();
      this.addScore(150);
    });

    // Fireball vs Bowser.
    // IMPORTANT: Bowser (sprite) must be arg1, fireballs (group) must be arg2.
    // When a group is arg1, Phaser internally swaps to collideSpriteVsGroup(sprite, group)
    // and the callback receives (sprite, groupMember) — i.e. (bowser, fireball).
    // Putting Bowser first keeps that ordering explicit and correct.
    if (this.bowser) {
      this.physics.add.overlap(
        this.bowser,
        this.fireballs,
        (_bowserObj, fbObj) => {
          const fb = fbObj as Fireball;
          fb.destroy();
          if (this.bowser!.hit()) {
            this.onBowserDefeated();
          } else {
            this.addScore(100);
            this.pushHud();
          }
        },
        (_bowserObj, fbObj) => (fbObj as Fireball).active && !!this.bowser && this.bowser.alive
      );
      // Stomping Bowser counts as one hit.
      this.physics.add.overlap(this.player, this.bowser, (_p, bObj) => {
        const b = bObj as Bowser;
        if (!b.alive || !this.player.alive) return;
        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        if (pBody.velocity.y > 0 && this.player.y < b.y - 16) {
          this.player.bounce();
          if (b.hit()) {
            this.onBowserDefeated();
          } else {
            this.pushHud();
          }
        } else {
          this.damagePlayer();
        }
      });
    }

    // Fireball vs Wario + stomp + projectile contact.
    if (this.wario) {
      this.physics.add.overlap(
        this.wario,
        this.fireballs,
        (_warioObj, fbObj) => {
          const fb = fbObj as Fireball;
          fb.destroy();
          if (this.wario!.hit()) {
            this.onWarioDefeated();
          } else {
            this.addScore(100);
            this.pushHud();
          }
        },
        (_warioObj, fbObj) => (fbObj as Fireball).active && !!this.wario && this.wario.alive
      );
      this.physics.add.overlap(this.player, this.wario, (_p, wObj) => {
        const w = wObj as Wario;
        if (!w.alive || !this.player.alive) return;
        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        if (pBody.velocity.y > 0 && this.player.y < w.y - 16) {
          this.player.bounce();
          if (w.hit()) {
            this.onWarioDefeated();
          } else {
            this.pushHud();
          }
        } else {
          this.damagePlayer();
        }
      });
    }

    // Giant Goomba: fireballs, stomps and returned shells each count as one hit.
    if (this.giantGoomba) {
      // Boss (sprite) first, group second, as with Bowser above.
      this.physics.add.overlap(
        this.giantGoomba,
        this.fireballs,
        (_bossObj, fbObj) => {
          (fbObj as Fireball).destroy();
          this.hitGiantGoomba();
        },
        (_bossObj, fbObj) => (fbObj as Fireball).active && !!this.giantGoomba && this.giantGoomba.alive
      );
      // Any sliding shell that touches the boss hurts it. Shells it spits start
      // clear of its body and move away, so only ones sent back can touch it.
      this.physics.add.overlap(
        this.giantGoomba,
        this.koopas,
        (_bossObj, kObj) => {
          (kObj as Koopa).destroy();
          this.hitGiantGoomba();
        },
        (_bossObj, kObj) => {
          const k = kObj as Koopa;
          return k.active && k.state === 'sliding' && !!this.giantGoomba && this.giantGoomba.alive;
        }
      );
      this.physics.add.overlap(this.player, this.giantGoomba, (_p, gObj) => {
        const g = gObj as GiantGoomba;
        if (!g.alive || !this.player.alive) return;
        const pBody = this.player.body as Phaser.Physics.Arcade.Body;
        if (pBody.velocity.y > 0 && this.player.y < g.y - 16) {
          this.player.bounce();
          g.contactSafeUntil = this.time.now + GIANT_GOOMBA.stompGraceMs;
          this.hitGiantGoomba();
        } else if (this.time.now >= g.contactSafeUntil) {
          this.damagePlayer();
        }
      });
    }

    // Wario's knives + bombs hurt the player.
    this.physics.add.overlap(this.player, this.warioProjectiles, (_p, projObj) => {
      if (!this.player.alive) return;
      if (projObj instanceof Bomb) {
        (projObj as Bomb).explode();
      } else {
        (projObj as ThrowingKnife).destroy();
        this.damagePlayer();
      }
    });

    // Lava is instant death for the player and destroys anything else that falls in.
    this.physics.add.overlap(this.player, this.lava, () => {
      if (!this.player.alive || this.levelCleared) return;
      this.player.die();
      this.handlePlayerDeath();
    });
    const burn = (obj: unknown) => (obj as Phaser.GameObjects.GameObject).destroy();
    this.physics.add.overlap(this.goombas, this.lava, burn);
    this.physics.add.overlap(this.koopas, this.lava, burn);
    this.physics.add.overlap(this.mushrooms, this.lava, burn);

    // BigFireballs hurt the player.
    this.physics.add.overlap(this.player, this.bigFireballs, (_p, bfb) => {
      (bfb as BigFireball).destroy();
      this.damagePlayer();
    });

    if (this.flag) this.physics.add.overlap(this.player, this.flag, () => this.startPoleSequence());
  }

  private startPoleSequence(): void {
    const flag = this.flag;
    if (!flag) return;
    if (this.levelCleared) return;
    if (this.bossAlive()) return;
    if (this.onPole) return;
    this.onPole = true;

    const body = this.player.body as Phaser.Physics.Arcade.Body;
    // Freeze horizontal movement and gravity, snap to pole x (slight offset)
    body.setVelocity(0, 0);
    body.setAccelerationX(0);
    body.setAllowGravity(false);
    // Position player at pole (slightly to the left so sprite overlaps nicely)
    this.player.x = flag.x - 8;

    // Slide down to just above the ground (row 14 is ground surface center)
    const groundPos = tileCenter(this.level.flagCol, 14);
    const targetY = groundPos.y;
    const startY = this.player.y;
    const dist = Math.max(8, targetY - startY);
    const duration = Math.max(400, dist * 6);

    this.tweens.add({
      targets: this.player,
      y: targetY,
      duration,
      ease: 'Linear',
      onComplete: () => {
        // restore physics and complete level
        body.setAllowGravity(true);
        // make sure player is positioned at base of pole
        this.player.x = flag.x - 8;
        this.onPole = false;
        this.completeLevel();
      }
    });
  }

  private bumpQuestionBlock(tile: Phaser.Physics.Arcade.Sprite, data: SolidData): void {
    if (data.type !== 'q') return;
    data.type = 'used';
    tile.setTexture('tile-used');
    this.tweens.add({ targets: tile, y: tile.y - 6, yoyo: true, duration: 80 });

    // Smart upgrade: if the question block holds a mushroom but the player
    // is already big (non-fire), spawn a fire flower instead.
    if (data.contents === 'mushroom') {
      if (this.player.isFire()) {
        this.spawnCoin(tile.x, tile.y - TILE);
      } else if (this.player.isBig()) {
        this.fireFlowers.add(new FireFlower(this, tile.x, tile.y - TILE));
      } else {
        const m = new Mushroom(this, tile.x, tile.y - TILE);
        this.mushrooms.add(m);
        m.kickstart(this.player.x);
      }
    } else {
      this.spawnCoin(tile.x, tile.y - TILE);
    }
  }

  /**
   * Shield every ARMOR.coinThreshold coins. Rapid auto-fire unlocks at every
   * FIRE.autoFireCoins multiple (50, 100, ...). The auto-fire notice only shows
   * in fire form; otherwise it appears when a fire flower is collected.
   */
  private onCoinCollected(): void {
    const total = this.coinsCollected;
    if (total % ARMOR.coinThreshold === 0) {
      const alreadyShielded = this.player.armor;
      this.player.grantArmor();
      if (!alreadyShielded) {
        this.showToast(`${total} COINS!  SHIELD ACQUIRED`, 2400);
      }
    }
    if (total % FIRE.autoFireCoins === 0 && !this.player.autoFire) {
      this.player.autoFire = true;
      if (this.player.isFire()) {
        this.showToast('AUTO-FIRE!  Hold  F  for rapid fireballs', 3200);
      }
    }
  }

  private spawnCoin(x: number, y: number): void {
    const coin = new Coin(this, x, y);
    this.coins.add(coin);
  }

  private shootFireball(x: number, y: number, dir: 1 | -1): void {
    // F throws a carried shell first; otherwise it shoots a fireball in fire form.
    if (this.heldShell) {
      this.releaseShell();
      return;
    }
    if (!this.player.isFire()) return;
    const fb = new Fireball(this, x, y, dir);
    this.fireballs.add(fb);
    // Adding to a group can reset the body — re-apply launch velocity.
    fb.launch();
  }

  private triggerShockwave(x: number, y: number): void {
    if (!this.player.alive) return;

    // Draw expanding fire-ring AOE — three concentric circles that grow outward.
    const RANGE = BOSS.shockwaveRange;
    for (let i = 0; i < 3; i++) {
      const delay = i * 120;
      this.time.delayedCall(delay, () => {
        const ring = this.add
          .circle(x, y, 12, 0xff4400, 0.85)
          .setStrokeStyle(4, 0xffaa00)
          .setScrollFactor(1);
        this.tweens.add({
          targets: ring,
          scaleX: (RANGE * 2) / 12,
          scaleY: (RANGE * 2) / 12,
          alpha: 0,
          duration: 700 - delay,
          ease: 'Quad.Out',
          onComplete: () => ring.destroy()
        });
      });
    }

    // Check if player is inside the blast radius.
    const dx = this.player.x - x;
    const dy = this.player.y - y;
    if (Math.hypot(dx, dy) < BOSS.shockwaveDamageRange) {
      this.damagePlayer();
    }
  }

  private handlePlayerEnemy(g: Goomba): void {
    if (!g.alive || !this.player.alive) return;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    if (pBody.velocity.y > 0 && this.player.y < g.y - 4) {
      const destroyed = g.takeHit();
      this.player.bounce();
      this.addScore(destroyed ? 100 : 20);
    } else {
      this.damagePlayer();
    }
  }

  private handlePlayerKoopa(k: Koopa): void {
    if (!this.player.alive) return;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const stomping = pBody.velocity.y > 0 && this.player.y < k.y - 4;
    if (stomping) {
      if (k.state === 'walk' || k.state === 'sliding') {
        k.stomp();
        this.player.bounce();
        this.addScore(100);
      } else if (k.state === 'shell') {
        k.kick(this.player.x);
        this.player.bounce();
      }
      return;
    }
    if (k.state === 'shell') {
      k.kick(this.player.x);
    } else {
      this.damagePlayer();
    }
  }

  private damagePlayer(): void {
    if (this.levelCleared) return;
    const result = this.player.takeDamage(this.time.now, !!this.heldShell);
    if (result !== 'ignored') playHurtSound(this.sound);
    if (result === 'shell') this.breakHeldShell();
    this.pushHud();
    if (result === 'died') this.handlePlayerDeath();
  }

  /** A carried shell soaks up one hit and is then destroyed. */
  private breakHeldShell(): void {
    const k = this.heldShell;
    this.heldShell = undefined;
    k?.destroy();
    this.showToast('SHELL BLOCKED THE HIT!', 1800);
  }

  /** Bowser is down. Normal levels announce it and keep the flag requirement; the finale frees the princess. */
  private onBowserDefeated(): void {
    this.addScore(5000);
    if (this.level.princess) {
      this.releasePrincess();
      return;
    }
    this.showToast('BOWSER DEFEATED!  Run to the flag', 3200);
  }

  /** Finale: the cage lifts, Peach hops free, and the run is won. */
  private releasePrincess(): void {
    if (this.levelCleared) return;
    this.levelCleared = true;
    if (this.cage) {
      this.tweens.add({ targets: this.cage, y: this.cage.y - 90, alpha: 0, duration: 900, ease: 'Quad.easeIn' });
    }
    if (this.princess) {
      this.tweens.add({
        targets: this.princess,
        y: this.princess.y - 16,
        yoyo: true,
        repeat: 3,
        duration: 160,
        ease: 'Sine.easeInOut',
        delay: 500
      });
    }
    this.showToast('PRINCESS PEACH IS FREE!', 3200);
    this.time.delayedCall(3400, () => this.winGame());
  }

  /** Ends the run with the victory screen. */
  private winGame(): void {
    this.resetRegistry();
    this.scene.stop('UIScene');
    this.scene.start('GameOverScene', { score: this.score, won: true });
  }

  /** Wario is beaten: score him, play the celebration clip once, then resume the level's music. */
  private onWarioDefeated(): void {
    this.addScore(8000);
    this.music?.stop();
    this.sound.play('celebrate', { volume: 0.6 });
    this.time.delayedCall(CELEBRATE_MS, () => {
      if (!this.levelCleared) this.startTrack(this.baseTrack());
    });
  }

  /** One hit on the Giant Goomba, from a fireball, a stomp or a returned shell. */
  private hitGiantGoomba(): void {
    if (!this.giantGoomba) return;
    if (this.giantGoomba.hit()) {
      this.addScore(GIANT_GOOMBA.points);
      this.showToast('GIANT GOOMBA DEFEATED!  Run to the flag', 3200);
    } else {
      this.addScore(100);
    }
  }

  private bossAlive(): boolean {
    return (
      (!!this.bowser && this.bowser.alive) ||
      (!!this.wario && this.wario.alive) ||
      (!!this.giantGoomba && this.giantGoomba.alive)
    );
  }

  private pushHud(): void {
    this.registry.set(HUD_KEY, {
      score: this.score,
      coins: this.coinsCollected,
      lives: this.lives,
      level: this.level.name,
      armor: this.player ? this.player.armor : false,
      power: this.player ? this.playerPower() : 'small',
      bossHp: this.bowser?.alive
        ? this.bowser.hp
        : this.wario?.alive
        ? this.wario.hp
        : this.giantGoomba?.alive
        ? this.giantGoomba.hp
        : undefined
    });
  }

  private playerPower(): PlayerSize {
    if (this.player.isFire()) return 'fire';
    if (this.player.isBig()) return 'big';
    return 'small';
  }

  private addScore(n: number): void {
    this.score += n;
    this.pushHud();
  }

  private handlePlayerDeath(): void {
    this.lives -= 1;
    // Dying in the bonus area restarts the main stage.
    this.registry.set(BONUS_KEY, false);
    this.pushHud();
    this.cameras.main.shake(250, 0.01);
    this.time.delayedCall(1200, () => {
      if (this.lives <= 0) {
        this.resetRegistry();
        this.scene.stop('UIScene');
        this.scene.start('GameOverScene', { score: this.score, won: false });
      } else {
        this.registry.set('score', this.score);
        this.registry.set('lives', this.lives);
        this.registry.set('coins', this.coinsCollected);
        // Death costs the shield, auto-fire, and one power level.
        this.registry.set(SHIELD_KEY, false);
        this.registry.set(AUTOFIRE_KEY, false);
        // Lose one power level on death (small → restart, big/fire → big).
        // Persisting fire across death would be too forgiving; persist big.
        const downSize: PlayerSize = this.playerPower() === 'fire' ? 'big' : 'small';
        this.registry.set(SIZE_KEY, downSize);
        this.scene.restart();
      }
    });
  }

  private completeLevel(): void {
    if (this.levelCleared) return;
    // If a boss is in this level, you can ONLY clear it by killing the boss.
    if (this.bossAlive()) return;
    this.levelCleared = true;
    this.addScore(2000);

    this.time.delayedCall(1200, () => {
      const next = this.levelIndex + 1;
      if (next >= LEVELS.length) {
        this.resetRegistry();
        this.scene.stop('UIScene');
        this.scene.start('GameOverScene', { score: this.score, won: true });
      } else {
        this.registry.set(LEVEL_KEY, next);
        this.registry.set('score', this.score);
        this.registry.set('lives', this.lives);
        this.registry.set('coins', this.coinsCollected);
        this.registry.set(SHIELD_KEY, this.player.armor);
        this.registry.set(AUTOFIRE_KEY, this.player.autoFire);
        this.registry.set(SIZE_KEY, this.playerPower());
        this.scene.restart();
      }
    });
  }

  private resetRegistry(): void {
    resetRunRegistry(this.registry);
  }

  private persistProgress(): void {
    this.registry.set('score', this.score);
    this.registry.set('lives', this.lives);
    this.registry.set('coins', this.coinsCollected);
    this.registry.set(SHIELD_KEY, this.player.armor);
    this.registry.set(AUTOFIRE_KEY, this.player.autoFire);
    this.registry.set(SIZE_KEY, this.playerPower());
  }

  /**
   * Press DOWN on an entrance pipe: the bonus pipe leads to the underground area,
   * the underwater pipe leads to the sunken reef.
   */
  private tryEnterPipe(): void {
    if (this.inBonus) return;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    if (!body.blocked.down) return;

    // Every open entrance is a candidate; the player must be standing on the one they are over.
    const targets: { col: number; underwater: boolean }[] = [];
    if (this.level.bonusPipe && !this.bonusLocked()) {
      targets.push({ col: this.level.bonusPipe.col, underwater: false });
    }
    if (this.level.underwaterPipe && !this.underwaterLocked()) {
      targets.push({ col: this.level.underwaterPipe.col, underwater: true });
    }

    for (const target of targets) {
      const pipe = this.level.pipes.find((p) => p.col === target.col);
      if (!pipe) continue;
      const topY = (15 - pipe.height) * TILE;
      const centerX = (pipe.col + 1) * TILE;
      if (Math.abs(this.player.x - centerX) > 24) continue;
      if (Math.abs(body.bottom - topY) > 4) continue;
      this.startPipeDescent(pipe.col, target.underwater, centerX);
      return;
    }
  }

  /** Slides the player down into an entrance pipe, then loads the matching destination. */
  private startPipeDescent(pipeCol: number, underwater: boolean, centerX: number): void {
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    this.busy = true;
    body.setVelocity(0, 0);
    body.setAcceleration(0, 0);
    body.enable = false;
    this.player.setDepth(-1); // slide behind the pipe tiles
    this.player.setX(centerX);
    this.tweens.add({
      targets: this.player,
      y: this.player.y + this.player.displayHeight + 4,
      duration: 500,
      onComplete: () => {
        this.persistProgress();
        if (underwater) {
          this.scene.start('UnderwaterScene', { returnCol: pipeCol });
          return;
        }
        this.registry.set(BONUS_KEY, true);
        this.scene.restart();
      }
    });
  }

  /** Walking right into the bonus area's exit tube takes the player back to the main stage. */
  private tryExitBonus(): void {
    const exit = this.level.exitPipe;
    if (!exit) return;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    const mouthX = exit.col * TILE;
    const tubeTop = 13 * TILE;
    // Pressed against the mouth at tube height (not just standing beside it).
    if (!body.blocked.right || Math.abs(body.right - mouthX) > 2 || body.bottom <= tubeTop) return;

    this.busy = true;
    body.setVelocity(0, 0);
    body.setAcceleration(0, 0);
    body.enable = false;
    this.player.setDepth(-1); // slide behind the tube
    this.tweens.add({
      targets: this.player,
      x: this.player.x + TILE * 2,
      duration: 500,
      onComplete: () => {
        this.persistProgress();
        const done = (this.registry.get(BONUS_DONE_KEY) as number[] | undefined) ?? [];
        this.registry.set(BONUS_DONE_KEY, [...done, this.levelIndex]);
        this.registry.set(BONUS_KEY, false);
        this.registry.set(EMERGE_KEY, LEVELS[this.levelIndex].bonusPipe!.returnCol);
        this.scene.restart();
      }
    });
  }

  /** True once this level's underwater reef has been cleared, so its underwater pipe stays closed. */
  private underwaterLocked(): boolean {
    const done = (this.registry.get(UNDERWATER_DONE_KEY) as number[] | undefined) ?? [];
    return done.includes(this.levelIndex);
  }

  /** True once this level's underground area has been finished, so its entry pipe stays closed. */
  private bonusLocked(): boolean {
    const done = (this.registry.get(BONUS_DONE_KEY) as number[] | undefined) ?? [];
    return done.includes(this.levelIndex);
  }

  /** Bobbing right-arrow above the exit tube so the way out is easy to read. */
  private addExitMarker(exit: { col: number; length: number }): void {
    const arrow = this.add.image((exit.col + 1) * TILE, 13 * TILE - 22, 'arrow-right').setDepth(6);
    this.tweens.add({
      targets: arrow,
      x: arrow.x + 6,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  /** Bobbing down-arrow above an entrance pipe so the DOWN press is easy to spot. */
  private addEntryMarker(pipe: { col: number; height: number }): void {
    const topY = (15 - pipe.height) * TILE;
    const centerX = (pipe.col + 1) * TILE;
    const arrow = this.add.image(centerX, topY - 22, 'arrow-down').setDepth(6);
    this.tweens.add({
      targets: arrow,
      y: arrow.y + 6,
      duration: 450,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut'
    });
  }

  /** Rise out of the given pipe at the start of the level. */
  private emergeFromPipe(col: number): void {
    const pipe = this.level.pipes.find((p) => p.col === col);
    if (!pipe) return;
    const finalY = (15 - pipe.height) * TILE - this.player.displayHeight / 2 - 1;
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    this.busy = true;
    body.enable = false;
    this.player.setDepth(-1);
    this.player.setPosition((pipe.col + 1) * TILE, finalY + this.player.displayHeight);
    this.tweens.add({
      targets: this.player,
      y: finalY,
      duration: 600,
      onComplete: () => {
        this.player.setDepth(0);
        body.enable = true;
        body.reset(this.player.x, this.player.y);
        this.busy = false;
      }
    });
  }

  /** Throw the carried shell (if any) in the direction the player is facing. */
  private releaseShell(): void {
    const k = this.heldShell;
    this.heldShell = undefined;
    if (!k || !k.active) return;
    const dir = this.player.getFacing();
    k.throwShell(dir, this.player.x + dir * 20, this.player.y + 4);
  }

  /** Brief on-screen message anchored to the camera, used for tutorials. */
  private showToast(text: string, durationMs = 3200): void {
    const cam = this.cameras.main;
    const x = cam.width / 2;
    const y = cam.height - 44;
    const bg = this.add
      .rectangle(x, y, Math.min(text.length * 11 + 40, cam.width - 40), 36, 0x000000, 0.7)
      .setScrollFactor(0)
      .setStrokeStyle(2, 0xffd54a);
    const label = this.add
      .text(x, y, text, {
        fontFamily: 'monospace',
        fontSize: '16px',
        color: '#ffd54a',
        stroke: '#000000',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setScrollFactor(0);
    this.tweens.add({
      targets: [bg, label],
      alpha: { from: 1, to: 0 },
      delay: durationMs - 600,
      duration: 600,
      onComplete: () => {
        bg.destroy();
        label.destroy();
      }
    });
  }

  /** Pauses this scene and opens the pause menu on top. */
  private openPause(): void {
    this.scene.pause();
    this.scene.launch('PauseScene', { from: 'PlayScene' });
  }

  update(time: number, delta: number): void {
    if (
      !this.busy &&
      this.player.alive &&
      !this.levelCleared &&
      controls.wasPressed('pause')
    ) {
      this.openPause();
      return;
    }

    this.debugText?.setText(
      `COL ${Math.floor(this.player.x / TILE)}  ROW ${Math.floor(this.player.y / TILE)}`
    );
    if (!this.busy) this.player.tick(time, delta);

    if (!this.busy && this.player.alive && controls.wasPressed('down')) {
      this.tryEnterPipe();
    }

    if (!this.busy && this.inBonus && this.player.alive) this.tryExitBonus();

    // Carried shell follows the player; F throws it (see shootFireball).
    if (this.heldShell) {
      const k = this.heldShell;
      if (!k.active || !this.player.alive) {
        this.heldShell = undefined;
      } else {
        k.setPosition(this.player.x + this.player.getFacing() * 18, this.player.y + 4);
      }
    }

    if (this.fireBars.length) {
      const b = this.player.body as Phaser.Physics.Arcade.Body;
      const rect = new Phaser.Geom.Rectangle(b.x, b.y, b.width, b.height);
      for (const bar of this.fireBars) {
        bar.tick(delta);
        if (this.player.alive && !this.busy && bar.hits(rect)) this.damagePlayer();
      }
    }

    if (this.piranhas.length) this.updatePiranhas(delta);

    if (this.player.alive && this.player.y > WORLD_HEIGHT + 32) {
      this.player.die();
      this.handlePlayerDeath();
    }

    this.goombas.children.iterate((c) => {
      if (c && (c as Goomba).active) (c as Goomba).tick();
      return true;
    });
    this.koopas.children.iterate((c) => {
      if (c && (c as Koopa).active) (c as Koopa).tick();
      return true;
    });
    this.mushrooms.children.iterate((c) => {
      if (c && (c as Mushroom).active) (c as Mushroom).tick();
      return true;
    });
    this.fireballs.children.iterate((c) => {
      if (c && (c as Fireball).active) (c as Fireball).tick(time);
      return true;
    });
    this.bigFireballs.children.iterate((c) => {
      if (c && (c as BigFireball).active) (c as BigFireball).tick();
      return true;
    });
    this.warioProjectiles.children.iterate((c) => {
      if (!c || !(c as Phaser.Physics.Arcade.Sprite).active) return true;
      if (c instanceof Bomb) (c as Bomb).tick();
      else (c as ThrowingKnife).tick(time);
      return true;
    });
    if (this.bowser && this.bowser.alive) {
      this.bowser.tick(time, this.player.x, this.player.y);
    }
    if (this.wario && this.wario.alive) {
      this.wario.tick(time, this.player.x, this.player.y);
    }
    if (this.giantGoomba && this.giantGoomba.alive) {
      this.giantGoomba.tick(time, this.player.x);
    }
    // The battle track starts the first time Wario is visible on screen.
    if (
      this.wario &&
      this.wario.alive &&
      !this.battleStarted &&
      Phaser.Geom.Rectangle.Overlaps(this.cameras.main.worldView, this.wario.getBounds())
    ) {
      this.battleStarted = true;
      this.startTrack('battle');
    }
  }
}
