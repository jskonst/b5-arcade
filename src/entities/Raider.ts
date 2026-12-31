import Phaser from 'phaser';
import { RAIDER_SPEC, ENEMY_FIGHTERS, enemyScale, anchorInWorld, type EnemyFighterSpec } from '../utils/fighterCatalog';

export const RAIDER_KEY = RAIDER_SPEC.asset.key;
export const RAIDER_SCALE = enemyScale(RAIDER_SPEC);
export const RAIDER_SHOT_KEY = 'raider-pulse';
export const RAIDER_SCORE = RAIDER_SPEC.score;
export const RAIDER_TURN = RAIDER_SPEC.turnRate;
const DRIVE_KEY = 'raider-drive';
const alphaByTexture = new WeakMap<object, Uint8ClampedArray>();
function pulseTextureKey(spec: EnemyFighterSpec): string {
  return spec.id === RAIDER_SPEC.id ? RAIDER_SHOT_KEY : 'fighter-pulse-' + spec.id;
}
function buildAlpha(texture: Phaser.Textures.Texture, size: number): Uint8ClampedArray {
  const cached = alphaByTexture.get(texture);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d', {willReadFrequently: true})!;
  ctx.drawImage(texture.getSourceImage() as HTMLImageElement, 0, 0, size, size);
  const rgba = ctx.getImageData(0, 0, size, size).data;
  const alpha = new Uint8ClampedArray(size * size);
  for (let i=0; i<alpha.length; i++) alpha[i] = rgba[i*4+3];
  alphaByTexture.set(texture, alpha);
  return alpha;
}


export class Raider extends Phaser.Physics.Arcade.Image {
  private hitPoints: number;
  private readonly hullPoints: Phaser.Geom.Point[];
  private readonly hullPolygon: Phaser.Geom.Polygon;
  private readonly alphaMask: Uint8ClampedArray | null;
  get scoreValue(): number { return this.spec.score; }
  get hull(): number { return this.hitPoints; }
  private nextPulse: number;
  private nextGun = 0;
  private readonly orbitSign: number;
  private readonly drives: Phaser.GameObjects.Image[];
  constructor(scene: Phaser.Scene, x: number, y: number, index: number,
    readonly spec: EnemyFighterSpec = RAIDER_SPEC) {
    super(scene, x, y, spec.asset.key);
    this.hitPoints = spec.hull;
    this.hullPoints = spec.hullOutline.map(([u, v]) => new Phaser.Geom.Point(u, v));
    this.hullPolygon = new Phaser.Geom.Polygon(this.hullPoints);
    this.alphaMask = spec.alphaCollision ? buildAlpha(this.texture, spec.textureSize) : null;
    this.setName(spec.id).setScale(enemyScale(spec)).setDepth(5).setAngle(180);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    const radius = spec.broadRadiusPx, offset = spec.textureSize / 2 - radius;
    body.setAllowGravity(false).setCircle(radius, offset, offset);
    this.nextPulse = scene.time.now + 1800 + index * 400;
    this.orbitSign = index % 2 ? -1 : 1;
    this.drives = spec.drives.map(() => scene.add.image(x, y, DRIVE_KEY).setOrigin(0, .5).setDepth(4.9).setTint(spec.driveColor));
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncDrives, this);
  }

  /** Arcade flight only: weave at a comfortable visible range, then launch a slow visible pulse. */
  fly(time: number, delta: number, targetX: number, targetY: number): RaiderPulse | null {
    const dx = targetX - this.x, dy = targetY - this.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const radial = distance > 310 ? this.spec.approachSpeed : distance < 170 ? -this.spec.retreatSpeed : 0;
    const lateral = this.spec.lateralSpeed * this.orbitSign;
    this.setRotation(Phaser.Math.Angle.RotateTo(this.rotation, angle, Phaser.Math.DegToRad(this.spec.turnRate) * Math.min(delta, 100) / 1000));
    this.setVelocity(Math.cos(angle) * radial - Math.sin(angle) * lateral,
      Math.sin(angle) * radial + Math.cos(angle) * lateral);
    if (time < this.nextPulse || distance < 100 || distance > 430 || Math.abs(Phaser.Math.Angle.Wrap(angle - this.rotation)) > .20) return null;
    this.nextPulse = time + this.spec.shotIntervalMs;
    // Alternate the configured muzzle anchors, one visible charge per shot.
    const [gx, gy] = anchorInWorld(this.spec, this.spec.guns[this.nextGun]);
    this.nextGun = (this.nextGun + 1) % this.spec.guns.length;
    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    return new RaiderPulse(this.scene, this.x + c * gx - s * gy,
      this.y + s * gx + c * gy, this.rotation, pulseTextureKey(this.spec));
  }

  private syncDrives(time: number): void {
    if (!this.active) return;
    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    const moving = this.visible && (this.body as Phaser.Physics.Arcade.Body).velocity.length() > 5;
    this.drives.forEach((drive, i) => {
      // Rear drive outlets measured in the credited top view, relative to sprite center.
      const [lx, ly] = anchorInWorld(this.spec, this.spec.drives[i]);
      drive.setPosition(this.x + c * lx - s * ly, this.y + s * lx + c * ly)
        .setRotation(this.rotation + Math.PI)
        .setScale(.8 + .12 * Math.sin(time / 55 + i), .9)
        .setVisible(moving);
    });
  }

  override destroy(fromScene?: boolean): void {
    this.scene?.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncDrives, this);
    this.drives?.forEach(d => { if (d.scene) d.destroy(fromScene); });
    super.destroy(fromScene);
  }

  /** Broad-phase arcade circle + projected silhouette (rotated with the sprite).
   * A small projectile or ship radius also counts against the edge of a wing.
   */
  overlapsHull(x: number, y: number, radius = 0): boolean {
    const dx = x - this.x, dy = y - this.y;
    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    const scale = enemyScale(this.spec), center = this.spec.textureSize / 2;
    const px = (dx * c + dy * s) / scale + center;
    const py = (-dx * s + dy * c) / scale + center;
    if (this.alphaMask) {
      // The visible top render is the hit silhouette for these irregular ships.
      // Test opaque pixels only; transparent gaps between wingtip pods remain empty.
      const size = this.spec.textureSize;
      const r = Math.max(0, radius / scale);
      if (r === 0) {
        const x = Math.floor(px), y = Math.floor(py);
        return x >= 0 && x < size && y >= 0 && y < size && this.alphaMask[y*size+x] > 16;
      }
      const r2 = r*r;
      for (let y=Math.max(0,Math.floor(py-r)); y<=Math.min(size-1,Math.ceil(py+r)); y++)
        for (let x=Math.max(0,Math.floor(px-r)); x<=Math.min(size-1,Math.ceil(px+r)); x++)
          if (this.alphaMask[y*size+x] > 16 && (x+.5-px)**2+(y+.5-py)**2 <= r2) return true;
      return false;
    }
    if (Phaser.Geom.Polygon.Contains(this.hullPolygon, px, py)) return true;
    if (radius <= 0) return false;
    const r2 = (radius / scale) ** 2;
    return this.hullPoints.some((a,i) => {
      const b = this.hullPoints[(i+1) % this.hullPoints.length];
      const vx = b.x-a.x, vy = b.y-a.y;
      const t = Phaser.Math.Clamp(((px-a.x)*vx+(py-a.y)*vy)/(vx*vx+vy*vy),0,1);
      return (px-a.x-t*vx)**2+(py-a.y-t*vy)**2 <= r2;
    });
  }

  hit(): boolean {
    this.hitPoints -= 1;
    if (this.hitPoints > 0) {
      this.setTint(0xff9f74);
      this.scene.time.delayedCall(100, () => { if (this.active) this.clearTint(); });
      return false;
    }
    return true;
  }
}

