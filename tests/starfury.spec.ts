import { expect, test, type Page } from '@playwright/test';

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
  await page.waitForFunction(() => window.__B5__?.getState().frame === 'starfury-painted');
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
