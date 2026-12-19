import Phaser from 'phaser';
import { STARFURY_PNG_H, STARFURY_PNG_KEY, STARFURY_PNG_W } from './starfuryModel';

export type HullSkin = { panels: string | null; trim: string | null };
type Point = [number, number];
type RGB = [number, number, number];

const TEXTURE = 'starfury-painted';
const PREFERENCE = 'b5-arcade.skin.v1';
export const DEFAULT_HULL_SKIN: HullSkin = { panels: null, trim: null };
const COLOR = /^#[0-9a-f]{6}$/i;

// All coordinates are sampled inside the original 146x254 PNG, nose to the right.
// Fold y for the wing pair while leaving the four outboard engine housings untouched.
const WING: Point[] = [[69,48],[99,48],[116,72],[133,97],[114,105],[89,91],[74,71]];
const TRIM: Point[] = [[81,61],[105,59],[111,68],[85,70]];
// The top drawing shows a small single windshield AHEAD of the emblem.
// The large faceted glazing in the front/side drawings is not visible from above.
const FRAME: Point[] = [[134,120],[141.4,121],[145,123.4],[145,130.3],
  [141.4,132.8],[134,134]];
const FORWARD_GLASS: Point[] = [[136,122.4],[141.5,123.2],[143.2,124.6],
  [143.2,129.2],[141.4,130.5],[136,131.4]];

function inside(x: number, y: number, points: Point[]): boolean {
  let yes = false;
  for (let i=0, j=points.length-1; i<points.length; j=i++) {
    const [ax,ay]=points[i], [bx,by]=points[j];
    if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) yes=!yes;
  }
  return yes;
}

const safeColor = (value: unknown) => typeof value === 'string' && COLOR.test(value) ? value : null;
function rgb(value: string | null): RGB | null {
  const clean=safeColor(value);
  return clean ? [1,3,5].map(i=>Number.parseInt(clean.slice(i,i+2),16)) as RGB : null;
}

function tinted(color: RGB, light: number): RGB {
  const shade=.3+.85*light;
  return color.map(channel=>Math.min(255,channel*shade+light*25)) as RGB;
}

/** Preserve every alpha pixel and paint only the masked areas; source asset is left intact. */
export function applyHullSkin(data: ImageData, skin: HullSkin): void {
  if (data.width!==STARFURY_PNG_W || data.height!==STARFURY_PNG_H) return;
  const pixels=data.data;
  const panels=rgb(skin.panels), trim=rgb(skin.trim);
  for (let y=0;y<data.height;y++) for (let x=0;x<data.width;x++) {
    const at=(y*data.width+x)*4;
    if (!pixels[at+3]) continue;
    const px=x+.5, py=y+.5;
    const sy=Math.min(py,data.height-py);
    const light=(.2126*pixels[at]+.7152*pixels[at+1]+.0722*pixels[at+2])/255;
    let paint: RGB|null=null;
    const warmBadge = x>=102 && y>=95 && y<=157 &&
      pixels[at]>100 && pixels[at]>pixels[at+1]*1.1 && pixels[at]>pixels[at+2]*1.3;
    if (warmBadge) continue;
    if (inside(px,py,FRAME)) {
      // Dark neutral glass sits in a clear, light metal rim. The badge is untouched.
      if (inside(px,py,FORWARD_GLASS)) {
        const reflection = py < 125.8 ? 12 : 0;
        paint=[31+26*light+reflection,39+30*light+reflection,49+33*light+reflection];
      } else {
        paint=[133+62*light,139+63*light,147+64*light];
      }
    } else if (inside(px,sy,TRIM)) {
      if (trim) paint=tinted(trim,light);
    } else if (panels && inside(px,sy,WING)) {
      paint=tinted(panels,light);
    }
    if (paint) [pixels[at],pixels[at+1],pixels[at+2]]=paint;
  }
}

export function paintStarfury(textures: Phaser.Textures.TextureManager, skin: HullSkin): string {
  const source=textures.get(STARFURY_PNG_KEY).getSourceImage();
  if (!(source instanceof HTMLImageElement) || source.naturalWidth!==STARFURY_PNG_W ||
      source.naturalHeight!==STARFURY_PNG_H) return STARFURY_PNG_KEY;
  const existing=textures.exists(TEXTURE) ? textures.get(TEXTURE) as Phaser.Textures.CanvasTexture : null;
  const texture=existing ?? textures.createCanvas(TEXTURE,STARFURY_PNG_W,STARFURY_PNG_H);
  if (!texture) return STARFURY_PNG_KEY;
  const ctx=texture.getContext();
  ctx.clearRect(0,0,STARFURY_PNG_W,STARFURY_PNG_H);
  ctx.drawImage(source,0,0);
  const image=ctx.getImageData(0,0,STARFURY_PNG_W,STARFURY_PNG_H);
  applyHullSkin(image,skin);
  ctx.putImageData(image,0,0);
  texture.refresh();
  return TEXTURE;
}

function readSkin(): HullSkin {
  try {
    const saved=JSON.parse(localStorage.getItem(PREFERENCE) ?? 'null');
    return {panels:safeColor(saved?.panels),trim:safeColor(saved?.trim)};
  } catch {
    return {...DEFAULT_HULL_SKIN};
  }
}

/** Hook up optional HTML controls; called by MainScene and disposed on its shutdown. */
export function mountSkinControls(apply: (skin: HullSkin) => void): () => void {
  const panel=document.querySelector<HTMLDetailsElement>('#ship-skin');
  const panels=document.querySelector<HTMLInputElement>('#skin-panels');
  const trim=document.querySelector<HTMLInputElement>('#skin-trim');
  const reset=document.querySelector<HTMLButtonElement>('#skin-reset');
  let skin=readSkin();
  apply(skin);
  if (!panel || !panels || !trim || !reset) return () => {};
  const listeners=new AbortController();
  const options={signal:listeners.signal};

  function updateInputs(): void {
    if (panels) panels.value=skin.panels ?? '#8998a7';
    if (trim) trim.value=skin.trim ?? '#cea35e';
  }
  function change(next: HullSkin): void {
    skin=next;
    apply(skin);
    try { localStorage.setItem(PREFERENCE,JSON.stringify(skin)); } catch {}
  }
  updateInputs();
  panels.addEventListener('change',()=>change({...skin,panels:safeColor(panels.value)}),options);
  trim.addEventListener('change',()=>change({...skin,trim:safeColor(trim.value)}),options);
  reset.addEventListener('click',()=>{change({...DEFAULT_HULL_SKIN});updateInputs();},options);
  for (const event of ['keydown','keyup'] as const) {
    panel.addEventListener(event,e=>{
      // Closing the chooser leaves its summary focused; W/E/arrows should
      // return to the game, while Enter/Space still operate the summary itself.
      if (panel.open || e.key===' ' || e.key==='Enter') e.stopPropagation();
    },options);
  }
  for (const event of ['pointerdown','pointerup']) {
    panel.addEventListener(event,e=>e.stopPropagation(),options);
  }
  return () => listeners.abort();
}
