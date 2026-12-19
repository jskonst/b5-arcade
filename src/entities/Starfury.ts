import Phaser from 'phaser';
import { ivanovaRollFrame, paintIvanovaRoll } from '../utils/starfuryRoll';
import { hasIvanovaSkin, HullSkin, paintStarfury } from '../utils/starfurySkin';
import {
  STARFURY_DISPLAY_SCALE,
  STARFURY_HIT_RADIUS,
  STARFURY_PNG_H,
  STARFURY_PNG_KEY,
  STARFURY_PNG_W,
  starfuryPodSpan
} from '../utils/starfuryModel';

/** One full spin about the nose. Damage is ignored for this long. */
export const ROLL_MS = 560;
/** From the start of a roll until another roll may begin. */
export const ROLL_COOLDOWN_MS = 920;

export class Starfury extends Phaser.Physics.Arcade.Sprite {
  private rolling = false;
  private rollStart = 0;
  private rollDir: -1 | 1 = 1;
  private progress = 0;
  private roll = 0;
  private levelTexture = STARFURY_PNG_KEY;
  private rollTexture: string | null = null;
  usesIvanovaSprite = false;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y, STARFURY_PNG_KEY);
    this.setDepth(5);
    this.setScale(STARFURY_DISPLAY_SCALE);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setCircle(STARFURY_HIT_RADIUS, STARFURY_PNG_W / 2 - STARFURY_HIT_RADIUS, STARFURY_PNG_H / 2 - STARFURY_HIT_RADIUS);
    body.setMaxVelocity(480, 480);
    body.setDrag(24, 24);
  }

  /** Set panel/trim colours without tinting engines, canopy or altering the texture dimensions. */
  setHullSkin(skin: HullSkin): this {
    const textures = this.scene.textures;
    this.levelTexture = paintStarfury(textures, skin);
    this.usesIvanovaSprite = hasIvanovaSkin(textures);
    this.rollTexture = this.usesIvanovaSprite ? paintIvanovaRoll(textures, skin) : null;
    this.applyRoll(this.roll);
    return this;
  }

  /** Current roll angle in radians (0 = level). */
  get ivanovaRollPose(): number { return this.rollTexture ? ivanovaRollFrame(this.roll) : 0; }

  get rollAngle(): number {
    return this.roll;
  }

  /** The upper/lower engine banks remain separated when the render is edge-on. */
  get enginePodSpan(): number {
    return this.rollTexture
      ? Math.hypot(starfuryPodSpan(this.roll), 6 * Math.sin(this.roll))
      : starfuryPodSpan(this.roll);
  }

  /** Animate genuine bank angles, or squash the classic sprite if the sheet is unavailable. */
  private applyRoll(roll: number): void {
    this.roll = roll;
    const frame = this.ivanovaRollPose;
    if (frame && this.rollTexture) {
      this.setScale(STARFURY_DISPLAY_SCALE);
      if (this.texture.key !== this.rollTexture || Number(this.frame.name) !== frame) {
        this.setTexture(this.rollTexture, frame);
      }
    } else {
      const k = this.rollTexture ? 1 : Math.max(0.08, Math.abs(Math.cos(roll)));
      this.setScale(STARFURY_DISPLAY_SCALE, STARFURY_DISPLAY_SCALE * k);
      if (this.texture.key !== this.levelTexture) this.setTexture(this.levelTexture);
    }
  }

  get isRolling(): boolean {
    return this.rolling;
  }

  get rollProgress(): number {
    return this.progress;
  }

  get rollDirection(): -1 | 1 {
    return this.rollDir;
  }

  startRoll(time: number, dir: -1 | 1): void {
    this.rolling = true;
    this.rollStart = time;
    this.rollDir = dir;
    this.progress = 0;
    this.applyRoll(0);
  }

  /** Advances the longitudinal spin. Returns true while the roll is still playing. */
  updateRoll(time: number): boolean {
    if (!this.rolling) {
      return false;
    }
    const t = (time - this.rollStart) / ROLL_MS;
    if (t >= 1) {
      this.rolling = false;
      this.progress = 0;
      this.applyRoll(0);
      return false;
    }
    this.progress = t;
    this.applyRoll(this.rollDir * t * Math.PI * 2);
    return true;
  }
}
