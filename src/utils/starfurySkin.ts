import Phaser from 'phaser';
import { STARFURY_PNG_H, STARFURY_PNG_KEY, STARFURY_PNG_W } from './starfuryModel';

export type HullSkin = { panels: string | null; trim: string | null };
type Point = [number, number];
type RGB = [number, number, number];

const TEXTURE = 'starfury-painted';
export const IVANOVA_TEXTURE_KEY = 'starfury-ivanova';
const PREFERENCE = 'b5-arcade.skin.v1';
export const DEFAULT_HULL_SKIN: HullSkin = { panels: null, trim: null };
const COLOR = /^#[0-9a-f]{6}$/i;

// All coordinates are sampled inside the original 146x254 PNG, nose to the right.
// Fold y for the wing pair while leaving the four outboard engine housings untouched.
const WING: Point[] = [[69,48],[99,48],[116,72],[133,97],[114,105],[89,91],[74,71]];
const TRIM: Point[] = [[81,61],[105,59],[111,68],[85,70]];
// Paint only the inboard part of each rendered wing. Keep the nose,
// engines, central insignia and the small squadron decal unmodified.
const IVANOVA_WING: Point[] = [[59,49],[83,49],[106,91],[74,94],[64,84],[66,75]];
const IVANOVA_TRIM: Point[] = [[85,48],[99,48],[114,92],[106,91]];
// The stock PNG ends at a straight cut through the forward deck. Rebuild the
// missing nose from the top view; keep the four large window facets for other views.
const RESTORED_WIDTH = 170;

function drawNose(ctx: CanvasRenderingContext2D): void {
  function shape(points: Point[], fill: string | CanvasGradient, edge?: string, width = 1): void {
    ctx.beginPath();
    points.forEach(([x,y],i) => i ? ctx.lineTo(x,y) : ctx.moveTo(x,y));
    ctx.closePath();
    ctx.fillStyle=fill;
    ctx.fill();
    if (edge) {
      ctx.lineWidth=width;
      ctx.lineJoin='round';
      ctx.strokeStyle=edge;
      ctx.stroke();
    }
  }

  const deck=ctx.createLinearGradient(0,97,0,149);
  deck.addColorStop(0,'#766e66');
  deck.addColorStop(.24,'#aaa9a4');
  deck.addColorStop(.52,'#c7c9c3');
  deck.addColorStop(.76,'#a8a6a2');
  deck.addColorStop(1,'#716960');
  shape([[142,96],[146,98],[153,104],[159,110],[159,136],[153,142],[146,148],[142,149]],deck);
  shape([[143,105],[151,108],[150,111],[144,111]],'#787b7c');
  shape([[143,141],[151,138],[150,135],[144,135]],'#787b7c');
  // Narrow dark posts flank the windscreen, as on the overhead silhouette.
  shape([[149,108],[167,108],[169,110],[168,113],[148,113]],'#464b53','#313741');
  shape([[149,138],[167,138],[169,136],[168,133],[148,133]],'#464b53','#313741');
  shape([[146,113],[153,113],[164,114],[168,118],[168,128],[164,132],
    [153,133],[146,133]],'#cbd0d0','#535961',1.25);
  shape([[152,115],[163,117],[165,119],[165,127],[163,129],[152,131]],'#253746');
  shape([[153,116],[162,118],[164,119.5],[153,119]],'#7798aa');
  shape([[153,128],[162,126.5],[164,127],[162,128.5],[153,130]],'#405866');
}

function inside(x: number, y: number, points: Point[]): boolean {
  let yes = false;
  for (let i=0, j=points.length-1; i<points.length; j=i++) {
    const [ax,ay]=points[i], [bx,by]=points[j];
    if ((ay>y)!==(by>y) && x<(bx-ax)*(y-ay)/(by-ay)+ax) yes=!yes;
  }
  return yes;
}

const safeColor = (value: unknown) => typeof value === 'string' && COLOR.test(value) ? value : null;
export function rgb(value: string | null): RGB | null {
  const clean=safeColor(value);
  return clean ? [1,3,5].map(i=>Number.parseInt(clean.slice(i,i+2),16)) as RGB : null;
}

function tinted(color: RGB, light: number): RGB {
  const shade=.3+.85*light;
  return color.map(channel=>Math.min(255,channel*shade+light*25)) as RGB;
}

