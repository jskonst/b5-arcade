import { expect, test, type Page } from '@playwright/test';
import { AURORA_SPEC } from '../src/utils/fighterCatalog';

const state = (page: Page) => page.evaluate(() => window.__B5__!.getState());
const visiblePuffs = (page: Page) => page.evaluate(() => {
  const scene = window.__B5__!.scene as unknown as {
    ship: { y: number };
    sideJet: { visible: boolean; y: number; angle: number; texture: { key: string } }[];
  };
  return scene.sideJet.flatMap(jet => jet.visible ? [{
    side: Math.sign(jet.y - scene.ship.y), angle: jet.angle, texture: jet.texture.key,
  }] : []);
});
async function start(page: Page, touch = false) {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(touch ? '?touch=1' : '?touch=0');
  await page.waitForFunction(() => window.__B5__?.getState().frame === 'starfury-live-3d', {}, {timeout:25_000});
  await page.evaluate(() => {
    // Remove random asteroids so these input checks never depend on their spawn timings.
    const scene = window.__B5__!.scene as unknown as { asteroids: { destroy(): void }[] };
    scene.asteroids.forEach(a => a.destroy());
    scene.asteroids.length = 0;
  });
  return errors;
}

async function verifyRoll(page: Page, angle: number, trigger: () => Promise<void>) {
  await trigger();
  await expect.poll(async () => (await state(page)).rolling, { timeout: 5000 }).toBe(true);
  expect((await state(page)).angle).toBeCloseTo(angle, 6);
  await expect.poll(async () => (await state(page)).rolling).toBe(false);
  expect((await state(page)).angle).toBeCloseTo(angle, 6);
}

test('mouse and keyboard roll without yaw; Z/C strafe', async ({ page }) => {
  const errors = await start(page);
  const angle = (await state(page)).angle;
  const canvas = (await page.locator('canvas').boundingBox())!;
  await verifyRoll(page, angle, () => page.mouse.dblclick(canvas.x + canvas.width * .75,
    canvas.y + canvas.height / 2));
  // There is a 920 ms cooldown measured from roll start; let it finish.
  await page.waitForTimeout(1000);
  await verifyRoll(page, angle, async () => {
    await page.keyboard.press('a', { delay: 30 });
    await page.keyboard.press('a', { delay: 30 });
  });
  for (const [key, sign] of [['c', 1], ['z', -1]] as const) {
    await page.evaluate(() => (window.__B5__!.scene as unknown as {ship:{setVelocity(x:number,y:number):void}}).ship.setVelocity(0,0));
    await page.keyboard.down(key);
    try {
      await expect.poll(() => visiblePuffs(page), { intervals: [20, 25, 30] })
        .toEqual([{ side: -sign, angle: -sign * 90, texture: 'strafe-jet' }]);
      await expect.poll(async () => (await state(page)).vy * sign).toBeGreaterThan(15);
      const now = await state(page);
      expect(now.vx).toBeCloseTo(0, 3);
      expect(now.angle).toBeCloseTo(angle, 6);
    } finally { await page.keyboard.up(key); }
    await expect.poll(() => visiblePuffs(page)).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('portrait touch controls work and the opened skin menu clears them', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4173/b5-arcade/', hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 },
  });
  try {
    const page = await context.newPage();
    const errors = await start(page, true);
    const strafe = page.getByRole('button', { name: 'Strafe left' });
    const button = (await strafe.boundingBox())!;
    expect(button.width).toBeGreaterThanOrEqual(44);
    const points = [{ x: button.x + button.width / 2, y: button.y + button.height / 2 }];
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: points });
    try {
      await expect.poll(() => visiblePuffs(page), { intervals: [20, 25, 30] })
        .toEqual([{ side: 1, angle: 90, texture: 'strafe-jet' }]);
      await expect.poll(async () => (await state(page)).vy).toBeLessThan(-15);
      expect((await state(page)).angle).toBeCloseTo(0, 6);
    }
    finally { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
    await verifyRoll(page, 0, () => page.getByRole('button', { name: 'Barrel roll right' }).tap());
    await page.locator('#ship-skin summary').tap();
    const menu = (await page.locator('#ship-skin').boundingBox())!;
    for (const selector of ['.stick-zone', '.roll-port', '.roll-starboard', '.strafe-port', '.strafe-starboard', '.fire-btn']) {
      const control = (await page.locator(selector).boundingBox())!;
      expect(menu.y + menu.height).toBeLessThanOrEqual(control.y);
    }
    await page.locator('#skin-panels').fill('#f5a1b5');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('b5-arcade.skin.v1') ?? '{}').panels)).toBe('#f5a1b5');
    expect(errors).toEqual([]);
  } finally { await context.close(); }
});

