import type Phaser from 'phaser';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { STARFURY_DISPLAY_SCALE, STARFURY_PNG_W, STARFURY_PNG_H } from './starfuryModel';
import type { HullSkin } from './starfurySkin';

export const SHIP3D_TEXTURE = 'starfury-live-3d';

/** Render only the ship. Phaser still owns all motion, hitboxes, controls and game state. */
export class Starfury3D {
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.OrthographicCamera(-1.53, 1.53, 1.98, -1.98, 0.1, 50);
  private readonly root = new THREE.Group();
  private readonly defaults = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private broken = false;
  private disposed = false;
  private lastRoll = Number.NaN;

  private constructor(
    private readonly textures: Phaser.Textures.TextureManager,
    private readonly texture: Phaser.Textures.CanvasTexture,
    private readonly renderer: THREE.WebGLRenderer,
    model: THREE.Object3D,
  ) {
    this.root.add(model);
    this.scene.add(this.root);
    this.scene.add(new THREE.HemisphereLight(0xd0e5ff, 0x38404f, 1.0));
    const key = new THREE.DirectionalLight(0xf8f2e3, 2.15);
    key.position.set(3, -4, 6);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xa6c8ff, 0.8);
    fill.position.set(-4, 5, 1);
    this.scene.add(fill);
    this.camera.position.set(1.0, 0, 10);
    this.camera.lookAt(0, 0, 0);
    model.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
        if (material instanceof THREE.MeshStandardMaterial) {
          this.defaults.set(material, material.color.clone());
          // The source uses its own normals; flat rendering is not required.
        }
      }
    });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onLoss);
  }

  static async create(textures: Phaser.Textures.TextureManager): Promise<Starfury3D> {
    let renderer: THREE.WebGLRenderer | null = null;
    let texture: Phaser.Textures.CanvasTexture | null = null;
    let model: THREE.Object3D | null = null;
    try {
      // The default 3D ship loads lazily; fall back if WebGL is unavailable.
      renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power'});
      renderer.setPixelRatio(1);
      renderer.setSize(STARFURY_PNG_W, STARFURY_PNG_H, false);
      renderer.setClearColor(0, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
      model = (await new GLTFLoader().loadAsync(import.meta.env.BASE_URL + 'ships/starfury-ivanova-web.glb')).scene;
      texture = textures.createCanvas(SHIP3D_TEXTURE, STARFURY_PNG_W, STARFURY_PNG_H);
      if (!texture) throw new Error('Cannot create ship render texture');
      return new Starfury3D(textures, texture, renderer, model);
    } catch (error) {
      if (model) Starfury3D.releaseModel(model);
      renderer?.dispose();
      renderer?.forceContextLoss();
      if (texture) textures.remove(SHIP3D_TEXTURE);
      throw error;
    }
  }

  get failed(): boolean { return this.broken || this.disposed; }

  private readonly onLoss = (): void => { this.broken = true; };

  setSkin(skin: HullSkin): void {
    this.defaults.forEach((base, material) => {
      const color = /^web_Grey_Paint/.test(material.name) ? skin.panels :
        /^web_Fury_Dark_Trim/.test(material.name) ? skin.trim : null;
      if (color && /^#[0-9a-f]{6}$/i.test(color)) material.color.set(color);
      else material.color.copy(base);
    });
    this.lastRoll = Number.NaN;
  }

  render(roll: number): boolean {
    if (this.failed) return false;
    if (roll === this.lastRoll) return true;
    try {
      // Longitudinal rotation is around the actual mesh's nose axis, not a 2D squash.
      this.root.rotation.x = roll;
      this.root.updateMatrixWorld(true);
      this.renderer.render(this.scene, this.camera);
      const ctx = this.texture.getContext();
      ctx.clearRect(0, 0, STARFURY_PNG_W, STARFURY_PNG_H);
      ctx.drawImage(this.renderer.domElement, 0, 0);
      this.texture.refresh();
      this.lastRoll = roll;
      return true;
    } catch {
      this.broken = true;
      return false;
    }
  }

  /** Approximate nozzle markers measured relative to the decimated model, projected into game pixels. */
  aftBells(): [number, number][] {
    const points = [];
    for (const y of [-1.40, 1.40]) for (const z of [-0.62, 0.62]) {
      const pos = this.root.localToWorld(new THREE.Vector3(-0.65, y, z));
      const projected = pos.clone().project(this.camera);
      points.push({x: projected.x * STARFURY_PNG_W / 2 * STARFURY_DISPLAY_SCALE,
        y: -projected.y * STARFURY_PNG_H / 2 * STARFURY_DISPLAY_SCALE, z: projected.z});
    }
    const visible: [number, number][] = [];
    for (const p of points.sort((a,b) => a.z - b.z)) {
      if (visible.every(([x,y]) => Math.hypot(x-p.x,y-p.y) > 2.8)) visible.push([p.x,p.y]);
    }
    return visible;
  }

  /**
   * Small lateral nozzle lips on the engine pods (not the longitudinal bells).
   * Measured from the exported GLB: the outer faces are y=±1.6478,
   * centered near x=.208, z=±.54. The camera's slight X tilt separates
   * the two banks on each side in the rendered sprite.
   */
  sideBells(): [number, number][] {
    const points = [];
    for (const y of [-1.6478, 1.6478]) for (const z of [-0.54, 0.54]) {
      const projected = this.root.localToWorld(new THREE.Vector3(0.208, y, z)).project(this.camera);
      points.push({
        x: projected.x * STARFURY_PNG_W / 2 * STARFURY_DISPLAY_SCALE,
        y: -projected.y * STARFURY_PNG_H / 2 * STARFURY_DISPLAY_SCALE,
        depth: projected.z
      });
    }
    // Nearest visible bank first. The side is selected in projected screen space,
    // so rolled poses use the current actual engine protrusions.
    return points.sort((a, b) => a.depth - b.depth).map(({x,y}) => [x,y]);
  }

  private static releaseModel(root: THREE.Object3D): void {
    const materials = new Set<THREE.Material>();
    root.traverse(o => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        for (const material of Array.isArray(o.material) ? o.material : [o.material]) materials.add(material);
      }
    });
    materials.forEach(m => m.dispose());
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onLoss);
    Starfury3D.releaseModel(this.root);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (this.textures.exists(SHIP3D_TEXTURE)) this.textures.remove(SHIP3D_TEXTURE);
  }
}
