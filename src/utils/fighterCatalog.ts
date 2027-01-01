import { RAIDER_HULL_MAX, RAIDER_LENGTH_M, RAIDER_SPAN_M, STARFURY_HULL_MAX, STARFURY_LENGTH_M, STARFURY_SPAN_M, fighterDisplayScale, AURORA_REFERENCE_SCALE, AURORA_REFERENCE_LENGTH_PX } from './shipSpecs';

/** Per-ship, texture-space coordinates. Every top view points along +X. */
export type Anchor = readonly [x: number, y: number];
export interface EnemyFighterSpec {
  readonly id: string;
  readonly label: string;
  readonly faction: string;
  readonly encounter: string;
  readonly asset: { readonly key: string; readonly image: string; readonly model?: string; readonly roll?: string; readonly notice: string };
  readonly lengthM: number;
  readonly spanM: number;
  readonly textureSize: number;
  readonly visibleLengthPx: number;
  readonly broadRadiusPx: number;
  readonly hullOutline: readonly Anchor[];
  readonly alphaCollision?: boolean;
  readonly guns: readonly Anchor[];
  /** Optional transverse heights in render pixels, measured against the roll atlas. */
  readonly gunHeights?: readonly number[];
  readonly drives: readonly Anchor[];
  readonly hull: number;
  readonly turnRate: number;
  readonly rollDurationMs?: number;
  readonly rollPeriodMs?: number;
  readonly approachSpeed: number;
  readonly retreatSpeed: number;
  readonly lateralSpeed: number;
  readonly shotIntervalMs: number;
  readonly pulseColor: number;
  readonly weapon?: 'beam';
  readonly differentialDrive?: boolean;
  readonly driveColor: number;
  readonly score: number;
  readonly firstLevel: number;
}

/** All registered enemy craft can reuse the same Phaser simulation. Only
 * include actual locally shipped, attribution-checked art in this list. */
export const RAIDER_SPEC: EnemyFighterSpec = {
  id: 'raider-delta-v', label: 'Delta-V', faction: 'Raiders', encounter: 'raiders',
  asset: {key: 'raider-zephyr-top', image: 'raider-zephyr-top.png', model: 'raider-zephyr.glb', notice: 'raider-zephyr.LICENSE.md'},
  lengthM: RAIDER_LENGTH_M, spanM: RAIDER_SPAN_M, textureSize: 256, visibleLengthPx: 104, broadRadiusPx: 128,
  hullOutline: [[76,15],[180,128],[76,241],[76,165],[81,153],[81,103],[76,91]],
  guns: [[143,85],[143,170]], drives: [[82,113],[82,143]], differentialDrive: true,
  hull: RAIDER_HULL_MAX, turnRate: 78, approachSpeed: 85, retreatSpeed: 75, lateralSpeed: 48, shotIntervalMs: 2600,
  pulseColor: 0xffffff, driveColor: 0xffffff, score: 200, firstLevel: 2,
};