/** Preserve every alpha pixel and paint only the masked areas; source asset is left intact. */
export function applyHullSkin(data: ImageData, skin: HullSkin, ivanova = false): void {
  if (data.width!==STARFURY_PNG_W || data.height!==STARFURY_PNG_H) return;
  const pixels=data.data;
  const panels=rgb(skin.panels), trim=rgb(skin.trim);
  const wing=ivanova ? IVANOVA_WING : WING;
  const stripe=ivanova ? IVANOVA_TRIM : TRIM;
  for (let y=0;y<data.height;y++) for (let x=0;x<data.width;x++) {
    const at=(y*data.width+x)*4;
    if (!pixels[at+3]) continue;
    const px=x+.5, py=y+.5;
    const sy=Math.min(py,data.height-py);
    const light=(.2126*pixels[at]+.7152*pixels[at+1]+.0722*pixels[at+2])/255;
    let paint: RGB|null=null;
    const warmBadge = x>=102 && y>=95 && y<=157 &&
      pixels[at]>100 && pixels[at]>pixels[at+1]*1.1 && pixels[at]>pixels[at+2]*1.3;
    const squadronDecal=ivanova && y>=170 && y<=185 && x>=74 && x<=90 &&
      Math.max(pixels[at],pixels[at+1],pixels[at+2])-Math.min(pixels[at],pixels[at+1],pixels[at+2])>30;
    if (warmBadge || squadronDecal) continue;
    if (inside(px,sy,stripe)) {
      if (trim) paint=tinted(trim,light);
    } else if (panels && inside(px,sy,wing)) {
      paint=tinted(panels,light);
    }
    if (paint) [pixels[at],pixels[at+1],pixels[at+2]]=paint;
  }
}

export function hasIvanovaSkin(textures: Phaser.Textures.TextureManager): boolean {
  return new URLSearchParams(window.location.search).get('ship')!=='classic' && textures.exists(IVANOVA_TEXTURE_KEY);
}

export function paintStarfury(textures: Phaser.Textures.TextureManager, skin: HullSkin): string {
  const ivanova=hasIvanovaSkin(textures);
  const sourceKey=ivanova ? IVANOVA_TEXTURE_KEY : STARFURY_PNG_KEY;
  const source=textures.get(sourceKey).getSourceImage();
  if (!(source instanceof HTMLImageElement) || source.naturalWidth!==STARFURY_PNG_W ||
      source.naturalHeight!==STARFURY_PNG_H) return STARFURY_PNG_KEY;
  const existing=textures.exists(TEXTURE) ? textures.get(TEXTURE) as Phaser.Textures.CanvasTexture : null;
  const texture=existing ?? textures.createCanvas(TEXTURE,STARFURY_PNG_W,STARFURY_PNG_H);
  if (!texture) return STARFURY_PNG_KEY;
  if (ivanova) {
    const ctx=texture.getContext();
    ctx.clearRect(0,0,STARFURY_PNG_W,STARFURY_PNG_H);
    ctx.drawImage(source,0,0);
    if (skin.panels || skin.trim) {
      const image=ctx.getImageData(0,0,STARFURY_PNG_W,STARFURY_PNG_H);
      applyHullSkin(image,skin,true);
      ctx.putImageData(image,0,0);
    }
    texture.refresh();
    return TEXTURE;
  }
  // Paint skins on the original registration first, then composite the same
  // nose for every skin. Keep the texture/hitbox dimensions and wingspan unchanged.
  const restored=document.createElement('canvas');
  restored.width=RESTORED_WIDTH;
  restored.height=STARFURY_PNG_H;
  const composite=restored.getContext('2d',{willReadFrequently:true});
  if (!composite) return STARFURY_PNG_KEY;
  composite.drawImage(source,0,0);
  const image=composite.getImageData(0,0,STARFURY_PNG_W,STARFURY_PNG_H);
  applyHullSkin(image,skin);
  composite.putImageData(image,0,0);
  const nose=document.createElement('canvas');
  nose.width=restored.width;
  nose.height=restored.height;
  const noseCtx=nose.getContext('2d');
  if (noseCtx) {
    drawNose(noseCtx);
    composite.globalCompositeOperation='destination-over';
    composite.drawImage(nose,0,0);
  }
  const ctx=texture.getContext();
  ctx.clearRect(0,0,STARFURY_PNG_W,STARFURY_PNG_H);
  ctx.drawImage(restored,0,0,STARFURY_PNG_W,STARFURY_PNG_H);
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
