import Phaser from 'phaser';
import * as controls from '../input/controls';

interface PauseData {
  /** Scene that was paused and should resume. */
  from?: string;
}

/**
 * Pause overlay. The game scene that opened it is paused (its update stops), and this scene
 * draws the menu on top. Music is paused while the menu is open.
 */
export class PauseScene extends Phaser.Scene {
  private from = 'PlayScene';
  private cursor = 0;
  private rows: Phaser.GameObjects.Text[] = [];
  private readonly labels = ['Resume', 'Controller settings'];

  constructor() {
    super('PauseScene');
  }

  init(data: PauseData): void {
    this.from = data?.from ?? 'PlayScene';
  }

  create(): void {
    const { width, height } = this.scale;
    this.cursor = 0;
    this.rows = [];
    // Draw above the HUD (UIScene) so the overlay dims it too.
    this.scene.bringToTop();

    this.add.rectangle(0, 0, width, height, 0x000000, 0.6).setOrigin(0);
    this.add
      .text(width / 2, height / 2 - 110, 'PAUSED', {
        fontFamily: 'monospace',
        fontSize: '48px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 6
      })
      .setOrigin(0.5);

    this.labels.forEach((label, i) => {
      this.rows.push(
        this.add.text(width / 2, height / 2 - 20 + i * 52, '', {
          fontFamily: 'monospace',
          fontSize: '24px',
          color: '#ffffff',
          stroke: '#000000',
          strokeThickness: 4
        }).setOrigin(0.5)
      );
    });

    this.add
      .text(width / 2, height - 44, 'Arrows / D-pad to select    ENTER / A to choose    P / START to resume', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#cfd8ff'
      })
      .setOrigin(0.5);

    this.pauseAudio();
    this.refresh();
  }

  update(): void {
    if (controls.wasPressed('menuDown')) this.move(1);
    if (controls.wasPressed('menuUp')) this.move(-1);
    if (controls.wasPressed('menuOk')) this.choose();
    if (controls.wasPressed('pause') || controls.wasPressed('menuBack')) this.resumeGame();
  }

  private move(step: number): void {
    const n = this.labels.length;
    this.cursor = (this.cursor + step + n) % n;
    this.refresh();
  }

  private choose(): void {
    if (this.cursor === 0) {
      this.resumeGame();
    } else {
      this.scene.start('ControlsScene', { from: this.from });
    }
  }

  private resumeGame(): void {
    this.resumeAudio();
    this.scene.stop();
    this.scene.resume(this.from);
  }

  private refresh(): void {
    this.rows.forEach((row, i) => {
      const selected = i === this.cursor;
      row.setText(`${selected ? '> ' : '  '}${this.labels[i]}`);
      row.setColor(selected ? '#ffe14d' : '#ffffff');
    });
  }

  private pauseAudio(): void {
    const sm = this.sound;
    sm.pauseAll();
    if (sm instanceof Phaser.Sound.WebAudioSoundManager) void sm.context.suspend();
  }

  private resumeAudio(): void {
    const sm = this.sound;
    if (sm instanceof Phaser.Sound.WebAudioSoundManager) void sm.context.resume();
    sm.resumeAll();
  }
}
