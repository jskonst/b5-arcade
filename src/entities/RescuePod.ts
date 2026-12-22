import Phaser from 'phaser';

export const RESCUE_RADIUS = 52;
export const RESCUE_MAX_SPEED = 75;
export const RESCUE_DWELL_MS = 1200;
export const RESCUE_SCORE = 300;

export interface RescueState {
  x: number;
  y: number;
  progress: number;
  status: 'approach' | 'slow' | 'rescuing' | 'rescued';
}

/** Optional search-and-rescue objective. A fast flyby doesn't count. */
export class RescuePod {
  private readonly graphics: Phaser.GameObjects.Graphics;
  private readonly label: Phaser.GameObjects.Text;
  private elapsed = 0;
  private status: RescueState['status'] = 'approach';

  constructor(scene: Phaser.Scene, readonly x: number, readonly y: number) {
    this.graphics = scene.add.graphics({ x, y }).setDepth(3.5);
    this.label = scene.add.text(x, y + RESCUE_RADIUS + 8, 'DISTRESS BEACON', {
      fontFamily: '"Courier New", monospace', fontSize: '17px', fontStyle: 'bold',
      color: '#b5e9f6', backgroundColor: '#07151f', padding: {x: 4, y: 3}
    }).setOrigin(0.5, 0).setDepth(5.5);
    this.render(0);
  }

  getState(): RescueState {
    return { x: this.x, y: this.y, progress: this.elapsed / RESCUE_DWELL_MS, status: this.status };
  }

  resetDwell(): void {
    if (this.status === 'rescued') return;
    this.elapsed = 0;
    this.status = 'approach';
  }

  /** Returns true exactly once; a skipped frame never counts as a long dwell. */
  update(time: number, delta: number, shipX: number, shipY: number, speed: number, rolling: boolean): boolean {
    if (this.status === 'rescued') return false;
    const distance = Math.hypot(shipX - this.x, shipY - this.y);
    if (distance > RESCUE_RADIUS) {
      this.resetDwell();
    } else if (speed > RESCUE_MAX_SPEED || rolling) {
      this.elapsed = 0;
      this.status = 'slow';
    } else {
      this.status = 'rescuing';
      this.elapsed = Math.min(RESCUE_DWELL_MS, this.elapsed + Math.max(0, Math.min(delta, 100)));
      if (this.elapsed >= RESCUE_DWELL_MS) {
        this.status = 'rescued';
        this.graphics.setVisible(false);
        this.label.setVisible(false);
        return true;
      }
    }
    this.render(time);
    return false;
  }

  private render(time: number): void {
    const g = this.graphics;
    const accent = this.status === 'slow' ? 0xf2bc68 : 0x7ce7ef;
    g.clear();
    g.fillStyle(0x103044, 0.18);
    g.fillCircle(0, 0, RESCUE_RADIUS);
    g.lineStyle(2, accent, 0.78);
    g.strokeCircle(0, 0, RESCUE_RADIUS);
    const pulse = 0.5 + 0.5 * Math.sin(time / 330);
    g.lineStyle(1, accent, 0.18 + pulse * 0.3);
    g.strokeCircle(0, 0, RESCUE_RADIUS + 6 + pulse * 8);
    // Original, compact rescue capsule, no external artwork.
    g.fillStyle(0x465b68);
    g.fillRoundedRect(-15, -8, 30, 16, 5);
    g.fillStyle(0xf6af52);
    g.fillRoundedRect(-9, -9, 18, 18, 3);
    g.fillStyle(0x244d62);
    g.fillRoundedRect(-5, -5, 10, 10, 2);
    g.fillStyle(0xb7f4ff, 0.6 + pulse * 0.4);
    g.fillRect(-2, -3, 4, 6);
    if (this.elapsed > 0) {
      g.lineStyle(5, 0x8af5c2, 1);
      g.beginPath();
      g.arc(0, 0, RESCUE_RADIUS, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * this.elapsed / RESCUE_DWELL_MS);
      g.strokePath();
    }
    this.label.setText(this.status === 'slow' ? 'BRAKE TO DOCK' :
      this.status === 'rescuing' ? 'RESCUING ' + Math.floor(this.elapsed / RESCUE_DWELL_MS * 100) + '%' : 'DISTRESS BEACON');
    this.label.setColor(this.status === 'slow' ? '#f2bc68' : '#b5e9f6');
  }

  hide(): void {
    this.graphics.setVisible(false);
    this.label.setVisible(false);
  }

  destroy(): void {
    this.graphics.destroy();
    this.label.destroy();
  }
}
