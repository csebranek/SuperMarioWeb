import Phaser from 'phaser';
import * as controls from '../input/controls';
import { Action, ACTIONS, ACTION_LABELS, CONTROLS_CHANGED } from '../input/controls';

interface ControlsData {
  /** Scene to return to via the pause menu. */
  from?: string;
}

type Row = Action | 'reset' | 'back';

/**
 * Gamepad settings. Select an action and press ENTER / A, then press the gamepad input to bind
 * it (a button, or push a stick). ESC cancels a pending capture. Saved bindings persist across
 * sessions.
 */
export class ControlsScene extends Phaser.Scene {
  private from = 'PlayScene';
  private cursor = 0;
  /** Action waiting for a gamepad input, or null. */
  private capturing: Action | null = null;
  /** Capture only starts once every gamepad input is released, so the press that opened it is ignored. */
  private armed = false;
  private escKey!: Phaser.Input.Keyboard.Key;
  private rows: Row[] = [...ACTIONS, 'reset', 'back'];
  private rowTexts: Phaser.GameObjects.Text[] = [];
  private statusText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private lastConnected: boolean | null = null;

  constructor() {
    super('ControlsScene');
  }

  init(data: ControlsData): void {
    this.from = data?.from ?? 'PlayScene';
  }

  create(): void {
    const { width, height } = this.scale;
    // Draw above the HUD (UIScene) and the pause menu.
    this.scene.bringToTop();
    this.cursor = 0;
    this.capturing = null;
    this.armed = false;
    this.lastConnected = null;
    this.rowTexts = [];
    this.escKey = this.input.keyboard!.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);

    this.add.rectangle(0, 0, width, height, 0x05060f, 0.92).setOrigin(0);
    this.add
      .text(width / 2, 60, 'CONTROLLER SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '36px',
        color: '#ffe14d',
        stroke: '#000000',
        strokeThickness: 5
      })
      .setOrigin(0.5);

    this.statusText = this.add
      .text(width / 2, 100, '', { fontFamily: 'monospace', fontSize: '16px', color: '#cfd8ff' })
      .setOrigin(0.5);

    this.rows.forEach((_row, i) => {
      this.rowTexts.push(
        this.add
          .text(width / 2, 150 + i * 36, '', { fontFamily: 'monospace', fontSize: '20px', color: '#ffffff' })
          .setOrigin(0.5)
      );
    });

    this.hintText = this.add
      .text(width / 2, height - 36, '', { fontFamily: 'monospace', fontSize: '14px', color: '#cfd8ff' })
      .setOrigin(0.5);

    this.refresh();
  }

  update(): void {
    const connected = controls.isPadConnected();
    if (connected !== this.lastConnected) {
      this.lastConnected = connected;
      this.refresh();
    }

    if (this.capturing) {
      this.updateCapture();
      return;
    }

    if (controls.wasPressed('menuDown')) this.move(1);
    if (controls.wasPressed('menuUp')) this.move(-1);
    if (controls.wasPressed('menuOk')) this.activate();
    if (controls.wasPressed('menuBack')) this.close();
  }

  private updateCapture(): void {
    if (Phaser.Input.Keyboard.JustDown(this.escKey)) {
      this.capturing = null;
      this.refresh();
      return;
    }
    if (!this.armed) {
      if (controls.readGamepadInput() === null) {
        this.armed = true;
        this.refresh();
      }
      return;
    }
    const binding = controls.readGamepadInput();
    if (!binding || !this.capturing) return;
    controls.setPadBinding(this.capturing, binding);
    this.capturing = null;
    this.armed = false;
    this.game.events.emit(CONTROLS_CHANGED);
    this.refresh();
  }

  private move(step: number): void {
    const n = this.rows.length;
    this.cursor = (this.cursor + step + n) % n;
    this.refresh();
  }

  private activate(): void {
    const row = this.rows[this.cursor];
    if (row === 'back') {
      this.close();
    } else if (row === 'reset') {
      controls.resetPadBindings();
      this.game.events.emit(CONTROLS_CHANGED);
      this.refresh();
    } else {
      this.capturing = row;
      this.armed = false;
      this.refresh();
    }
  }

  private close(): void {
    this.scene.start('PauseScene', { from: this.from });
  }

  private refresh(): void {
    const bindings = controls.getPadBindings();
    const connected = controls.isPadConnected();

    this.statusText.setText(
      connected
        ? 'Controller connected'
        : 'No controller detected. Press a button on it to connect.'
    );

    this.rows.forEach((row, i) => {
      let value = '';
      if (row === 'reset' || row === 'back') {
        value = '';
      } else if (this.capturing === row) {
        value = this.armed ? '[ press a button or push a stick ]' : '[ release all inputs ]';
      } else {
        value = controls.describeBinding(bindings[row]);
      }

      const label = row === 'reset' ? 'Reset to defaults' : row === 'back' ? 'Back' : ACTION_LABELS[row];
      const selected = i === this.cursor;
      const line = `${selected ? '> ' : '  '}${label.padEnd(20)}${value}`;
      this.rowTexts[i].setText(line);
      this.rowTexts[i].setColor(
        this.capturing === row ? '#7cffae' : selected ? '#ffe14d' : '#ffffff'
      );
    });

    this.hintText.setText(
      this.capturing
        ? 'ESC to cancel'
        : 'ENTER / A to change    ESC / B back    keyboard controls are fixed'
    );
  }
}