export class RaiderPulse extends Phaser.Physics.Arcade.Image {
  lifetime = 2200;
  constructor(scene: Phaser.Scene, x: number, y: number, angle: number, texture = RAIDER_SHOT_KEY) {
    super(scene, x, y, texture);
    this.setName('raider-pulse').setDepth(6).setRotation(angle);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false).setCircle(5, 6, 1);
    body.setVelocity(Math.cos(angle) * 210, Math.sin(angle) * 210);
  }
}

export function makeRaiderPulseTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(RAIDER_SHOT_KEY)) return;
  const g = scene.add.graphics();
  g.fillStyle(0xffd12a, 0.3).fillEllipse(11, 6, 22, 12);
  g.fillStyle(0xffdf36, 0.95).fillEllipse(11, 6, 17, 7);
  g.fillStyle(0xffffcb, 1).fillEllipse(11, 6, 9, 3);
  g.generateTexture(RAIDER_SHOT_KEY, 22, 12);
  for (const spec of ENEMY_FIGHTERS) {
    if (spec.id === RAIDER_SPEC.id) continue;
    g.clear();
    g.fillStyle(spec.pulseColor, .3).fillEllipse(11, 6, 22, 12);
    g.fillStyle(spec.pulseColor, .95).fillEllipse(11, 6, 17, 7);
    g.fillStyle(0xffffff, 1).fillEllipse(11, 6, 9, 3);
    g.generateTexture(pulseTextureKey(spec), 22, 12);
  }
  g.clear();
  g.fillStyle(0xd97520, .22).fillTriangle(0, 0, 32, 6, 0, 12);
  g.fillStyle(0xffaf39, .75).fillTriangle(0, 2, 24, 6, 0, 10);
  g.fillStyle(0xfff1cc, .95).fillTriangle(0, 4, 12, 6, 0, 8);
  g.generateTexture(DRIVE_KEY, 32, 12);
  g.destroy();
}
