import Phaser from 'phaser';
import { HUD_KEY } from './PlayScene';
import * as controls from '../input/controls';
import { Action, CONTROLS_CHANGED } from '../input/controls';

interface HudState {
  score: number;
  coins: number;
  lives: number;
  level: string;
  armor: boolean;
  power: 'small' | 'big' | 'fire';
  bossHp?: number;
}

export class UIScene extends Phaser.Scene {
  private label!: Phaser.GameObjects.Text;
  private hint!: Phaser.GameObjects.Text;
  // Boss HP UI removed — Bowser will appear only in later levels.

  constructor() {
    super('UIScene');
  }

  create(): void {
    this.label = this.add
      .text(16, 12, '', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 4
      })
      .setScrollFactor(0);

    this.hint = this.add
      .text(16, this.scale.height - 28, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#ffffff',
        stroke: '#000000',
        strokeThickness: 3
      })
      .setScrollFactor(0);
    this.refreshHint();
    this.game.events.on(CONTROLS_CHANGED, this.refreshHint, this);

    // Boss HP bar removed — omit boss UI elements.

    this.render(this.registry.get(HUD_KEY) as HudState | undefined);
    this.registry.events.on(`changedata-${HUD_KEY}`, (_p: unknown, value: HudState) => {
      this.render(value);
    });
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.registry.events.off(`changedata-${HUD_KEY}`);
      this.game.events.off(CONTROLS_CHANGED, this.refreshHint, this);
    });
  }

  /** Control hint along the bottom edge, built from the current keyboard and gamepad bindings. */
  private refreshHint(): void {
    const k = (a: Action): string => controls.keyLabel(a);
    const p = (a: Action): string => controls.padLabel(a);
    this.hint.setText(
      `${k('left')}${k('right')} move   ${k('jump')} jump   ${k('fire')} fire (Fire form)   ${k('pause')} pause     ` +
        `PAD ${p('left')}/${p('right')} move   ${p('jump')} jump   ${p('fire')} fire   ${p('pause')} pause`
    );
  }

  private render(s: HudState | undefined): void {
    if (!s || !this.label) return;
    const power = s.power === 'fire' ? '🔥FIRE' : s.power === 'big' ? 'BIG' : 'SMALL';
    const armor = s.armor ? '  [ARMOR]' : '';
    this.label.setText(
      `${s.level}    SCORE ${s.score.toString().padStart(6, '0')}    COINS ${s.coins}    LIVES ${s.lives}    ${power}${armor}`
    );

    // Boss HP display removed; nothing to render for boss HP here.
  }
}
