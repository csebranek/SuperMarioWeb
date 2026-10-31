import Phaser from 'phaser';
import { startDanceLoop } from '../audio/danceMusic';
import { FRENZY } from '../constants';
import * as controls from '../input/controls';
import { EMERGE_KEY, FRENZY_DONE_KEY, LEVEL_KEY, resetRunRegistry } from './PlayScene';

/**
 * Fusion Frenzy-style drill race reached through the col-52 pipe on level 1-1.
 *
 * Four racers run side by side on spinning drill belts. Obstacles scroll in from the right:
 *   jump    SPACE, or gamepad A (be airborne when the orange hurdles reach you)
 *   duck    C, or gamepad X (hold to duck under the cyan beams; standing into one stumbles you)
 * A mistake stumbles the racer for a moment and forfeits that obstacle. Three CPU rivals run
 * the same course. First place clears the pipe; any other place costs a life.
 */

type Phase = 'intro' | 'countdown' | 'race' | 'results';

interface Obstacle {
  /** World x, in px along the course. */
  x: number;
  w: number;
  kind: 'hurdle' | 'beam';
  /** Bottom and top edges, in px above the ground. */
  bottom: number;
  top: number;
}

interface Racer {
  name: string;
  color: number;
  isPlayer: boolean;
  groundY: number;
  /** CPU chance of handling each obstacle correctly. */
  skill: number;
  speedMul: number;
  /** Distance travelled along the course, in px. */
  pos: number;
  /** Height above the ground, in px. */
  h: number;
  vy: number;
  ducking: boolean;
  stunT: number;
  jumpBuffer: number;
  /** Index of the next obstacle not yet cleared or hit. */
  next: number;
  clean: number;
  hits: number;
  /** Race time when the racer finished, or -1 while still running. */
  finishT: number;
  /** CPU: whether it will handle obstacle `plannedFor` correctly. */
  planned: boolean;
  plannedFor: number;
  points: number;
  body: Phaser.GameObjects.Rectangle;
  views: Phaser.GameObjects.Rectangle[];
  stripes: Phaser.GameObjects.Rectangle[];
  stat: Phaser.GameObjects.Text;
}

const SCREEN_W = 960;
/** Ground line of lane 0; each further lane sits LANE_PITCH lower. */
const LANE_TOP = 150;
const LANE_PITCH = 100;
const LANE_NAMES = ['YOU', 'CPU 1', 'CPU 2', 'CPU 3'];
const LANE_COLORS = [0x39b54a, 0xb06cff, 0xe03c3c, 0xffe14d];
const STRIPE_PITCH = 60;
const HURDLE_COLOR = 0xff8a3a;
const BEAM_COLOR = 0x39f0ff;
const HALF_W = FRENZY.runnerHalfWidth;
/** Launch speed that peaks at FRENZY.jumpPeak under FRENZY.gravity. */
const JUMP_SPEED = Math.sqrt(2 * FRENZY.gravity * FRENZY.jumpPeak);

const labelStyle = (size: number, color: string): Phaser.Types.GameObjects.Text.TextStyle => ({
  fontFamily: 'monospace',
  fontSize: `${size}px`,
  color,
  stroke: '#000000',
  strokeThickness: 3
});

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;