test('larger live ship and short yaw plumes preserve drifting velocity', async ({page}) => {
  test.setTimeout(60_000);
  await start(page);
  const snapshot = () => page.evaluate(() => {
    const scene = window.__B5__!.scene as unknown as {
      ship: {displayWidth:number; displayHeight:number; angle:number; body:{velocity:{x:number;y:number}}};
      turnJet:{visible:boolean;angle:number}[];
      sideJet:{visible:boolean}[];
      exhaust:{visible:boolean}[];
    };
    return {
      width:scene.ship.displayWidth,height:scene.ship.displayHeight,angle:scene.ship.angle,
      vx:scene.ship.body.velocity.x,vy:scene.ship.body.velocity.y,
      turning:scene.turnJet.filter(j=>j.visible).map(j=>((j.angle-scene.ship.angle+540)%360)-180),
      strafe:scene.sideJet.some(j=>j.visible),main:scene.exhaust.some(j=>j.visible)
    };
  });
  const initial=await snapshot();
  expect(initial.width).toBeCloseTo(146*AURORA_SPEC.liveDisplayScale!,1);
  expect(initial.height).toBeCloseTo(254*AURORA_SPEC.liveDisplayScale!,1);
  await page.keyboard.down('w');
  try { await expect.poll(async()=> (await snapshot()).vx).toBeGreaterThan(100); }
  finally {await page.keyboard.up('w');}
  // A tap produces the existing small 12-degree nudge, with separate visual plumes.
  await page.keyboard.press('d',{delay:30});
  let turning=await snapshot();
  await expect.poll(async()=> { turning=await snapshot(); return turning.turning.length; }, {intervals:[15,20,25],timeout:5000}).toBe(2);
  expect(turning.angle).toBeCloseTo(12,2);
  expect(turning.turning[0]).toBeCloseTo(0,2);
  expect(Math.abs(turning.turning[1])).toBeCloseTo(180,2);
  expect(turning.vx).toBeGreaterThan(60);
  expect(turning.vy).toBeCloseTo(0,3);
  expect(turning.main).toBe(false);
  expect(turning.strafe).toBe(false);
  await expect.poll(async()=> (await snapshot()).turning.length).toBe(0);
});

test('exhaust anchors stay attached to the live ship after thrust and yaw', async ({page}) => {
  test.setTimeout(60_000);
  await start(page);
  await page.keyboard.down('w');
  try { await expect.poll(async()=> (await state(page)).vx).toBeGreaterThan(180); }
  finally {await page.keyboard.up('w');}
  await page.keyboard.press('d',{delay:30});
  await expect.poll(async()=> (await state(page)).angle).toBeCloseTo(12,1);
  await page.keyboard.down('w');
  try {
    const samples = await page.evaluate(async () => {
      const scene = window.__B5__!.scene as unknown as {
        ship:{x:number;y:number;angle:number;aftBells3d:[number,number][]};
        exhaust:{visible:boolean;x:number;y:number}[];
        events:{on(name:string, cb:()=>void):void; off(name:string, cb:()=>void):void};
      };
      return await new Promise<{error:number;count:number}[]>(resolve=>{
        const values:{error:number;count:number}[]=[];
        const sample=()=>{
          const a=scene.ship.angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
          const bells=scene.ship.aftBells3d;
          const jets=scene.exhaust.filter(j=>j.visible);
          if (!jets.length) return;
          let error=0;
          jets.forEach((jet,i)=>{
            const [x,y]=bells[i];
            error=Math.max(error,Math.hypot(jet.x-(scene.ship.x+c*x-s*y),jet.y-(scene.ship.y+s*x+c*y)));
          });
          values.push({error,count:jets.length});
          if(values.length===12){scene.events.off('postupdate',sample);resolve(values);}
        };
        scene.events.on('postupdate',sample);
      });
    });
    expect(samples).toHaveLength(12);
    expect(samples.every(s=>s.count>=2&&s.error<0.05)).toBe(true);
  } finally {await page.keyboard.up('w');}
});

