import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../utils/textures';

export const JUMP_DURATION = 3200;
const WARM = 'jump-vortex-entry';
const COLD = 'jump-vortex-exit';
const CLOUDS = 'jump-hyperspace-clouds';
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type RGB = [number, number, number];

function hash(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const a = smooth(0, 1, x - i), b = smooth(0, 1, y - j);
  return mix(mix(hash(i, j), hash(i + 1, j), a), mix(hash(i, j + 1), hash(i + 1, j + 1), a), b);
}
function clouds(x: number, y: number): number {
  return 0.53 * noise(x, y) + 0.27 * noise(x * 2.1 + 6, y * 2.1 - 4)
    + 0.14 * noise(x * 4.3 - 9, y * 4.3) + 0.06 * noise(x * 9, y * 9);
}
function paint(scene: Phaser.Scene, key: string, w: number, h: number,
  pixel: (x: number, y: number) => [number, number, number, number]): void {
  if (scene.textures.exists(key)) return;
  const texture = scene.textures.createCanvas(key, w, h);
  if (!texture) throw new Error('Unable to allocate jump texture');
  const data = texture.context.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const k = (y * w + x) * 4;
    const c = pixel((x + 0.5) / w, (y + 0.5) / h);
    data.data[k] = c[0]; data.data[k + 1] = c[1]; data.data[k + 2] = c[2]; data.data[k + 3] = c[3];
  }
  texture.context.putImageData(data, 0, 0);
  texture.refresh();
}

/** Original procedural art, not extracted imagery from the series.
 * Logarithmic filaments and irregular nested folds give the aperture depth. */
export function prepareJumpTextures(scene: Phaser.Scene): void {
  for (const [key, dark, mid, light] of [
    [WARM, [48, 9, 6], [224, 67, 16], [255, 227, 155]],
    [COLD, [5, 14, 54], [25, 110, 231], [200, 245, 255]]
  ] as [string, RGB, RGB, RGB][]) {
    paint(scene, key, 384, 384, (u, v) => {
      const px = (u - 0.5) * 2, py = (v - 0.5) * 2;
      const r = Math.hypot(px, py), a = Math.atan2(py, px);
      const n = clouds(px * 5 + 13, py * 5 + 4);
      const theta = a + 3.2 * Math.log(Math.max(0.08, r));
      const thread = 0.5 + 0.5 * Math.sin(theta * 8 + n * 9 + Math.sin(theta * 3) * 0.9);
      const fine = 0.5 + 0.5 * Math.sin(theta * 25 + n * 18);
      const folds = 0.5 + 0.5 * Math.sin(r * 48 + n * 7 + Math.sin(a * 3) * 2);
      const inner = smooth(0.105, 0.26, r);
      const edge = 1 - smooth(0.65 + n * 0.14, 0.98, r);
      const rim = Math.exp(-Math.pow((r - (0.66 + (n - 0.5) * 0.13)) / 0.095, 2));
      const intensity = clamp((0.23 + thread * 0.51 + fine * 0.16 + folds * 0.12 + rim * 0.42) *
        (0.48 + n * 0.9) * (0.55 + 0.45 * smooth(0.1, 0.45, r)));
      const c = intensity < 0.63
        ? dark.map((d, i) => mix(d, mid[i], intensity / 0.63))
        : mid.map((d, i) => mix(d, light[i], (intensity - 0.63) / 0.37));
      // The centre is opaque darkness, not a featureless luminous disk.
      return [mix(4, c[0], inner), mix(3, c[1], inner), mix(8, c[2], inner), 255 * edge];
    });
  }
  paint(scene, CLOUDS, 640, 360, (u, v) => {
    const warp = clouds(u * 3 + 9, v * 3);
    const n = clouds(u * 6 + warp * 1.8, v * 5 + warp * 2);
    const ridge = Math.pow(clamp((n - 0.25) / 0.7), 2.2);
    const strands = Math.pow(0.5 + 0.5 * Math.sin(v * 16 + u * 7 + warp * 8), 3);
    const glow = clamp(ridge * 0.88 + strands * ridge * 0.42);
    return [8 + 164 * glow, 3 + 27 * glow, 10 + 22 * glow, 255];
  });
}

export function createGateVortex(scene: Phaser.Scene): Phaser.GameObjects.Image {
  prepareJumpTextures(scene);
  return scene.add.image(0, 0, WARM).setDisplaySize(170, 142).setDepth(3.1).setVisible(false);
}

export class JumpVortex {
  private readonly backing: Phaser.GameObjects.Graphics;
  private readonly cloud: Phaser.GameObjects.Image;
  private readonly entry: Phaser.GameObjects.Image;
  private readonly exit: Phaser.GameObjects.Image;
  private readonly craft: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly progressBar: Phaser.GameObjects.Graphics;
  private readonly reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private readonly cx = GAME_WIDTH / 2;
  private readonly cy = GAME_HEIGHT / 2 - 28;

