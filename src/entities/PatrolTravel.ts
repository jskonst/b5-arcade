import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../utils/textures';

export interface GateState { x: number; y: number; open: boolean; jumping: boolean }
export const GATE_RADIUS = 62;
export const JUMP_DURATION = 1600;

/** Presentation and geometry of the original jumpgate. Progression belongs to MainScene. */
export class PatrolTravel {
  private readonly gate: Phaser.GameObjects.Graphics;
  private readonly gateLabel: Phaser.GameObjects.Text;
  private readonly arrow: Phaser.GameObjects.Graphics;
  private readonly navigation: Phaser.GameObjects.Text;
  private readonly hyperspace: Phaser.GameObjects.Graphics;
  private readonly jumpLabel: Phaser.GameObjects.Text;
  private pos = { x: 0, y: 0 };
  private opened = false;
  private jumpStart: number | null = null;
  private nextSector = 2;

  constructor(scene: Phaser.Scene) {
    const font = {fontFamily: '"Courier New", monospace', fontStyle: 'bold'};
    this.gate = scene.add.graphics().setDepth(3.2);
    this.gateLabel = scene.add.text(0, 0, '', { ...font, fontSize: '19px', backgroundColor: '#0d0e24', padding: {x: 4, y: 3} }).setOrigin(0.5).setDepth(4);
    this.arrow = scene.add.graphics().setScrollFactor(0).setDepth(10);
    this.navigation = scene.add.text(GAME_WIDTH / 2, 42, '', {...font, fontSize: '18px', color: '#b5e9f6'}).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);
    this.hyperspace = scene.add.graphics().setScrollFactor(0).setDepth(15).setVisible(false);
    this.jumpLabel = scene.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 88, '', {...font, color: '#e9e0ff', fontSize: '32px'}).setOrigin(0.5).setScrollFactor(0).setDepth(16).setVisible(false);
  }

  getState(): GateState {
    return {...this.pos, open: this.opened, jumping: this.jumpStart !== null};
  }

  resetSector(originX: number, originY: number, sector: number): void {
    // Change direction each sector. The destination is always outside the starting viewport.
    const angle = (sector - 1) * 2.399963;
    this.pos = {x: originX + Math.cos(angle) * 1120, y: originY + Math.sin(angle) * 1120};
    this.opened = false;
    this.jumpStart = null;
    this.hyperspace.setVisible(false);
    this.jumpLabel.setVisible(false);
    this.gate.setPosition(this.pos.x, this.pos.y).setVisible(true);
    this.gateLabel.setPosition(this.pos.x, this.pos.y + 92).setVisible(true);
    this.arrow.setVisible(true);
    this.navigation.setVisible(true);
    this.drawGate(0);
  }

  open(): void { this.opened = true; }

  /** Enter the glowing ring only after the current objective, no extra button. */
  canEnter(x: number, y: number, rolling: boolean): boolean {
    return this.opened && this.jumpStart === null && !rolling &&
      Math.hypot(x - this.pos.x, y - this.pos.y) <= GATE_RADIUS;
  }

  update(time: number, x: number, y: number, camera: Phaser.Cameras.Scene2D.Camera,
    rescue: {x: number; y: number} | null): string {
    this.drawGate(time);
    const target = this.opened ? this.pos : rescue;
    this.arrow.clear();
    if (!target) { this.navigation.setText(''); return ''; }
    const dx = target.x - x;
    const dy = target.y - y;
    const bearing = Math.atan2(dy, dx);
    const directions = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'];
    const direction = directions[(Math.round(bearing / (Math.PI / 4)) + 8) % 8];
    const label = (this.opened ? 'JUMPGATE OPEN' : 'RESCUE BEACON') + ' · ' + direction + ' ' + Math.round(Math.hypot(dx, dy));
    this.navigation.setText(label);
    this.navigation.setColor(this.opened ? '#f0d7ff' : '#b5e9f6');
    const sx = target.x - camera.scrollX;
    const sy = target.y - camera.scrollY;
    if (sx < 68 || sx > GAME_WIDTH - 68 || sy < 100 || sy > GAME_HEIGHT - 68) {
      const px = Math.max(50, Math.min(GAME_WIDTH - 50, sx));
      const py = Math.max(108, Math.min(GAME_HEIGHT - 60, sy));
      const a = Math.atan2(sy - GAME_HEIGHT / 2, sx - GAME_WIDTH / 2);
      const c = Math.cos(a), s = Math.sin(a);
      this.arrow.fillStyle(this.opened ? 0xd8b4ff : 0x7ce7ef, 0.9);
      this.arrow.fillTriangle(px + 16 * c, py + 16 * s, px - 9 * c - 10 * s, py - 9 * s + 10 * c,
        px - 9 * c + 10 * s, py - 9 * s - 10 * c);
    }
    return label;
  }

  private drawGate(time: number): void {
    const g = this.gate;
    g.clear();
    const accent = this.opened ? 0xbb91ff : 0x52667c;
    g.fillStyle(this.opened ? 0x29184e : 0x131d29, 0.7);
    g.fillCircle(0, 0, GATE_RADIUS);
    g.lineStyle(3, accent, 0.9);
    g.strokeCircle(0, 0, GATE_RADIUS);
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI * 2 / 3 - Math.PI / 2;
      const c = Math.cos(a), s = Math.sin(a);
      g.fillStyle(0x677988, 1);
      g.fillTriangle(c * 99, s * 99, c * 47 - s * 12, s * 47 + c * 12, c * 47 + s * 12, s * 47 - c * 12);
      g.fillStyle(accent);
      g.fillCircle(c * 68, s * 68, 5);
    }
    if (this.opened) {
      const pulse = 0.5 + 0.5 * Math.sin(time / 500);
      g.lineStyle(4, 0xd2c0ff, 0.3 + pulse * 0.45);
      g.strokeCircle(0, 0, 39 + pulse * 8);
      g.lineStyle(2, 0x77dcff, 0.75);
      g.beginPath();
      g.arc(0, 0, 48, time / 650, time / 650 + Math.PI * 1.15);
      g.strokePath();
    }
    this.gateLabel.setText(this.opened ? 'JUMPGATE · ENTER' : 'JUMPGATE · LOCKED');
    this.gateLabel.setColor(this.opened ? '#e2caff' : '#98a9ba');
  }

  startJump(time: number, next: number): void {
    this.jumpStart = time;
    this.nextSector = next;
    this.arrow.setVisible(false);
    this.navigation.setVisible(false);
    this.hyperspace.setVisible(true);
    this.jumpLabel.setVisible(true).setText('HYPERSPACE · SECTOR ' + next);
    this.animateJump(time);
  }

  /** Calm blue/violet transit; returns true at the end, not until then. */
  animateJump(time: number): boolean {
    if (this.jumpStart === null) return false;
    const progress = Phaser.Math.Clamp((time - this.jumpStart) / JUMP_DURATION, 0, 1);
    const g = this.hyperspace;
    const cx = GAME_WIDTH / 2, cy = GAME_HEIGHT / 2;
    g.clear();
    g.fillStyle(0x070b24, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    for (let i = 0; i < 48; i++) {
      const a = i * 2.399963;
      const r = 30 + ((i * 73 + progress * 720) % 680);
      const length = 30 + progress * 95;
      g.lineStyle(i % 5 === 0 ? 2 : 1, i % 2 ? 0xa191ff : 0x72b9dd, 0.35);
      g.lineBetween(cx + Math.cos(a) * r, cy + Math.sin(a) * r,
        cx + Math.cos(a) * (r + length), cy + Math.sin(a) * (r + length));
    }
    g.lineStyle(2, 0xbba4ff, 0.7);
    g.strokeCircle(cx, cy, 60 + progress * 100);
    g.fillStyle(0x9bd6ef, 0.75);
    g.fillRect(cx - 160, cy + 123, 320 * progress, 3);
    return progress >= 1;
  }

  hideNavigation(): void {
    this.arrow.setVisible(false);
    this.navigation.setVisible(false);
    this.gate.setVisible(false);
    this.gateLabel.setVisible(false);
  }

  get destination(): number { return this.nextSector; }
}