test('A/D yaw plumes point forward and aft from opposite pods while Z/C stays unchanged', async ({page}) => {
  test.setTimeout(60_000);
  await start(page);
  // The actual 146×254 live texture has front bells near x=104, aft near x=39.
  const snapshot = () => page.evaluate(() => {
    const scene = window.__B5__!.scene as unknown as {
      ship:{x:number;y:number;angle:number;foreBells3d:[number,number][];aftBells3d:[number,number][];enginePodSpan:number;scaleX:number};
      turnJet:{visible:boolean;x:number;y:number;angle:number}[];
      sideJet:{visible:boolean;x:number;y:number;angle:number}[];
    };
    const a=scene.ship.angle*Math.PI/180, c=Math.cos(a), s=Math.sin(a);
    const local=(j:{x:number;y:number;angle:number},index?:number)=>{
      const dx=j.x-scene.ship.x, dy=j.y-scene.ship.y;
      const x=c*dx+s*dy, y=-s*dx+c*dy;
      const bank=index===0?scene.ship.foreBells3d:scene.ship.aftBells3d;
      return {x:x/scene.ship.scaleX+73,y:y/scene.ship.scaleX+127,angle:((j.angle-scene.ship.angle+540)%360)-180,error:Math.min(...bank.map(([bx,by])=>Math.hypot(x-bx,y-by))),span:scene.ship.enginePodSpan,scale:scene.ship.scaleX};
    };
    return {strafe:scene.sideJet.filter(j=>j.visible).map(j=>local(j)),turn:scene.turnJet.filter(j=>j.visible).map(local)};
  });
  const assertLongitudinalPair=(points:{x:number;y:number;angle:number;error:number}[], sign:number)=>{
    const [front, aft]=points;
    expect(front.x).toBeGreaterThan(99);
    expect(front.x).toBeLessThan(112);
    expect(aft.x).toBeGreaterThan(30);
    expect(aft.x).toBeLessThan(50);
    expect(Math.sign(front.y-127)).toBe(sign);
    expect(Math.sign(aft.y-127)).toBe(-sign);
    expect(front.angle).toBeCloseTo(0,5);
    expect(Math.abs(aft.angle)).toBeCloseTo(180,5);
    expect(front.error).toBeLessThan(.05);
    expect(aft.error).toBeLessThan(.05);
  };
  for (const key of ['c','z']) {
    await page.evaluate(()=>(window.__B5__!.scene as unknown as {ship:{setVelocity(x:number,y:number):void}}).ship.setVelocity(0,0));
    await page.keyboard.down(key);
    try {
      let value=await snapshot();
      await expect.poll(async()=>{value=await snapshot();return value.strafe.length;},{intervals:[15,20,25]}).toBe(1);
      const jet=value.strafe[0];
      // Exact coordinates of the accepted PR17 translation effect.
      expect(jet.x).toBeCloseTo(73,5);
      expect(Math.abs(jet.y-127)*jet.scale).toBeCloseTo(jet.span,5);
      expect(Math.sign(jet.y-127)).toBe(key==='c'?-1:1);
    } finally {await page.keyboard.up(key);}
    await expect.poll(async()=> (await snapshot()).strafe.length).toBe(0);
  }
  for (const key of ['d','a']) {
    await page.keyboard.press(key,{delay:30});
    let value=await snapshot();
    await expect.poll(async()=>{value=await snapshot();return value.turn.length;},{intervals:[15,20,25]}).toBe(2);
    assertLongitudinalPair(value.turn,key==='d'?1:-1);
    await expect.poll(async()=> (await snapshot()).turn.length).toBe(0);
  }
});
