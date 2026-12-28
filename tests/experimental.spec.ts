import { expect, test, type Page } from '@playwright/test';

const state = (page: Page) => page.evaluate(() => window.__B5__!.getState());
async function clearAsteroids(page: Page) {
  await page.evaluate(() => {
    const scene = window.__B5__!.scene as unknown as {asteroids: {destroy(): void}[]};
    scene.asteroids.forEach(a => a.destroy());
    scene.asteroids.length = 0;
  });
}

test('live mesh rolls smoothly with the same 2D hitbox and fallback', async ({page}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('?touch=0');
  await page.waitForFunction(() => window.__B5__?.getState().frame === 'starfury-live-3d', {}, {timeout: 25_000});
  await clearAsteroids(page);
  const readTexture = () => page.evaluate(() => {
    const c = window.__B5__!.scene.textures.get('starfury-live-3d').getSourceImage() as HTMLCanvasElement;
    const ctx = c.getContext('2d')!;
    const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
    let opaque = 0;
    for (let i=3;i<rgba.length;i+=4) if (rgba[i]) opaque++;
    return {image: c.toDataURL(), opaque};
  });
  const a = await state(page);
  const level = await readTexture();
  expect(level.opaque).toBeGreaterThan(3000);
  await page.keyboard.down('q');
  try { await page.waitForFunction(() => window.__B5__?.getState().rolling, {}, {timeout: 10_000}); }
  finally { await page.keyboard.up('q'); }
  await page.waitForFunction(() => window.__B5__!.getState().rollProgress > 0.13);
  const turning = await readTexture();
  expect(turning.image).not.toBe(level.image);
  expect(turning.opaque).toBeGreaterThan(1000);
  expect((await state(page)).angle).toBeCloseTo(a.angle, 5);
  await expect.poll(async () => (await state(page)).rolling, {timeout: 10_000}).toBe(false);
  expect((await state(page)).frame).toBe('starfury-live-3d');
  expect((await state(page)).bodyX).toBeCloseTo(a.bodyX, 2);
  expect((await state(page)).bodyY).toBeCloseTo(a.bodyY, 2);
  expect((await readTexture()).image).toBe(level.image);
  await page.locator('#ship-skin summary').click();
  await page.locator('#skin-panels').fill('#b04040');
  await expect.poll(async () => (await readTexture()).image).not.toBe(level.image);
  expect(errors).toEqual([]);

  // A missing model must never break regular flight.
  await page.route('**/starfury-ivanova-web.glb', route => route.abort());
  await page.reload();
  await page.waitForFunction(() => window.__B5__?.getState().frame === 'starfury-painted');
  await clearAsteroids(page);
  await page.keyboard.down('q');
  try { await page.waitForFunction(() => window.__B5__?.getState().rolling, {}, {timeout: 10_000}); }
  finally { await page.keyboard.up('q'); }
  expect(errors).toEqual([]);
});

test('vector touch stick is fixed even for old classic links', async ({browser}) => {
  test.setTimeout(60_000);
  const ctx=await browser.newContext({baseURL:'http://127.0.0.1:4173/b5-arcade/',hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try {
    const p=await ctx.newPage();
    await p.goto('?mode=patrol&pilot=classic&ship=sprite&touch=1');
    await p.waitForFunction(()=>window.__B5__?.getState().frame==='starfury-live-3d', {}, {timeout:25_000});
    await p.waitForFunction(()=>window.__B5__?.getState().mode==='patrol');
    await clearAsteroids(p);
    const c=await ctx.newCDPSession(p);
    const stick=(await p.locator('.stick-base').boundingBox())!;
    const points=[{x:stick.x+stick.width/2,y:stick.y+8}];
    await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
    try {
      // Vector-stick yaw (up from the initial right-facing heading) uses the
      // same opposing longitudinal plumes as A/D, with the opposite banks.
      await expect.poll(() => p.evaluate(() => {
        const scene = window.__B5__!.scene as unknown as {
          ship:{x:number;y:number;angle:number};shipEffects:{turnJet:{visible:boolean;x:number;y:number;angle:number}[]};
        };
        const a=scene.ship.angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
        return scene.shipEffects.turnJet.filter(j=>j.visible).map(j=>({
          bank:Math.sign(-s*(j.x-scene.ship.x)+c*(j.y-scene.ship.y)),
          direction:Math.round(Math.cos((j.angle-scene.ship.angle)*Math.PI/180))
        }));
      }), {intervals:[15,20,30]}).toEqual([{bank:-1,direction:1},{bank:1,direction:-1}]);
      await expect.poll(async()=> (await state(p)).vy,{timeout:10_000}).toBeLessThan(-25);
      const s=await state(p);
      expect(Math.abs(s.angle+90)).toBeLessThan(12);
      expect(Math.abs(s.vx)).toBeLessThan(Math.abs(s.vy)*0.25);
    } finally {await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
    await p.getByRole('button',{name:'Barrel roll right'}).tap();
    await expect.poll(async()=> (await state(p)).rolling).toBe(true);
    await expect.poll(async()=> (await state(p)).rolling).toBe(false);
    await p.locator('#ship-skin summary').tap();
    await expect(p.getByRole('link',{name:'Classic stick'})).toHaveCount(0);
    await expect(p.getByRole('link',{name:'Sprite'})).toHaveCount(0);
    await expect(p.getByRole('slider',{name:/Point in the direction/})).toBeVisible();
  } finally {await ctx.close();}
});
