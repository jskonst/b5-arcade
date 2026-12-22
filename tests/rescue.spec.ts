import { expect, test, type Page } from '@playwright/test';

const state = (page: Page) => page.evaluate(() => window.__B5__!.getState());

async function place(page: Page, dx: number, speed = 0) {
  await page.evaluate(({dx, speed}) => {
    const b5 = window.__B5__!;
    const pod = b5.getState().rescue!;
    const scene = b5.scene as unknown as {
      ship: {body: {reset(x: number, y: number): void; setVelocity(x: number, y: number): void}};
      asteroids: {destroy(): void}[];
    };
    scene.asteroids.forEach(a => a.destroy());
    scene.asteroids.length = 0;
    scene.ship.body.reset(pod.x + dx, pod.y);
    scene.ship.body.setVelocity(speed, 0);
  }, {dx, speed});
}

test('rescue requires slow uninterrupted approach and pays once; new wave preserves score', async ({page}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('?touch=0');
  await page.waitForFunction(() => window.__B5__?.getState().rescue?.status === 'approach');
  expect((await state(page)).rescued).toBe(0);
  await place(page, -15, 180);
  await expect.poll(async () => (await state(page)).rescue?.status).toBe('slow');
  expect((await state(page)).rescue?.progress).toBe(0);
  await place(page, 0);
  await expect.poll(async () => (await state(page)).rescue?.progress).toBeGreaterThan(0.10);
  await place(page, 85);
  await expect.poll(async () => (await state(page)).rescue?.progress).toBe(0);
  await place(page, 0);
  // Slow software-rendered CI can take longer to accrue 1.2 s of simulation time.
  await expect.poll(async () => (await state(page)).rescue?.status, {timeout: 15_000}).toBe('rescued');
  expect((await state(page)).score).toBe(300);
  expect((await state(page)).rescued).toBe(1);
  await page.waitForTimeout(1400);
  expect((await state(page)).score).toBe(300);
  await page.evaluate(() => {
    const scene = window.__B5__!.scene as unknown as {spawnLevel(n: number): void};
    scene.spawnLevel(2);
  });
  await expect.poll(async () => (await state(page)).rescue?.status).toBe('approach');
  expect((await state(page)).rescued).toBe(1);
  expect((await state(page)).score).toBe(300);
  await page.evaluate(() => window.__B5__!.scene.scene.restart());
  await expect.poll(async () => (await state(page)).rescued).toBe(0);
  expect((await state(page)).score).toBe(0);
  expect(errors).toEqual([]);
});

test('portrait rescue status remains readable above touch controls', async ({ browser }) => {
  const context = await browser.newContext({
    baseURL: 'http://127.0.0.1:4173/b5-arcade/', hasTouch: true, isMobile: true,
    viewport: {width: 390, height: 844},
  });
  try {
    const page = await context.newPage();
    await page.goto('?touch=1');
    await page.waitForFunction(() => window.__B5__?.getState().rescue?.status === 'approach');
    const hud = page.locator('#rescue-hud');
    await expect(hud).toBeVisible();
    await expect(page.locator('#rescue-status')).toContainText('Approach cyan beacon');
    const box = (await hud.boundingBox())!;
    const stick = (await page.locator('.stick-zone').boundingBox())!;
    expect(box.y + box.height).toBeLessThan(stick.y);
    await place(page, 0);
    await expect(page.locator('#rescue-status')).toContainText('Hold position');
    await expect(page.locator('#rescue-status')).toContainText('Capsule safe', {timeout: 10000});
    expect((await state(page)).score).toBe(300);
  } finally { await context.close(); }
});