  constructor(scene: Phaser.Scene) {
    prepareJumpTextures(scene);
    this.backing = scene.add.graphics().setScrollFactor(0).setDepth(15).setVisible(false);
    this.cloud = scene.add.image(this.cx, this.cy, CLOUDS).setScrollFactor(0).setDepth(15.1).setVisible(false);
    this.entry = scene.add.image(this.cx, this.cy, WARM).setName('jump-entry').setScrollFactor(0).setDepth(15.2).setVisible(false);
    this.exit = scene.add.image(this.cx, this.cy, COLD).setName('jump-exit').setScrollFactor(0).setDepth(15.3).setVisible(false);
    this.craft = scene.add.image(this.cx, this.cy, '__DEFAULT').setName('jump-craft').setScrollFactor(0).setDepth(15.4).setVisible(false);
    this.label = scene.add.text(this.cx, GAME_HEIGHT - 139, '', {
      fontFamily: '"Courier New", monospace', fontStyle: 'bold', color: '#e9e0ff', fontSize: '28px',
      backgroundColor: '#080915', padding: {x: 12, y: 7}
    }).setName('jump-phase').setOrigin(0.5).setScrollFactor(0).setDepth(16).setVisible(false);
    this.progressBar = scene.add.graphics().setScrollFactor(0).setDepth(16).setVisible(false);
  }

  start(shipTexture: string): void {
    this.craft.setTexture(shipTexture);
    this.backing.setVisible(true);
    this.label.setVisible(true);
    this.progressBar.setVisible(true);
  }

  hide(): void {
    for (const item of [this.backing, this.cloud, this.entry, this.exit, this.craft, this.label, this.progressBar]) {
      item.setVisible(false);
    }
  }

  draw(t: number, next: number): void {
    const cx = this.cx, cy = this.cy;
    const move = this.reducedMotion ? 0 : 1;
    this.backing.clear().fillStyle(0x040610, 1).fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    // Dim stationary star field around the departure / arrival aperture.
    for (let i = 0; i < 130; i++) {
      const x = hash(i, 3) * GAME_WIDTH, y = hash(i, 9) * GAME_HEIGHT;
      this.backing.fillStyle(i % 9 === 0 ? 0xc3dcff : 0x7d8ca6, 0.23 + hash(i, 5) * 0.38)
        .fillCircle(x, y, i % 9 === 0 ? 1.4 : 0.7);
    }
    const cloudAlpha = smooth(0.22, 0.4, t) * (1 - smooth(0.65, 0.90, t));
    const cloudScale = 1.12 + 0.08 * t * move;
    this.cloud.setVisible(cloudAlpha > 0).setAlpha(cloudAlpha)
      .setDisplaySize(GAME_WIDTH * cloudScale, GAME_HEIGHT * cloudScale)
      .setPosition(cx + Math.sin(t * 3) * 24 * move, GAME_HEIGHT / 2);
    const entryAlpha = smooth(0, 0.115, t) * (1 - smooth(0.27, 0.42, t));
    const entrySize = mix(420, 1080, smooth(0.05, 0.34, t) * move);
    this.entry.setVisible(entryAlpha > 0).setAlpha(entryAlpha)
      .setRotation(-0.2 + t * 1.9 * move).setDisplaySize(entrySize, entrySize * 0.8);
    const exitAlpha = smooth(0.60, 0.76, t) * (1 - smooth(0.93, 1, t));
    const exitSize = mix(790, 410, smooth(0.73, 1, t) * move);
    this.exit.setVisible(exitAlpha > 0).setAlpha(exitAlpha)
      .setRotation(0.2 - t * 1.6 * move).setDisplaySize(exitSize, exitSize * 0.8);

    // Reuse the player's current hull/skin texture, including the optional mesh.
    // This is a separate visual sprite; the actual ship remains paused.
    if (t < 0.36) {
      const f = smooth(0.04, 0.32, t);
      const a = 1 - smooth(0.21, 0.35, t);
      this.craft.setVisible(a > 0).setAlpha(a).setAngle(-90)
        .setPosition(cx - 16 * move * (1 - f), cy + mix(190, 0, f * move))
        .setScale(mix(0.46, 0.07, f * move)).setTint(0xffb981);
    } else if (t > 0.74) {
      const f = smooth(0.74, 0.99, t);
      this.craft.setVisible(true).setAlpha(smooth(0.74, 0.85, t)).setAngle(90)
        .setPosition(cx, cy + 180 * f * move).setScale(mix(0.06, 0.5, f * move + (1 - move) * 0.8)).setTint(0x9edaff);
    } else this.craft.setVisible(false);
    this.label.setText(t < 0.36 ? 'JUMP POINT · ENTRY' : t < 0.73 ? 'HYPERSPACE TRANSIT' : 'JUMP POINT · SECTOR ' + next);
    this.progressBar.clear().fillStyle(0x2a2339, 0.9).fillRect(cx - 160, GAME_HEIGHT - 104, 320, 3)
      .fillStyle(t < 0.36 ? 0xe9a56d : t < 0.73 ? 0xc66c78 : 0x7ce0ff, 0.9)
      .fillRect(cx - 160, GAME_HEIGHT - 104, 320 * t, 3);
  }
}
