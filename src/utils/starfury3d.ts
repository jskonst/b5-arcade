import type Phaser from 'phaser';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { AURORA_SPEC, type ModelAnchor, type PlayerFighterSpec } from './fighterCatalog';
import type { HullSkin } from './starfuryAppearance';
import { StarfuryPatch } from './starfuryPatch';

export const SHIP3D_TEXTURE = 'starfury-live-3d';

/** Render only the ship. Phaser still owns all motion, hitboxes, controls and game state. */
export class Starfury3D {
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.OrthographicCamera;
  private readonly root = new THREE.Group();
  private readonly defaults = new Map<THREE.MeshStandardMaterial, THREE.Color>();
  private readonly patch: StarfuryPatch | null;
  private broken = false;
  private disposed = false;
  private lastRoll = Number.NaN;

  private constructor(
    private readonly textures: Phaser.Textures.TextureManager,
    private readonly texture: Phaser.Textures.CanvasTexture,
    private readonly renderer: THREE.WebGLRenderer,
    model: THREE.Object3D,
    private readonly spec: PlayerFighterSpec,
  ) {
    const {halfWidth,halfHeight,tiltX} = spec.camera;
    this.camera = new THREE.OrthographicCamera(-halfWidth, halfWidth, halfHeight, -halfHeight, .1, 50);
    if (spec.camera.modelRotateX) model.rotation.x += spec.camera.modelRotateX;
    this.root.add(model);
    this.scene.add(this.root);
    const zephyr = spec.id === 'zephyr';
    // Grazing key and local self-shadow make the low triangular hull legible.
    // Other ships retain the original light rig (including Aurora's patch).
    this.scene.add(new THREE.HemisphereLight(0xd0e5ff, 0x38404f, zephyr ? .4 : 1.0));
    const key = new THREE.DirectionalLight(0xf8f2e3, zephyr ? 2.8 : 2.15);
    if (zephyr) {
      key.position.set(2.5,-4.5,2.6);
      this.renderer.shadowMap.enabled=true;
      this.renderer.shadowMap.type=THREE.PCFShadowMap;
      key.castShadow=true;
      key.shadow.mapSize.set(512,512);
      key.shadow.camera.left=key.shadow.camera.bottom=-1.85;
      key.shadow.camera.right=key.shadow.camera.top=1.85;
      key.shadow.camera.near=.1;key.shadow.camera.far=12;
      key.shadow.bias=-.0003;key.shadow.normalBias=.008;
    } else key.position.set(3, -4, 6);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xa6c8ff, zephyr ? .35 : 0.8);
    fill.position.set(-4, 5, 1);
    this.scene.add(fill);
    this.camera.position.set(tiltX, 0, 10);
    this.camera.lookAt(0, 0, 0);
    model.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      if (zephyr) { o.castShadow=true; o.receiveShadow=true; }
      for (const material of Array.isArray(o.material) ? o.material : [o.material]) {
        if (material instanceof THREE.MeshStandardMaterial) {
          this.defaults.set(material, material.color.clone());
          // The source uses its own normals; flat rendering is not required.
        }
      }
    });
    this.patch = spec.skin ? new StarfuryPatch(model) : null;
    this.renderer.domElement.addEventListener('webglcontextlost', this.onLoss);
  }

  static async create(textures: Phaser.Textures.TextureManager, signal: AbortSignal, spec = AURORA_SPEC): Promise<Starfury3D> {
    let renderer: THREE.WebGLRenderer | null = null;
    let texture: Phaser.Textures.CanvasTexture | null = null;
    let model: THREE.Object3D | null = null;
    try {
      // The self-contained GLB can be aborted on shutdown or timeout. Allocate
      // the canvas texture only after loading; an abandoned scene must never
      // remove or replace the next scene's new texture.
      const directory = import.meta.env.BASE_URL + 'ships/';
      if (!spec.asset.model) throw new Error('Render-only ship');
      const response = await fetch(directory + spec.asset.model, {signal});
      if (!response.ok) throw new Error('Ship model unavailable');
      model = (await new GLTFLoader().parseAsync(await response.arrayBuffer(), directory)).scene;
      signal.throwIfAborted();
      renderer = new THREE.WebGLRenderer({alpha: true, antialias: true, preserveDrawingBuffer: true, powerPreference: 'low-power'});
      renderer.setPixelRatio(1);
      renderer.setSize(spec.textureWidth, spec.textureHeight, false);
      renderer.setClearColor(0, 0);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 0.95;
      texture = textures.createCanvas(spec.asset.liveKey, spec.textureWidth, spec.textureHeight);
      if (!texture) throw new Error('Cannot create ship render texture');
      return new Starfury3D(textures, texture, renderer, model, spec);
    } catch (error) {
      if (model) Starfury3D.releaseModel(model);
      renderer?.dispose();
      renderer?.forceContextLoss();
      if (texture) textures.remove(spec.asset.liveKey);
      throw error;
    }
  }

  get failed(): boolean { return this.broken || this.disposed; }

  private readonly onLoss = (): void => { this.broken = true; };

  setSkin(skin: HullSkin): void {
    if (!this.spec.skin) return;
    this.defaults.forEach((base, material) => {
      const color = /^web_Grey_Paint/.test(material.name) ? skin.panels : null;
      if (color && /^#[0-9a-f]{6}$/i.test(color)) material.color.set(color);
      else material.color.copy(base);
    });
    this.patch?.set(skin.patch);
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
      ctx.clearRect(0, 0, this.spec.textureWidth, this.spec.textureHeight);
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
  aftBells(): [number, number][] { return this.longitudinalBells(this.spec.aft); }

  /** Front-facing mouths of the pods; the level texture places them near x=104. */
  foreBells(): [number, number][] { return this.longitudinalBells(this.spec.fore); }

  private longitudinalBells(anchors: readonly ModelAnchor[]): [number, number][] {
    const points = [];
    const scale = this.spec.liveDisplayScale ?? this.spec.displayScale;
    for (const [x,y,z] of anchors) {
      const pos = this.root.localToWorld(new THREE.Vector3(x, y, z));
      const projected = pos.clone().project(this.camera);
      points.push({x: projected.x * this.spec.textureWidth / 2 * scale,
        y: -projected.y * this.spec.textureHeight / 2 * scale, z: projected.z});
    }
    const visible: [number, number][] = [];
    for (const p of points.sort((a,b) => a.z - b.z)) {
      if (visible.every(([x,y]) => Math.hypot(x-p.x,y-p.y) > 2.8)) visible.push([p.x,p.y]);
    }
    return visible;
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
    this.patch?.dispose();
    Starfury3D.releaseModel(this.root);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    if (this.textures.exists(this.spec.asset.liveKey) && this.textures.get(this.spec.asset.liveKey) === this.texture) this.textures.remove(this.spec.asset.liveKey);
  }
}
