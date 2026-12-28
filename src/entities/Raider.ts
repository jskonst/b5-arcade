import Phaser from 'phaser';

export const RAIDER_KEY = 'raider-delta-top';
export const RAIDER_SHOT_KEY = 'raider-pulse';
export const RAIDER_SCORE = 200;
export const RAIDER_TURN = 78; // degrees/second, Starfury is 280
const DRIVE_KEY = 'raider-drive';

export class Raider extends Phaser.Physics.Arcade.Image {
  private hitPoints = 2;
  private nextPulse: number;
  private readonly orbitSign: number;
  private readonly drives: Phaser.GameObjects.Image[];
  constructor(scene: Phaser.Scene, x: number, y: number, index: number) {
    super(scene, x, y, RAIDER_KEY);
    this.setName('raider-delta-v').setScale(0.52).setDepth(5).setAngle(180);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false).setCircle(48, 48, 48);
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
    return new RaiderPulse(this.scene, this.x + Math.cos(this.rotation) * 44,
      this.y + Math.sin(this.rotation) * 44, this.rotation);
  }

  private syncDrives(time: number): void {
    if (!this.active) return;
    const c = Math.cos(this.rotation), s = Math.sin(this.rotation);
    const moving = this.visible && (this.body as Phaser.Physics.Arcade.Body).velocity.length() > 5;
    this.drives.forEach((drive, i) => {
      // Offsets projected from the original mesh: rear x=-1.145, y=±0.415.
      const lx = -41, ly = (i === 0 ? -1 : 1) * 14.8;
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