// Render-only artwork from Mark Kane's original 1997 meshes. Their license
// permits non-profit pictures/animations with credit, not distribution of modified 3D files.
export const NIAL_SPEC: EnemyFighterSpec = {
  id: 'minbari-nial', label: 'Nial', faction: 'Minbari', encounter: 'nial',
  asset: {key: 'nial-kane-top', image: 'nial-kane-top.png', roll: 'nial-kane-roll.webp', notice: 'kane-fighters.NOTICE.md'},
  lengthM: 22, spanM: 22 * 9.047012 / 17.68737,
  textureSize: 256, visibleLengthPx: 201, broadRadiusPx: 116,
  hullOutline: [[28,125],[76,119],[108,110],[148,93],[196,78],[204,76],[228,81],[228,175],[204,179],[196,177],[148,162],[108,145],[76,137],[28,131]],
  alphaCollision: true, guns: [[222,85],[222,128],[222,171]], gunHeights: [-29,42,-29], weapon: 'beam',
  // Three non-coplanar emitters on the existing orthographic atlas; their
  // projections remain within the visible forward prongs at all 16 poses.
  drives: [], // Minbari use gravimetric propulsion, not Raider-style aft jets.
  hull: 7, turnRate: 165, rollDurationMs: 1000, rollPeriodMs: 6500, approachSpeed: 145, retreatSpeed: 105, lateralSpeed: 82, shotIntervalMs: 2000,
  pulseColor: 0x88fa8f, driveColor: 0xffffff, score: 360, firstLevel: 3,
};
export const FRAZI_SPEC: EnemyFighterSpec = {
  id: 'narn-frazi', label: 'Frazi', faction: 'Narn', encounter: 'frazi',
  asset: {key: 'frazi-kane-top', image: 'frazi-kane-top.png', roll: 'frazi-kane-roll.webp', notice: 'kane-fighters.NOTICE.md'},
  lengthM: 15.8, spanM: 15.8 * 6.9 / 15.470066,
  textureSize: 256, visibleLengthPx: 201, broadRadiusPx: 116,
  hullOutline: [[28,103],[68,92],[116,83],[140,83],[188,91],[228,99],[228,157],[188,164],[140,172],[116,172],[68,163],[28,152]],
  alphaCollision: true, guns: [[220,108],[220,148]], drives: [[58,107],[58,149]],
  hull: 6, turnRate: 100, rollDurationMs: 1500, rollPeriodMs: 8500, approachSpeed: 92, retreatSpeed: 70, lateralSpeed: 52, shotIntervalMs: 2300,
  pulseColor: 0xff9d60, driveColor: 0xffffff, score: 280, firstLevel: 4,
};

export const SENTRI_SPEC: EnemyFighterSpec = {
  id: 'centauri-sentri', label: 'Sentri', faction: 'Centauri', encounter: 'sentri',
  asset: {key: 'sentri-original-top', image: 'sentri-original-top.png', model: 'sentri-original.glb', roll: 'sentri-original-roll.webp', notice: 'sentri-original.NOTICE.md'},
  lengthM: 22.25, spanM: 22.25 * 228 / 176,
  textureSize: 256, visibleLengthPx: 176, broadRadiusPx: 147,
  hullOutline: [[40,128],[52,98],[77,77],[124,47],[217,13],[171,62],[146,98],[174,128],[146,158],[171,194],[217,242],[124,209],[77,179],[52,158]],
  alphaCollision: true, guns: [[167,84],[167,172]], drives: [], // No conventional exhaust in the arcade Sentri visual.
  hull: 4, turnRate: 140, rollDurationMs: 1100, rollPeriodMs: 7200, approachSpeed: 128, retreatSpeed: 92, lateralSpeed: 72, shotIntervalMs: 1800,
  pulseColor: 0xffd26c, driveColor: 0xffffff, score: 300, firstLevel: 5,
};

export const ENEMY_FIGHTERS: readonly EnemyFighterSpec[] = [RAIDER_SPEC, NIAL_SPEC, FRAZI_SPEC, SENTRI_SPEC];

