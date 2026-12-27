import Phaser from 'phaser';
import { STARFURY_PNG_H, STARFURY_PNG_W } from './starfuryModel';
import { rgb } from './starfurySkin';
import type { HullSkin } from './starfuryAppearance';

export const IVANOVA_ROLL_KEY = 'starfury-ivanova-roll';
export const IVANOVA_ROLL_MASK_KEY = 'starfury-ivanova-roll-mask';
export const IVANOVA_ROLL_FRAMES = 20;
const COLUMNS = 5;
const PAINTED = 'starfury-ivanova-roll-painted';

export function ivanovaRollFrame(angle: number): number {
  const turn = Math.round(angle * IVANOVA_ROLL_FRAMES / (2 * Math.PI));
  return (turn % IVANOVA_ROLL_FRAMES + IVANOVA_ROLL_FRAMES) % IVANOVA_ROLL_FRAMES;
}

// Aft bell mouths measured in the existing atlas, in sprite pixels (+X nose).
// Omit the far bell where the two banks overlap or the body occludes it.
const AFT_BELLS: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [[31, 33], [31, 221]],
  [[46, 31], [30, 55], [47, 219]],
  [[44, 32], [31, 79], [54, 220]],
  [[41, 38], [22, 99], [60, 211]],
  [[35, 62], [32, 132], [68, 194]],
  [[30, 88], [74, 84], [30, 163], [73, 164]],
  [[68, 54], [28, 106], [35, 193]],
  [[63, 39], [27, 149], [41, 212]],
  [[55, 33], [31, 173], [44, 216]],
  [[44, 30], [31, 199], [45, 217]],
  [[31, 31], [31, 220]]
];

export function ivanovaAftBells(frame: number): ReadonlyArray<readonly [number, number]> {
  return frame <= 10 ? AFT_BELLS[frame] : AFT_BELLS[IVANOVA_ROLL_FRAMES - frame]
    .map(([x, y]) => [x, STARFURY_PNG_H - y] as const);
}

/** Color the entire sheet once on skin change, never during animation. */
export function paintIvanovaRoll(textures: Phaser.Textures.TextureManager, skin: HullSkin): string | null {
  const sheet = textures.get(IVANOVA_ROLL_KEY);
  if (!sheet.has('0') || !sheet.has(String(IVANOVA_ROLL_FRAMES - 1))) return null;
  const panels = rgb(skin.panels);
  const trim = rgb(skin.trim);
  if (!panels && !trim) return IVANOVA_ROLL_KEY;

  const source = sheet.getSourceImage();
  const mask = textures.get(IVANOVA_ROLL_MASK_KEY).getSourceImage();
  const width = COLUMNS * STARFURY_PNG_W;
  const height = Math.ceil(IVANOVA_ROLL_FRAMES / COLUMNS) * STARFURY_PNG_H;
  if (!(source instanceof HTMLImageElement && mask instanceof HTMLImageElement) ||
      source.naturalWidth !== width || source.naturalHeight !== height ||
      mask.naturalWidth !== width || mask.naturalHeight !== height) return null;

  const existing = textures.exists(PAINTED) ? textures.get(PAINTED) as Phaser.Textures.CanvasTexture : null;
  const canvas = existing ?? textures.createCanvas(PAINTED, width, height);
  if (!canvas) return null;
  if (!existing) {
    for (let i = 0; i < IVANOVA_ROLL_FRAMES; i++) {
      canvas.add(i, 0, (i % COLUMNS) * STARFURY_PNG_W, Math.floor(i / COLUMNS) * STARFURY_PNG_H,
        STARFURY_PNG_W, STARFURY_PNG_H);
    }
  }

  const ctx = canvas.getContext();
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(mask, 0, 0);
  const paintMask = ctx.getImageData(0, 0, width, height).data;
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, width, height);
  const rgba = image.data;
  for (let i = 0; i < rgba.length; i += 4) {
    if (!rgba[i + 3]) continue;
    // R = wing panels, G = trim; partial coverage antialiases their edges.
    const wing = panels ? paintMask[i] / 255 : 0;
    const stripe = trim ? paintMask[i + 1] / 255 : 0;
    if (!wing && !stripe) continue;
    const light = (.2126 * rgba[i] + .7152 * rgba[i + 1] + .0722 * rgba[i + 2]) / 255;
    const shade = .3 + .85 * light;
    for (let channel = 0; channel < 3; channel++) {
      const panelColor = Math.min(255, (panels?.[channel] ?? 0) * shade + light * 25);
      const trimColor = Math.min(255, (trim?.[channel] ?? 0) * shade + light * 25);
      rgba[i + channel] = (rgba[i + channel] * Math.max(0, 1 - wing - stripe) + panelColor * wing + trimColor * stripe) / Math.max(1, wing + stripe);
    }
  }
  ctx.putImageData(image, 0, 0);
  canvas.refresh();
  return PAINTED;
}
