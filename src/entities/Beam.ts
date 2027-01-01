import Phaser from 'phaser';

/** A short-lived visual trace of an instantaneous arcade hit, not a projectile.
 * Collision is resolved once by the scene before drawing the trace. */
export class Beam extends Phaser.GameObjects.Graphics {
  static readonly duration = 110;
  constructor(scene: Phaser.Scene, readonly startX: number, readonly startY: number,
    readonly direction: number, readonly range: number, readonly color: number) {
    super(scene);
    this.setName('nial-beam').setDepth(6).setBlendMode(Phaser.BlendModes.ADD);
    scene.add.existing(this);
  }

  flash(distance: number): void {
    const x = this.startX + Math.cos(this.direction) * distance;
    const y = this.startY + Math.sin(this.direction) * distance;
    this.clear();
    for (const [width, color, alpha] of [[9, this.color, .16], [5, this.color, .55], [2, 0xeeffef, 1]]) {
      this.lineStyle(width, color, alpha);
      this.beginPath().moveTo(this.startX, this.startY).lineTo(x, y).strokePath();
    }
    this.scene.tweens.add({targets: this, alpha: 0, duration: Beam.duration,
      onComplete: () => { if (this.active) this.destroy(); }});
  }
}
