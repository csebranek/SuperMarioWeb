import Phaser from 'phaser';
import { Goomba } from './Goomba';

/**
 * A tougher Goomba used on the 2-x levels. It takes two hits (any mix of stomps,
 * fireballs, and kicked shells) before it is destroyed.
 */
export class PurpleGoomba extends Goomba {
  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, 'goomba-purple');
    this.hp = 2;
  }
}