export type PlayerShipId = 'aurora' | 'thunderbolt' | 'zephyr' | 'nial' | 'frazi' | 'sentri';
export type ModelAnchor = readonly [number, number, number];
export interface PlayerFighterSpec {
  id: PlayerShipId;
  label: string;
  faction: string;
  lengthM: number;
  spanM: number;
  hull: number;
  asset: { model?: string; image: string; key: string; liveKey: string; notice?: string; rollKey?: string; rollImage?: string };
  textureWidth: number;
  textureHeight: number;
  displayScale: number;
  /** Neutral render alpha bounds (threshold >16), excluding transparent padding. */
  visibleLengthPx: number;
  /** Optional distinct neutral live-render scale, preserving the original fallback. */
  liveDisplayScale?: number;
  hitRadius: number;
  camera: { halfWidth: number; halfHeight: number; tiltX: number; modelRotateX?: number };
  aft: readonly ModelAnchor[];
  fore: readonly ModelAnchor[];
  skin: boolean;
  /** Rear-only effects, or no visible jets for gravimetric propulsion. */
  propulsion?: "rear-only" | "gravity";
  differentialDrive?: boolean;
  guns?: readonly ModelAnchor[];
  pulseColor?: number;
  weapon?: 'beam';
  rollDurationMs?: number;
  /** Per-craft arcade firing cadence and visible drive palette. */
  shotIntervalMs?: number;
  drivePalette?: 'amber';
  alphaCollision?: boolean;
  gunNosePx: number;
  gunSpreadPx: number;
  turnRate: number;
  thrust: number;
}
const auroraBank = (x: number): ModelAnchor[] =>
  [-1.4,1.4].flatMap(y => [-.62,.62].map(z => [x,y,z] as const));
export const AURORA_SPEC: PlayerFighterSpec = {
  id: 'aurora', label: 'SA-23 Aurora Starfury', faction: 'Earth Alliance',
  lengthM: STARFURY_LENGTH_M, spanM: STARFURY_SPAN_M, hull: STARFURY_HULL_MAX,
  asset: {model: 'starfury-ivanova-web.glb', image: 'starfury-top.png', key: 'starfury-top', liveKey: 'starfury-live-3d'},
  textureWidth:146, textureHeight:254, displayScale:AURORA_REFERENCE_SCALE, visibleLengthPx:AURORA_REFERENCE_LENGTH_PX, liveDisplayScale:fighterDisplayScale(STARFURY_LENGTH_M,132), hitRadius:60,
  camera:{halfWidth:1.371, halfHeight:1.774, tiltX:1},
  aft:auroraBank(-.65), fore:auroraBank(.72), skin:true,
  gunNosePx:73*AURORA_REFERENCE_SCALE, gunSpreadPx:12, turnRate:280, thrust:340,
};
const thunderboltScale = fighterDisplayScale(15.54, 218);
const thunderboltBank = (x: number): ModelAnchor[] =>
  [-.69,.69].flatMap(y => [-.31,.31].map(z => [x,y,z] as const));
export const THUNDERBOLT_SPEC: PlayerFighterSpec = {
  id: 'thunderbolt', label: 'SA-32A Thunderbolt', faction: 'Earth Alliance',
  lengthM:15.54, spanM:15.54*755.76124/991.24829, hull:6,
  asset:{model:'thunderbolt-web.glb',image:'thunderbolt-top.png',key:'thunderbolt-top',liveKey:'thunderbolt-live-3d',notice:'thunderbolt.LICENSE.md'},
  textureWidth:256, textureHeight:256, displayScale:thunderboltScale, visibleLengthPx:218, hitRadius:115, alphaCollision:true,
  camera:{halfWidth:1.26,halfHeight:1.26,tiltX:0},
  aft:thunderboltBank(-.87), fore:thunderboltBank(.16), skin:false,
  shotIntervalMs:160, drivePalette:'amber', pulseColor:0xffb349,
  gunNosePx:35 * thunderboltScale/AURORA_REFERENCE_SCALE, gunSpreadPx:2.5 * thunderboltScale/AURORA_REFERENCE_SCALE, turnRate:220, thrust:300,
};
/** Shared art and scale for a ship regardless of whether a human or AI flies it.
 * Mark Kane's credited renders deliberately remain render-only (no GLB).
 * All model/atlas anchors are expressed in the same +X-forward top view.
 */
