import Phaser from 'phaser';
import { ivanovaRollFrame, paintIvanovaRoll } from '../utils/starfuryRoll';
import { hasIvanovaSkin, paintStarfury } from '../utils/starfurySkin';
import { DEFAULT_HULL_SKIN, type AppearanceRenderer, type HullSkin } from '../utils/starfuryAppearance';
import type { Starfury3D } from '../utils/starfury3d';
import { AURORA_SPEC, type ModelAnchor, type PlayerFighterSpec } from '../utils/fighterCatalog';
import {
  STARFURY_PNG_KEY,
  starfuryPodSpan
} from '../utils/starfuryModel';

/** One full spin about the nose. Damage is ignored for this long. */
export const ROLL_MS = 560;
/** From the start of a roll until another roll may begin. */
export const ROLL_COOLDOWN_MS = 920;
const SHIP_LOAD_TIMEOUT_MS = 15_000;

export class Starfury extends Phaser.Physics.Arcade.Sprite {
  private rolling = false;
  private rollStart = 0;
  private rollDir: -1 | 1 = 1;
  private progress = 0;
  private roll = 0;
  private levelTexture = STARFURY_PNG_KEY;
  private rollTexture: string | null = null;
  usesIvanovaSprite = false;
  private meshRenderer: Starfury3D | null = null;
  private meshTextureKey: string | null = null;
  private appearanceRenderer: AppearanceRenderer = 'loading';
  private fallbackReady = false;
  private skin: HullSkin = {...DEFAULT_HULL_SKIN};

  constructor(scene: Phaser.Scene, x: number, y: number, readonly spec: PlayerFighterSpec = AURORA_SPEC) {
    super(scene, x, y, spec.asset.key);
    this.levelTexture = spec.asset.key;
    this.setDepth(5).setVisible(false);
    this.setScale(this.spec.displayScale);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setCircle(spec.hitRadius, spec.textureWidth / 2 - spec.hitRadius, spec.textureHeight / 2 - spec.hitRadius);
    body.setMaxVelocity(480, 480);
    body.setDrag(24, 24);
    const load = new AbortController();
    let cancelled = false;
    const useFallback = () => {
      if (cancelled || this.appearanceReady) return;
      this.applyRoll(this.roll);
      this.changeAppearanceRenderer('2d');
    };
    // Never leave an invisible ship waiting on a stalled model request.
    const timeout = window.setTimeout(() => {
      load.abort();
      useFallback();
    }, SHIP_LOAD_TIMEOUT_MS);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      cancelled = true;
      window.clearTimeout(timeout);
      load.abort();
      this.meshRenderer?.dispose();
      this.meshRenderer = null;
    });
    void import('../utils/starfury3d').then(async ({Starfury3D}) => {
      if (load.signal.aborted) return;
      const renderer = await Starfury3D.create(scene.textures, load.signal, spec);
      if (cancelled || load.signal.aborted || !this.active) { renderer.dispose(); return; }
      this.meshRenderer = renderer;
      this.meshTextureKey = spec.asset.liveKey;
      renderer.setSkin(this.skin);
      this.applyRoll(this.roll);
    }).catch(() => {
      // WebGL unsupported, model unavailable, or context creation failed.
      useFallback();
    }).finally(() => window.clearTimeout(timeout));
  }

  /** Update cosmetics without tinting the engines or changing the texture dimensions. */
  setHullSkin(skin: HullSkin): this {
    if (!this.spec.skin) return this;
    const repaint = !this.fallbackReady || skin.panels !== this.skin.panels || skin.trim !== this.skin.trim;
    this.skin = {...skin};
    this.meshRenderer?.setSkin(skin);
    // A patch change updates one 3D canvas texture, not the legacy roll atlas.
    if (repaint) {
      const textures = this.scene.textures;
      this.levelTexture = paintStarfury(textures, skin);
      this.usesIvanovaSprite = hasIvanovaSkin(textures);
      this.rollTexture = this.usesIvanovaSprite ? paintIvanovaRoll(textures, skin) : null;
      this.fallbackReady = true;
    }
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
    const bells = this.aftBells3d;
    if (bells?.length) return Math.max(...bells.map(b => Math.abs(b[1])));
    return this.rollTexture
      ? Math.hypot(starfuryPodSpan(this.roll), 12 * Math.sin(this.roll))
      : starfuryPodSpan(this.roll);
  }

  get aftBells3d(): [number, number][] | null {
    return this.meshRenderer && !this.meshRenderer.failed && this.texture.key === this.meshTextureKey ? this.meshRenderer.aftBells() : this.spec.skin ? null : this.projectFallbackBells(this.spec.aft);
  }

  get foreBells3d(): [number, number][] | null {
    return this.meshRenderer && !this.meshRenderer.failed && this.texture.key === this.meshTextureKey
      ? this.meshRenderer.foreBells() : this.spec.skin ? null : this.projectFallbackBells(this.spec.fore);
  }

  private projectFallbackBells(anchors: readonly ModelAnchor[]): [number, number][] {
    // The top-view fallback rotates the same model-space bank around +X.
    const {halfWidth,halfHeight} = this.spec.camera, {textureWidth,textureHeight,displayScale} = this.spec;
    const c = Math.cos(this.roll), s = Math.sin(this.roll);
    const points = anchors.map(([x,y,z]): [number,number] => [
      x / halfWidth * textureWidth / 2 * displayScale,
      -(y*c-z*s) / halfHeight * textureHeight / 2 * displayScale
    ]);
    return points.filter(([x,y],i) => points.slice(0,i).every(([u,v]) => Math.hypot(u-x,v-y)>2.8));
  }

  get appearanceReady(): boolean { return this.appearanceRenderer !== 'loading'; }

  private changeAppearanceRenderer(mode: AppearanceRenderer): void {
    if(this.appearanceRenderer===mode)return;
    const initial = !this.appearanceReady;
    this.appearanceRenderer=mode;
    if (initial && this.appearanceReady) this.setVisible(true);
    this.emit('appearance-renderer',mode);
  }

  /** Animate genuine bank angles, or squash the classic sprite if the sheet is unavailable. */
  private applyRoll(roll: number): void {
    this.roll = roll;
    if (this.meshRenderer && this.meshTextureKey && this.meshRenderer.render(roll)) {
      this.setScale(this.spec.displayScale);
      if (this.texture.key !== this.meshTextureKey) this.setTexture(this.meshTextureKey);
      this.changeAppearanceRenderer('3d');
      return;
    }
    const frame = this.ivanovaRollPose;
    if (frame && this.rollTexture) {
      this.setScale(this.spec.displayScale);
      if (this.texture.key !== this.rollTexture || Number(this.frame.name) !== frame) {
        this.setTexture(this.rollTexture, frame);
      }
    } else {
      const k = this.rollTexture ? 1 : Math.max(0.08, Math.abs(Math.cos(roll)));
      this.setScale(this.spec.displayScale, this.spec.displayScale * k);
      if (this.texture.key !== this.levelTexture) this.setTexture(this.levelTexture);
    }
    if (this.meshRenderer?.failed) this.changeAppearanceRenderer('2d');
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
      if (this.meshRenderer?.failed && this.texture.key === this.meshTextureKey) this.applyRoll(0);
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
