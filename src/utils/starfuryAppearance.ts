/** Appearance preferences and controls; independent of either renderer. */
export const SHIP_PATCHES = ['ivanova', 'garibaldi', 'sheridan', 'none'] as const;
export type ShipPatch = typeof SHIP_PATCHES[number];
export type HullSkin = { panels: string | null; trim: string | null; patch: ShipPatch };
export type AppearanceRenderer = 'loading' | '3d' | '2d';

const PREFERENCE = 'b5-arcade.skin.v1';
export const DEFAULT_HULL_SKIN: HullSkin = { panels: null, trim: null, patch: 'ivanova' };
const safeColor = (value: unknown) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : null;
const safePatch = (value: unknown): ShipPatch =>
  SHIP_PATCHES.find(option => option === value) ?? DEFAULT_HULL_SKIN.patch;

export function readSkin(): HullSkin {
  try {
    const saved=JSON.parse(localStorage.getItem(PREFERENCE) ?? 'null');
    return {panels:safeColor(saved?.panels),trim:safeColor(saved?.trim),patch:safePatch(saved?.patch)};
  } catch {
    return {...DEFAULT_HULL_SKIN};
  }
}

/** Trim is used by the legacy sprite only. A 3D patch never pretends to
 * change the baked fallback art. Keep both choices when switching renderers. */
export function mountSkinControls(apply: (skin: HullSkin) => void, skinAvailable = true) {
  const panel=document.querySelector<HTMLDetailsElement>('#ship-skin');
  const panels=document.querySelector<HTMLInputElement>('#skin-panels');
  const trim=document.querySelector<HTMLInputElement>('#skin-trim');
  const trimRow=document.querySelector<HTMLLabelElement>('#skin-trim-row');
  const patch=document.querySelector<HTMLSelectElement>('#skin-patch');
  const patchRow=document.querySelector<HTMLLabelElement>('#skin-patch-row');
  const fallbackNote=document.querySelector<HTMLElement>('#skin-fallback-note');
  const reset=document.querySelector<HTMLButtonElement>('#skin-reset');
  const listeners=new AbortController();
  const options={signal:listeners.signal};
  let skin=readSkin();
  function setRenderer(renderer: AppearanceRenderer): void {
    if (!skinAvailable) {
      if (panels?.parentElement) panels.parentElement.hidden = true;
      if (trimRow) trimRow.hidden = true;
      if (patchRow) patchRow.hidden = true;
      if (fallbackNote) fallbackNote.hidden = true;
      if (reset) reset.hidden = true;
      return;
    }
    if (trimRow) trimRow.hidden=renderer !== '2d';
    if (trim) trim.disabled=renderer !== '2d';
    if (patchRow) patchRow.hidden=renderer === '2d';
    if (patch) patch.disabled=renderer === '2d';
    if (fallbackNote) fallbackNote.hidden=renderer !== '2d';
  }
  function updateInputs(): void {
    if (panels) panels.value=skin.panels ?? '#8998a7';
    if (trim) trim.value=skin.trim ?? '#cea35e';
    if (patch) patch.value=skin.patch;
  }
  function change(next: HullSkin): void {
    skin=next;
    apply(skin);
    try { localStorage.setItem(PREFERENCE,JSON.stringify(skin)); } catch {}
  }
  setRenderer('loading');
  updateInputs();
  apply(skin);
  panels?.addEventListener('change',()=>change({...skin,panels:safeColor(panels.value)}),options);
  trim?.addEventListener('change',()=>change({...skin,trim:safeColor(trim.value)}),options);
  patch?.addEventListener('change',()=>change({...skin,patch:safePatch(patch.value)}),options);
  reset?.addEventListener('click',()=>{change({...DEFAULT_HULL_SKIN});updateInputs();},options);
  for (const event of ['keydown','keyup'] as const) {
    panel?.addEventListener(event,e=>{
      // Closing the chooser leaves its summary focused; W/E/arrows should
      // return to the game, while Enter/Space still operate the summary itself.
      if (panel.open || e.key===' ' || e.key==='Enter') e.stopPropagation();
    },options);
  }
  for (const event of ['pointerdown','pointerup']) {
    panel?.addEventListener(event,e=>e.stopPropagation(),options);
  }
  return {setRenderer, dispose:()=>listeners.abort()};
}
