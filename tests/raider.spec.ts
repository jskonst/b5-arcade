import {expect, test, type Page} from '@playwright/test';

const state = (page: Page) => page.evaluate(() => window.__B5__!.getState());
async function start(page: Page, query='?touch=0&encounter=raiders') {
  await page.goto(query);
  await page.waitForFunction(() => window.__B5__?.getState().raiders === 1);
}
test('raider appears at level 2, first wave is unchanged', async ({page}) => {
  await page.goto('?touch=0');
  await page.waitForFunction(() => window.__B5__?.getState().sector === 1);
  expect((await state(page)).raiders).toBe(0);
  await page.evaluate(() => (window.__B5__!.scene as any).spawnLevel(2));
  expect((await state(page)).raiders).toBe(1);
});

test('gold pulse, slow turn, physical projectile collision and wave progression', async ({page}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await start(page);
  // Preserve actual image, physics, collision handlers and pulse emission.
  await page.evaluate(() => {
    const s = window.__B5__!.scene as any;
    for (const a of s.asteroids) a.destroy();
    s.asteroids.length = 0;
    s.ship.body.reset(640, 360); s.ship.angle=0; s.ship.setVelocity(0,0);
    const r=s.raiders[0]; r.body.reset(940,360); r.setRotation(0);
    // Turn the pilot away from the original nose direction to test the cap directly.
    r.fly(s.time.now,100,640,360);
    if (Math.abs(r.angle) > 8.1) throw Error('Raider yaw snapping');
    r.setRotation(Math.PI); r.nextPulse=s.time.now;
  });
  await expect.poll(async () => (await state(page)).raiderPulses, {timeout: 10000}).toBeGreaterThan(0);
  const appearance = await page.evaluate(() => {
    const s=window.__B5__!.scene as any, r=s.raiders[0], shot=s.raiderPulses[0];
    return {image:r.texture.key, drives:r.drives.map((d:any)=>({visible:d.visible,x:d.x,y:d.y})), x:r.x,y:r.y,shot:shot.texture.key};
  });
  expect(appearance.image).toBe('raider-delta-top');
  expect(appearance.shot).toBe('raider-pulse');
  expect(appearance.drives.every((d:any)=>d.visible && Math.hypot(d.x-appearance.x,d.y-appearance.y)>40)).toBe(true);
  // A real overlapping hostile pulse removes one life outside the respawn shield.
  await page.evaluate(() => {
    const s = window.__B5__!.scene as any;
    s.invulnUntil = 0;
    s.raiderPulses[0].body.reset(s.ship.x, s.ship.y);
  });
  await expect.poll(async () => (await state(page)).lives).toBe(2);
  // Remove unrelated danger, then aim actual normal pilot fire at the raider.
  await page.evaluate(() => {
    const s=window.__B5__!.scene as any;
    for (const p of s.raiderPulses) p.destroy();s.raiderPulses.length=0;
    const r=s.raiders[0];r.body.reset(850,360);r.setVelocity(0,0);r.fly=()=>null;
    s.ship.body.reset(640,360);s.ship.angle=0;s.ship.setVelocity(0,0);
  });
  await page.keyboard.down('Space');
  try {
    await expect.poll(async () => (await state(page)).score, {timeout: 10000}).toBe(200);
  } finally { await page.keyboard.up('Space'); }
  expect((await state(page)).raiders).toBe(0);
  await expect.poll(async () => (await state(page)).sector, {timeout: 10000}).toBe(2);
  // A remaining player pulse may legitimately hit an asteroid in the new wave.
  // The exact single-raider award is already verified before the transition.
  expect((await state(page)).score).toBeGreaterThanOrEqual(200);
  expect((await state(page)).raiders).toBe(1);
  await page.evaluate(() => window.__B5__!.scene.scene.restart());
  await expect.poll(async () => (await state(page)).sector).toBe(1);
  expect((await state(page)).score).toBe(0);
  expect((await state(page)).raiders).toBe(1);
  expect(errors).toEqual([]);
});

test('portrait mobile raider encounter is rendered without loading an external asset', async ({browser}) => {
  const c=await browser.newContext({baseURL:'http://127.0.0.1:4173/b5-arcade/',hasTouch:true,isMobile:true,viewport:{width:390,height:844}});
  try {
    const p=await c.newPage();const errors:string[]=[];
    const requests:string[]=[];p.on('request',r=>requests.push(r.url()));p.on('pageerror',e=>errors.push(e.message));
    await start(p,'?touch=1&encounter=raiders');
    expect(requests.some(r=>r.endsWith('raider-delta-top.png'))).toBe(true);
    expect(requests.filter(r=>/^https?:/.test(r)).every(r=>r.startsWith('http://127.0.0.1:4173/'))).toBe(true);
    await expect(p.locator('.stick-zone')).toBeVisible();
    await expect(p.getByRole('button',{name:'Fire'})).toBeVisible();
    expect(await p.evaluate(()=> (window.__B5__!.scene as any).raiders[0].displayWidth)).toBeGreaterThan(90);
    expect(errors).toEqual([]);
    await p.screenshot({path:'test-results/raider-mobile.png'});
  } finally { await c.close(); }
});