export class FrenzyScene extends Phaser.Scene {
  private racers: Racer[] = [];
  private obstacles: Obstacle[] = [];
  private courseEnd = 0;
  private phase: Phase = 'intro';
  private phaseT = 0;
  private elapsed = 0;
  private returnCol = 0;
  private won = false;
  private stopMusic?: () => void;
  private introGroup!: Phaser.GameObjects.Container;
  private countText!: Phaser.GameObjects.Text;
  private timerText!: Phaser.GameObjects.Text;
  private resultGroup!: Phaser.GameObjects.Container;
  private resultTitle!: Phaser.GameObjects.Text;
  private resultRows: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('FrenzyScene');
  }

  init(data: { returnCol?: number }): void {
    this.returnCol = data.returnCol ?? 0;
  }

  create(): void {
    // Phaser reuses scene instances, so every per-run field is reset here.
    this.racers = [];
    this.obstacles = [];
    this.phase = 'intro';
    this.phaseT = 0;
    this.elapsed = 0;
    this.won = false;
    this.resultRows = [];
    this.cameras.main.setBackgroundColor('#0b0d1f');
    this.stopMusic = undefined;
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stopDanceMusic());

    this.buildCourse();
    this.buildLanes();
    this.buildHud();
    this.buildIntro();
    this.buildResults();
  }

  update(_time: number, delta: number): void {
    const dt = Math.min(delta, 50) / 1000;
    if ((this.phase === 'countdown' || this.phase === 'race') && controls.wasPressed('pause')) {
      this.scene.pause();
      this.scene.launch('PauseScene', { from: 'FrenzyScene' });
      return;
    }
    switch (this.phase) {
      case 'intro':
        if (controls.wasPressed('menuOk')) this.startCountdown();
        break;
      case 'countdown':
        this.updateCountdown(dt);
        break;
      case 'race':
        this.updateRace(dt);
        break;
      case 'results':
        this.phaseT += dt;
        if (this.phaseT > 1 && controls.wasPressed('menuOk')) {
          this.leave();
          return;
        }
        break;
    }
    this.drawRacers();
  }

  // ---------------------------------------------------------------------------
  // Setup

  /** Lays out the obstacle sequence shared by every racer. */
  private buildCourse(): void {
    let x = 700;
    for (let i = 0; i < FRENZY.obstacleCount; i++) {
      const hurdle = Math.random() < 0.5;
      this.obstacles.push({
        x,
        w: hurdle ? FRENZY.hurdleWidth : FRENZY.beamWidth,
        kind: hurdle ? 'hurdle' : 'beam',
        bottom: hurdle ? 0 : FRENZY.beamBottom,
        top: hurdle ? FRENZY.hurdleHeight : FRENZY.beamTop
      });
      x += (hurdle ? FRENZY.hurdleWidth : FRENZY.beamWidth) + Phaser.Math.Between(FRENZY.gapMin, FRENZY.gapMax);
    }
    const last = this.obstacles[this.obstacles.length - 1];
    this.courseEnd = last.x + last.w;
  }

  /** Builds the four lanes: drill belt, racer, and per-racer obstacle views. */
  private buildLanes(): void {
    for (let i = 0; i < FRENZY.laneCount; i++) {
      const groundY = LANE_TOP + i * LANE_PITCH;
      const color = LANE_COLORS[i];

      // Spinning drill belt: a dark band with stripes that scroll as the racer runs.
      this.add.rectangle(0, groundY - 96, SCREEN_W, 104, 0x161a36, 0.9).setOrigin(0, 0).setDepth(0);
      const stripes: Phaser.GameObjects.Rectangle[] = [];
      for (let s = 0; s < SCREEN_W / STRIPE_PITCH + 2; s++) {
        stripes.push(this.add.rectangle(0, groundY - 96, 18, 104, 0x2a3166).setOrigin(0, 0).setDepth(1));
      }
      this.add.rectangle(0, groundY, SCREEN_W, 3, 0x5ee6ff).setOrigin(0, 0).setDepth(2);

      const body = this.add
        .rectangle(FRENZY.runnerScreenX, groundY, 24, FRENZY.standHeight, color)
        .setOrigin(0.5, 1)
        .setDepth(5);
      this.add.text(14, groundY - 88, LANE_NAMES[i], labelStyle(18, hex(color))).setDepth(6);
      const stat = this.add.text(14, groundY - 66, '', labelStyle(14, '#cfd8ff')).setDepth(6);

      const views = this.obstacles.map((o) =>
        this.add
          .rectangle(0, 0, o.w, o.top - o.bottom, o.kind === 'hurdle' ? HURDLE_COLOR : BEAM_COLOR)
          .setOrigin(0, 1)
          .setDepth(3)
      );

      const isPlayer = i === 0;
      this.racers.push({
        name: LANE_NAMES[i],
        color,
        isPlayer,
        groundY,
        skill: isPlayer ? 1 : FRENZY.cpuSkill[i - 1],
        speedMul: isPlayer ? 1 : Phaser.Math.FloatBetween(0.98, 1.02),
        pos: 0,
        h: 0,
        vy: 0,
        ducking: false,
        stunT: 0,
        jumpBuffer: 0,
        next: 0,
        clean: 0,
        hits: 0,
        finishT: -1,
        planned: false,
        plannedFor: -1,
        points: 0,
        body,
        views,
        stripes,
        stat
      });
    }
  }

  private buildHud(): void {
    // Sits below the shared UIScene bar (y 12-30) so the two never overlap.
    this.timerText = this.add.text(16, 36, '', labelStyle(16, '#ffffff')).setDepth(20);
    const drill = this.add.triangle(SCREEN_W - 34, 26, 0, -16, 14, 12, -14, 12, 0x39f0ff).setDepth(20);
    this.tweens.add({ targets: drill, angle: 360, duration: 1200, repeat: -1 });
    this.add
      .text(
        SCREEN_W / 2,
        482,
        `${controls.keyLabel('jump')} / ${controls.padLabel('jump')} jump over orange hurdles     ${controls.keyLabel('duck')} / ${controls.padLabel('duck')} (hold) duck under cyan beams     mistakes stumble you`,
        labelStyle(15, '#aab4e6')
      )
      .setOrigin(0.5)
      .setDepth(20);
    this.countText = this.add
      .text(SCREEN_W / 2, 300, '', labelStyle(96, '#ffe14d'))
      .setOrigin(0.5)
      .setDepth(40)
      .setVisible(false);
  }

  private buildIntro(): void {
    const cx = SCREEN_W / 2;
    this.introGroup = this.add
      .container(0, 0, [
        this.add.rectangle(cx, 300, 640, 320, 0x05060f, 0.9),
        this.add.text(cx, 160, 'FUSION FRENZY', labelStyle(44, '#ffe14d')).setOrigin(0.5),
        this.add.text(cx, 218, 'Race the drill against three CPU rivals', labelStyle(18, '#ffffff')).setOrigin(0.5),
        this.add.text(cx, 266, `${controls.keyLabel('jump')} / ${controls.padLabel('jump')}   jump over the ORANGE hurdles`, labelStyle(18, hex(HURDLE_COLOR))).setOrigin(0.5),
        this.add.text(cx, 298, `${controls.keyLabel('duck')} / ${controls.padLabel('duck')}   hold to duck under the CYAN beams`, labelStyle(18, hex(BEAM_COLOR))).setOrigin(0.5),
        this.add.text(cx, 340, 'Every mistake stumbles you and costs the obstacle', labelStyle(16, '#cfd8ff')).setOrigin(0.5),
        this.add.text(cx, 400, 'Press ENTER or A to start', labelStyle(22, '#7cffae')).setOrigin(0.5)
      ])
      .setDepth(40);
  }

  private buildResults(): void {
    const cx = SCREEN_W / 2;
    this.resultTitle = this.add.text(cx, 120, '', labelStyle(34, '#ffffff')).setOrigin(0.5);
    const items: Phaser.GameObjects.GameObject[] = [
      this.add.rectangle(cx, 270, 760, 380, 0x05060f, 0.92),
      this.resultTitle
    ];
    for (let i = 0; i < FRENZY.laneCount; i++) {
      const row = this.add.text(cx, 190 + i * 44, '', labelStyle(19, '#ffffff')).setOrigin(0.5);
      this.resultRows.push(row);
      items.push(row);
    }
    items.push(this.add.text(cx, 430, 'Press ENTER or A to return to the pipe', labelStyle(18, '#cfd8ff')).setOrigin(0.5));
    this.resultGroup = this.add.container(0, 0, items).setDepth(50).setVisible(false);
  }

  // ---------------------------------------------------------------------------
  // Phases

  /** Loops the synthesized dance track; the shared audio context needs the ENTER press that starts the race. */
  private startDanceMusic(): void {
    const sm = this.sound;
    if (!(sm instanceof Phaser.Sound.WebAudioSoundManager)) return;
    void sm.context.resume();
    this.stopDanceMusic();
    this.stopMusic = startDanceLoop(sm.context);
  }

  private stopDanceMusic(): void {
    this.stopMusic?.();
    this.stopMusic = undefined;
  }

  private startCountdown(): void {
    this.phase = 'countdown';
    this.phaseT = 0;
    this.introGroup.setVisible(false);
    this.startDanceMusic();
    this.countText.setVisible(true);
  }

  private updateCountdown(dt: number): void {
    this.phaseT += dt;
    const step = Math.min(3, Math.floor(this.phaseT / 0.7));
    this.countText.setText(['3', '2', '1', 'GO!'][step]);
    if (this.phaseT >= 2.8) {
      this.phase = 'race';
      this.countText.setVisible(false);
    }
  }

  private updateRace(dt: number): void {
    this.elapsed += dt;
    const speed = Math.min(FRENZY.maxSpeed, FRENZY.startSpeed + FRENZY.rampPerSec * this.elapsed);

    for (const r of this.racers) {
      const intent = r.isPlayer ? this.playerIntent(r, dt) : this.cpuIntent(r);
      const active = r.stunT <= 0 && r.finishT < 0;
      r.ducking = intent.duck && r.finishT < 0;
      if (active && intent.jump && !r.ducking && r.h === 0 && r.vy === 0) {
        r.vy = JUMP_SPEED;
        r.jumpBuffer = 0;
      }
      this.stepRacer(r, speed, dt);
    }

    const player = this.racers[0];
    const pct = Math.min(100, Math.floor((player.pos / this.courseEnd) * 100));
    this.timerText.setText(`TIME ${this.elapsed.toFixed(1)}s   PROGRESS ${pct}%`);

    const allDone = this.racers.every((r) => r.finishT >= 0);
    if (allDone || this.elapsed >= FRENZY.timeLimitMs / 1000) this.finishRace();
  }

  // ---------------------------------------------------------------------------
  // Racer control

  /** SPACE is buffered briefly so a press just before landing still jumps. */
  private playerIntent(r: Racer, dt: number): { jump: boolean; duck: boolean } {
    if (controls.wasPressed('jump')) r.jumpBuffer = FRENZY.jumpBufferMs / 1000;
    r.jumpBuffer = Math.max(0, r.jumpBuffer - dt);
    return { jump: r.jumpBuffer > 0, duck: controls.isDown('duck') };
  }

  /** CPU racers decide once per obstacle whether they will handle it correctly. */
  private cpuIntent(r: Racer): { jump: boolean; duck: boolean } {
    if (r.next >= this.obstacles.length) return { jump: false, duck: false };
    if (r.plannedFor !== r.next) {
      r.plannedFor = r.next;
      r.planned = Math.random() < r.skill;
    }
    if (!r.planned) return { jump: false, duck: false };

    const o = this.obstacles[r.next];
    const ahead = o.x - (r.pos + HALF_W); // gap between the racer's front and the obstacle
    const inReach = ahead <= FRENZY.cpuReactPx;
    if (o.kind === 'beam') {
      const notPassed = r.pos - HALF_W < o.x + o.w;
      return { jump: false, duck: inReach && notPassed };
    }
    return { jump: inReach && ahead >= 0, duck: false };
  }

  /** Vertical motion always plays out; forward motion pauses while stumbling. */
  private stepRacer(r: Racer, speed: number, dt: number): void {
    if (r.h > 0 || r.vy > 0) {
      r.vy -= FRENZY.gravity * dt;
      r.h += r.vy * dt;
      if (r.h <= 0) {
        r.h = 0;
        r.vy = 0;
      }
    }
    if (r.stunT > 0) {
      r.stunT -= dt;
      return;
    }
    if (r.finishT >= 0) return;
    r.pos += speed * r.speedMul * dt;
    this.resolveObstacles(r);
  }

  /** Checks the racer against obstacles in order: a hit stumbles, passing cleanly scores. */
  private resolveObstacles(r: Racer): void {
    while (r.next < this.obstacles.length) {
      const o = this.obstacles[r.next];
      const front = r.pos + HALF_W;
      const back = r.pos - HALF_W;
      const bodyTop = r.h + (r.ducking ? FRENZY.duckHeight : FRENZY.standHeight);
      const overlapX = back < o.x + o.w && front > o.x;
      const overlapY = r.h < o.top && bodyTop > o.bottom;

      if (overlapX && overlapY) {
        r.hits++;
        r.next++;
        r.stunT = FRENZY.stumbleMs / 1000;
        if (r.isPlayer) this.popText(FRENZY.runnerScreenX, r.groundY - 70, 'STUMBLE!', '#ff7070');
        break;
      }
      if (back < o.x + o.w) break; // not fully past yet
      r.clean++;
      r.next++;
      if (r.isPlayer) this.popText(FRENZY.runnerScreenX + 30, r.groundY - 70, 'CLEAN', '#7cffae');
    }
    if (r.next >= this.obstacles.length && r.finishT < 0) r.finishT = this.elapsed;
  }

  // ---------------------------------------------------------------------------
  // Results

  private finishRace(): void {
    this.phase = 'results';
    this.phaseT = 0;
    this.stopDanceMusic();

    // Finished racers rank by finish time; anyone still running at the limit ranks by distance.
    const ranking = [...this.racers].sort((a, b) => {
      const aDone = a.finishT >= 0;
      const bDone = b.finishT >= 0;
      if (aDone && bDone) return a.finishT - b.finishT;
      if (aDone !== bDone) return aDone ? -1 : 1;
      return b.pos - a.pos;
    });
    ranking.forEach((r, place) => {
      const bonus = FRENZY.placePoints[Math.min(place, FRENZY.placePoints.length - 1)];
      r.points = r.clean * FRENZY.cleanPoints + bonus;
    });

    const player = this.racers[0];
    const place = ranking.indexOf(player) + 1;
    this.won = place === 1;

    const reg = this.registry;
    reg.set('score', ((reg.get('score') as number | undefined) ?? 0) + player.points);

    this.resultTitle
      .setText(this.won ? 'YOU WIN!  PIPE CLEARED' : `PLACE ${place}  -  YOU LOSE A LIFE`)
      .setColor(this.won ? '#7cffae' : '#ff7c7c');

    ranking.forEach((r, i) => {
      const time = r.finishT >= 0 ? `${r.finishT.toFixed(1)}s` : 'DNF';
      this.resultRows[i]
        .setText(
          `${i + 1}. ${r.name.padEnd(6)} CLEAN ${String(r.clean).padStart(2)}  HITS ${String(r.hits).padStart(2)}  ${time.padEnd(6)} +${r.points}`
        )
        .setColor(hex(r.color));
    });

    // The results panel covers the lanes, so hide the per-lane stat text that would peek out past its edge.
    this.racers.forEach((r) => r.stat.setVisible(false));
    this.resultGroup.setVisible(true);
  }

  /** Winning clears the pipe; any other place costs a life. */
  private leave(): void {
    const reg = this.registry;
    if (this.won) {
      const level = (reg.get(LEVEL_KEY) as number | undefined) ?? 0;
      const done = (reg.get(FRENZY_DONE_KEY) as number[] | undefined) ?? [];
      reg.set(FRENZY_DONE_KEY, [...done, level]);
      reg.set(EMERGE_KEY, this.returnCol);
      this.scene.start('PlayScene');
      return;
    }

    const lives = ((reg.get('lives') as number | undefined) ?? 3) - 1;
    reg.set('lives', lives);
    if (lives <= 0) {
      const score = (reg.get('score') as number | undefined) ?? 0;
      resetRunRegistry(reg);
      this.scene.start('GameOverScene', { score, won: false });
      return;
    }
    reg.set(EMERGE_KEY, this.returnCol);
    this.scene.start('PlayScene');
  }

  // ---------------------------------------------------------------------------
  // Visuals

  /** Syncs sprites, obstacles, and belt stripes to the racers' state. */
  private drawRacers(): void {
    const now = this.time.now;
    for (const r of this.racers) {
      const height = r.ducking ? FRENZY.duckHeight : FRENZY.standHeight;
      const shake = r.stunT > 0 ? Math.sin(now / 30) * 4 : 0;
      r.body.setDisplaySize(24, height);
      r.body.setPosition(FRENZY.runnerScreenX + shake, r.groundY - r.h);
      r.body.setAlpha(r.stunT > 0 ? 0.5 : 1);
      r.stat.setText(`CLEAN ${r.clean}  HITS ${r.hits}`);

      r.stripes.forEach((stripe, s) => {
        stripe.setX(s * STRIPE_PITCH - (r.pos % STRIPE_PITCH));
      });

      this.obstacles.forEach((o, i) => {
        const x = FRENZY.runnerScreenX + (o.x - r.pos);
        const view = r.views[i];
        view.setPosition(x, r.groundY - o.bottom);
        view.setVisible(x + o.w > -20 && x < SCREEN_W + 20);
      });
    }
  }

  private popText(x: number, y: number, text: string, color: string): void {
    const t = this.add.text(x, y, text, labelStyle(16, color)).setOrigin(0.5).setDepth(30);
    this.tweens.add({
      targets: t,
      y: y - 30,
      alpha: 0,
      duration: 700,
      onComplete: () => t.destroy()
    });
  }
}
