import {expect, test, type Page} from '@playwright/test';

const PREF='b5-arcade.skin.v1';
async function ready(page:Page){
  await page.waitForFunction(()=>window.__B5__?.getState().frame==='starfury-live-3d',{}, {timeout:25_000});
  await page.evaluate(()=>{
    const scene=window.__B5__!.scene as unknown as {asteroids:{destroy():void}[]};
    scene.asteroids.forEach(a=>a.destroy());scene.asteroids.length=0;
  });
}
const shipTexture=(page:Page)=>page.evaluate(()=>{
  const c=window.__B5__!.scene.textures.get('starfury-live-3d').getSourceImage() as HTMLCanvasElement;
  return {image:c.toDataURL(),rgba:Array.from(c.getContext('2d')!.getImageData(0,0,c.width,c.height).data),w:c.width,h:c.height};
});
test('3D patch changes deck pixels, persists, resets, preserves old trim and 2D fallback',async({page})=>{
  test.setTimeout(60_000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  // Existing browsers only had panels and trim, no patch field.
  await page.addInitScript(key=>{
    if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({panels:null,trim:'#123456'}));
  },PREF);
  await page.goto('?mode=patrol&touch=0');await ready(page);
  await page.locator('#ship-skin summary').click();
  await expect(page.locator('#skin-trim')).toBeHidden();
  await expect(page.locator('#skin-patch')).toBeVisible();
  await expect(page.locator('#skin-patch')).toHaveValue('ivanova');
  const poses:string[]=[];
  const snapshots:Awaited<ReturnType<typeof shipTexture>>[]=[];
  for(const badge of ['ivanova','garibaldi','sheridan','none']){
    await page.locator('#skin-patch').selectOption(badge);
    const frame=await shipTexture(page);
    poses.push(frame.image);snapshots.push(frame);
    expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).trim,PREF)).toBe('#123456');
  }
  expect(new Set(poses).size).toBe(4);
  const plain=snapshots[3];
  // Verify projection is confined to the dorsal deck and cannot change the
  // silhouette, engine pixels, cockpit or the actual ship footprint.
  for(const badge of snapshots.slice(0,3)){
    let changed=0, outside=0, alphaChanged=0;
    for(let i=0;i<badge.rgba.length;i+=4){
      if(badge.rgba[i+3]!==plain.rgba[i+3])alphaChanged++;
      if(badge.rgba.slice(i,i+3).some((v,j)=>v!==plain.rgba[i+j])){
        changed++;
        const x=(i/4)%plain.w,y=Math.floor(i/4/plain.w);
        if(x<68||x>113||y<95||y>160)outside++;
      }
    }
    expect(changed).toBeGreaterThan(100);
    expect(outside).toBe(0);
    expect(alphaChanged).toBeLessThan(3);
  }
  await page.locator('#skin-patch').selectOption('garibaldi');
  const saved=(await shipTexture(page)).image;
  await page.reload();await ready(page);
  expect((await shipTexture(page)).image).toBe(saved);
  await page.locator('#ship-skin summary').click();
  await expect(page.locator('#skin-patch')).toHaveValue('garibaldi');
  // Simulate 3D asset failure: old trim is shown and patch hidden,
  // while selection persists for the next successful 3D load.
  await page.route('**/starfury-ivanova-web.glb',route=>route.abort());
  await page.reload();
  await page.locator('#ship-skin summary').click();
  await expect(page.locator('#skin-trim')).toBeVisible({timeout:10_000});
  await expect(page.locator('#skin-trim')).toHaveValue('#123456');
  await expect(page.locator('#skin-patch')).toBeHidden();
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).patch,PREF)).toBe('garibaldi');
  await page.locator('#skin-trim').fill('#a1b2c3');
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!).trim,PREF)).toBe('#a1b2c3');
  await page.unroute('**/starfury-ivanova-web.glb');
  await page.reload();await ready(page);
  await page.locator('#ship-skin summary').click();
  await expect(page.locator('#skin-patch')).toHaveValue('garibaldi');
  await expect(page.locator('#skin-trim')).toBeHidden();
  await page.locator('#skin-reset').click();
  await expect(page.locator('#skin-patch')).toHaveValue('ivanova');
  expect(await page.evaluate(key=>JSON.parse(localStorage.getItem(key)!),PREF)).toEqual({panels:null,trim:null,patch:'ivanova'});
  expect((await shipTexture(page)).image).toBe(poses[0]);
  expect(errors).toEqual([]);
});

test('mobile patch selector fits above flight controls and selection changes the rendered ship',async({browser})=>{
  test.setTimeout(60_000);
  const context=await browser.newContext({baseURL:'http://127.0.0.1:4173/b5-arcade/',hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try{
    const page=await context.newPage();await page.goto('?mode=patrol&touch=1');await ready(page);
    await page.locator('#ship-skin summary').tap();
    const menu=(await page.locator('#ship-skin').boundingBox())!;
    expect(menu.x).toBeGreaterThanOrEqual(0);
    expect(menu.x+menu.width).toBeLessThanOrEqual(390);
    for(const selector of ['.stick-zone','.roll-port','.roll-starboard','.strafe-port','.strafe-starboard','.fire-btn']){
      const box=(await page.locator(selector).boundingBox())!;
      expect(menu.y+menu.height).toBeLessThanOrEqual(box.y);
    }
    const before=(await shipTexture(page)).image;
    await page.locator('#skin-patch').selectOption('sheridan');
    expect((await shipTexture(page)).image).not.toBe(before);
    await expect(page.locator('#skin-trim')).toBeHidden();
  }finally{await context.close();}
});