function playableEnemy(id: PlayerShipId, enemy: EnemyFighterSpec, half: number, thrust: number,
                       thrustType: 'rear-only' | 'gravity', modelRotateX = 0, rollImage?: string): PlayerFighterSpec {
  const size = enemy.textureSize;
  const anchors = (points: readonly Anchor[], heights?: readonly number[]): ModelAnchor[] => points.map(([x, y], i) =>
    [(x-size/2)*2*half/size, -(y-size/2)*2*half/size, (heights?.[i] ?? 0)*2*half/size]);
  return {
    id, label: id === 'zephyr' ? 'Zephyr / Delta-V' : enemy.label, faction: enemy.faction,
    lengthM: enemy.lengthM, spanM: enemy.spanM, hull: enemy.hull,
    asset: { model: enemy.asset.model, image: enemy.asset.image, key: enemy.asset.key,
      liveKey: enemy.asset.key + '-player-3d', notice: enemy.asset.notice,
      rollKey: enemy.asset.roll || rollImage ? enemyRollTextureKey(enemy) : undefined, rollImage },
    textureWidth: size, textureHeight: size, displayScale: enemyScale(enemy), visibleLengthPx: enemy.visibleLengthPx, hitRadius: enemy.broadRadiusPx,
    camera: {halfWidth: half, halfHeight: half, tiltX: 0, modelRotateX},
    aft: anchors(enemy.drives), fore: [], skin: false, propulsion: thrustType, differentialDrive: enemy.differentialDrive,
    guns: anchors(enemy.guns, enemy.gunHeights), weapon: enemy.weapon, pulseColor: id === 'zephyr' ? 0xffdf36 : enemy.pulseColor,
    rollDurationMs: enemy.rollDurationMs ?? 1300,
    // Kept for the two Earth Alliance legacy gun positions; new craft use guns.
    gunNosePx: 0, gunSpreadPx: 0, turnRate: enemy.turnRate, thrust,
  };
}
export const ZEPHYR_PLAYER_SPEC = playableEnemy('zephyr', RAIDER_SPEC, 1.4, 240, 'rear-only', Math.PI/2, 'raider-zephyr-roll.webp');
export const NIAL_PLAYER_SPEC = playableEnemy('nial', NIAL_SPEC, 1.4, 390, 'gravity');
export const FRAZI_PLAYER_SPEC = playableEnemy('frazi', FRAZI_SPEC, 1.4, 260, 'rear-only');
export const SENTRI_PLAYER_SPEC = playableEnemy('sentri', SENTRI_SPEC, 1.55, 350, 'gravity');
export const PLAYER_FIGHTERS: readonly PlayerFighterSpec[] = [AURORA_SPEC, THUNDERBOLT_SPEC,
  ZEPHYR_PLAYER_SPEC, NIAL_PLAYER_SPEC, FRAZI_PLAYER_SPEC, SENTRI_PLAYER_SPEC];
export function playerSpecForId(id: string | null): PlayerFighterSpec {
  return PLAYER_FIGHTERS.find(s => s.id === id) ?? AURORA_SPEC;
}

/** Named preview encounters keep the selected type for every level.
 * Unknown/empty query falls back to regular progression. */
export function enemySpecForLevel(level: number, encounter: string | null, index = 0): EnemyFighterSpec | null {
  const preview = ENEMY_FIGHTERS.find(spec => spec.encounter === encounter);
  if (preview) return preview;
  const unlocked = ENEMY_FIGHTERS.filter(spec => spec.firstLevel <= level);
  return unlocked.length ? unlocked[(level - unlocked[0].firstLevel + index) % unlocked.length] : null;
}

export function enemyScale(spec: EnemyFighterSpec): number {
  return fighterDisplayScale(spec.lengthM, spec.visibleLengthPx);
}

export function anchorInWorld(spec: EnemyFighterSpec, [x, y]: Anchor): Anchor {
  const scale = enemyScale(spec), center = spec.textureSize / 2;
  return [(x - center) * scale, (y - center) * scale];
}

export const ENEMY_ROLL_FRAMES = 16;
export function enemyRollTextureKey(spec: EnemyFighterSpec): string { return spec.asset.key + "-roll"; }
