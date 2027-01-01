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
    // Observe the straight-flight state explicitly; steering now lights just one bank.
    r.setRotation(Math.atan2(s.ship.y-r.y,s.ship.x-r.x));r.fly(s.time.now,0,s.ship.x,s.ship.y);r.syncDrives(s.time.now);
    return {image:r.texture.key, drives:r.drives.map((d:any)=>({visible:d.visible,x:d.x,y:d.y})), x:r.x,y:r.y,shot:shot.texture.key};
  });
  expect(appearance.image).toBe('raider-zephyr-top');
  expect(appearance.shot).toBe('raider-pulse');
  expect(appearance.drives.every((d:any)=>d.visible && Math.hypot(d.x-appearance.x,d.y-appearance.y)>30)).toBe(true);
  // A real overlapping hostile pulse damages hull without respawning.
  await page.evaluate(() => {
    const s = window.__B5__!.scene as any;
    s.invulnUntil = 0;
    s.raiderPulses[0].body.reset(s.ship.x, s.ship.y);
  });
  await expect.poll(async () => (await state(page)).hull).toBe(5);
  expect((await state(page)).lives).toBe(3);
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
    expect(requests.some(r=>r.endsWith('raider-zephyr-top.png'))).toBe(true);
    expect(requests.filter(r=>/^https?:/.test(r)).every(r=>r.startsWith('http://127.0.0.1:4173/'))).toBe(true);
    await expect(p.locator('.stick-zone')).toBeVisible();
    await expect(p.getByRole('button',{name:'Fire'})).toBeVisible();
    expect(await p.evaluate(()=> (window.__B5__!.scene as any).raiders[0].displayWidth)).toBeGreaterThan(160);
    expect(errors).toEqual([]);
    await p.screenshot({path:'test-results/raider-mobile.png'});
  } finally { await c.close(); }
});


test('common ship scale and exact 4 vs 6 collision damage', async ({page}) => {
  test.setTimeout(60_000);
  await start(page);
  await page.waitForFunction(()=>window.__B5__!.getState().frame==='starfury-live-3d');
  const scale = await page.evaluate(() => {
    const s = window.__B5__!.scene as any;
    function alphaSize(sprite:any) {
      const im=sprite.texture.getSourceImage(), canvas=document.createElement('canvas');
      canvas.width=im.width;canvas.height=im.height;
      const ctx=canvas.getContext('2d')!;ctx.drawImage(im,0,0);
      const data=ctx.getImageData(0,0,im.width,im.height).data;
      let minX=im.width,maxX=0,minY=im.height,maxY=0;
      for(let y=0;y<im.height;y++)for(let x=0;x<im.width;x++)if(data[(y*im.width+x)*4+3]>16){
        minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
      }
      return {length:(maxX-minX+1)*sprite.scaleX,span:(maxY-minY+1)*sprite.scaleY};
    }
    const r=s.raiders[0];
    const ship=alphaSize(s.ship),raider=alphaSize(r);
    r.setRotation(0);
    const wing = r.overlapsHull(r.x-30,r.y+60,1);
    const empty = r.overlapsHull(r.x+60,r.y+60,1);
    for(const a of s.asteroids)a.destroy();s.asteroids.length=0;
    for(const pulse of s.raiderPulses)pulse.destroy();s.raiderPulses.length=0;
    s.ship.body.reset(640,360);s.ship.angle=0;s.ship.setVelocity(0,0);s.invulnUntil=0;
    r.body.reset(940,360);r.setRotation(Math.PI);r.setVelocity(0,0);
    const fly = r.fly.bind(r);r.fly=()=>null;
    s.testPulse=()=>{
      r.nextPulse=s.time.now;
      const shot=fly(s.time.now,0,s.ship.x,s.ship.y);
      if(!shot)throw Error('pulse not created');
      s.raiderPulses.push(shot);shot.body.reset(s.ship.x,s.ship.y);shot.setVelocity(0,0);
      r.setVelocity(0,0);
    };
    return {ship,raider,wing,empty};
  });
  expect(scale.raider.span/scale.ship.span).toBeCloseTo(34.7/17.87,1);
  expect(scale.raider.length/scale.ship.length).toBeCloseTo(16/9.56,1);
  expect(scale.wing).toBe(true);
  expect(scale.empty).toBe(false);
  for(let i=1;i<=6;i++){
    await page.evaluate(()=> (window.__B5__!.scene as any).testPulse());
    await expect.poll(async()=> (await state(page)).hull).toBe(i===6?6:6-i);
    expect((await state(page)).lives).toBe(i===6?2:3);
  }
  expect((await state(page)).raiderHulls).toEqual([4]);
  for(let i=1;i<=4;i++){
    await page.evaluate(() => {
      const s=window.__B5__!.scene as any,r=s.raiders[0];
      s.lastShot=0;s.shoot(s.time.now+1000);
      const b=s.bullets.pop(),other=s.bullets.pop();other.destroy();
      s.bullets.push(b);b.body.reset(r.x,r.y);b.setVelocity(0,0);
    });
    if(i===4) {
      await expect.poll(async()=> (await state(page)).raiders).toBe(0);
      expect((await state(page)).score).toBe(200);
    } else {
      await expect.poll(async()=> (await state(page)).raiderHulls).toEqual([4-i]);
      expect((await state(page)).score).toBe(0);
    }
  }
});

test('gold pulses alternate between the two pictured wing protrusions at rotated headings', async ({page}) => {
  await start(page);
  await page.waitForFunction(() => window.__B5__!.getState().frame==='starfury-live-3d');
  const positions = await page.evaluate(() => {
    const s = window.__B5__!.scene as any, r = s.raiders[0];
    r.body.reset(940,360); r.setRotation(Math.PI / 2); r.nextGun=0;
    return [0,1].map(() => {
      r.nextPulse=s.time.now;
      const p=r.fly(s.time.now,0,r.x,r.y+300);
      if (!p) throw Error('pulse not created');
      const dx=p.x-r.x,dy=p.y-r.y;
      const result={u:dy/r.scaleX+128,v:-dx/r.scaleY+128,key:p.texture.key};
      p.destroy(); return result;
    });
  });
  for (const p of positions) expect(p.u).toBeCloseTo(143,5);
  expect(positions[0].v).toBeCloseTo(85,5); expect(positions[1].v).toBeCloseTo(170,5);
  expect(positions.every(p=>p.key==='raider-pulse')).toBe(true);
});
