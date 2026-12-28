import Phaser from 'phaser';
import { RAIDER_HULL_MAX, RAIDER_LENGTH_M, WORLD_PIXELS_PER_METER } from '../utils/shipSpecs';

export const RAIDER_KEY = 'raider-zephyr-top';
// The 256px sprite's visible length is 104 px; alpha margins are not ship length.
export const RAIDER_SCALE = RAIDER_LENGTH_M * WORLD_PIXELS_PER_METER / 104;
// Golden flashes originate at the two wing protrusions in the top render.
const GUN_X = (143 - 128) * RAIDER_SCALE;
const GUN_Y = [85 - 128, 170 - 128].map(y => y * RAIDER_SCALE);
const RAIDER_RADIUS = 128;
const HULL_POINTS = [[76,15],[180,128],[76,241],[76,165],[81,153],[81,103],[76,91]].map(([x,y])=>new Phaser.Geom.Point(x,y));
const HULL = new Phaser.Geom.Polygon(HULL_POINTS);
export const RAIDER_SHOT_KEY = 'raider-pulse';
export const RAIDER_SCORE = 200;
export const RAIDER_TURN = 78; // degrees/second, Starfury is 280
const DRIVE_KEY = 'raider-drive';

export class Raider extends Phaser.Physics.Arcade.Image {
  private hitPoints = RAIDER_HULL_MAX;
  get hull(): number { return this.hitPoints; }
  private nextPulse: number;
  private nextGun = 0;
  private readonly orbitSign: number;
  private readonly drives: Phaser.GameObjects.Image[];
  constructor(scene: Phaser.Scene, x: number, y: number, index: number) {
    super(scene, x, y, RAIDER_KEY);
    this.setName('raider-delta-v').setScale(RAIDER_SCALE).setDepth(5).setAngle(180);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false).setCircle(RAIDER_RADIUS, 128 - RAIDER_RADIUS, 128 - RAIDER_RADIUS);
    this.nextPulse = scene.time.now + 1800 + index * 400;
    this.orbitSign = index % 2 ? -1 : 1;
    this.drives = [-1, 1].map(() => scene.add.image(x, y, DRIVE_KEY).setOrigin(0, .5).setDepth(4.9));
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncDrives, this);
  }

  /** Arcade flight only: weave at a comfortable visible range, then launch a slow visible pulse. */
  fly(time: number, delta: number, targetX: number, targetY: number): RaiderPulse | null {
    const dx = targetX - this.x, dy = targetY - this.y;
    const distance = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);
    const radial = distance > 310 ? 85 : distance < 170 ? -75 : 0;
    const lateral = 48 * this.orbitSign;
    this.setRotation(Phaser.Math.Angle.RotateTo(this.rotation, angle, Phaser.Math.DegToRad(RAIDER_TURN) * Math.min(delta, 100) / 1000));
    this.setVelocity(Math.cos(angle) * radial - Math.sin(angle) * lateral,
      Math.sin(angle) * radial + Math.cos(angle) * lateral);
    if (time < this.nextPulse || distance < 100 || distance > 430 || Math.abs(Phaser.Math.Angle.Wrap(angle - this.rotation)) > .20) return null;
    this.nextPulse = time + 2600;
    // Alternate the two wing guns: same arcade cadence and one charge per shot.
    const gunOffset = GUN_Y[this.nextGun];
    this.nextGun = 1 - this.nextGun;
    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    return new RaiderPulse(this.scene, this.x + c * GUN_X - s * gunOffset,
      this.y + s * GUN_X + c * gunOffset, this.rotation);
  }

  private syncDrives(time: number): void {
    if (!this.active) return;
    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    const moving = this.visible && (this.body as Phaser.Physics.Arcade.Body).velocity.length() > 5;
    this.drives.forEach((drive, i) => {
      // Rear drive outlets measured in the credited top view, relative to sprite center.
      const lx = -46 * RAIDER_SCALE, ly = (i === 0 ? -1 : 1) * 15 * RAIDER_SCALE;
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
    const px = (dx * c + dy * s) / RAIDER_SCALE + 128;
    const py = (-dx * s + dy * c) / RAIDER_SCALE + 128;
    if (Phaser.Geom.Polygon.Contains(HULL, px, py)) return true;
    if (radius <= 0) return false;
    const r2 = (radius / RAIDER_SCALE) ** 2;
    return HULL_POINTS.some((a,i) => {
      const b = HULL_POINTS[(i+1) % HULL_POINTS.length];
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
  constructor(scene: Phaser.Scene, x: number, y: number, angle: number) {
    super(scene, x, y, RAIDER_SHOT_KEY);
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
  g.clear();
  g.fillStyle(0xd97520, .22).fillTriangle(0, 0, 32, 6, 0, 12);
  g.fillStyle(0xffaf39, .75).fillTriangle(0, 2, 24, 6, 0, 10);
  g.fillStyle(0xfff1cc, .95).fillTriangle(0, 4, 12, 6, 0, 8);
  g.generateTexture(DRIVE_KEY, 32, 12);
  g.destroy();
}
