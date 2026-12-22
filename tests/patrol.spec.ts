import { expect, test, type Page } from '@playwright/test';

const state = (page: Page) => page.evaluate(() => window.__B5__!.getState());
async function place(page: Page, target: 'gate' | 'rescue') {
  await page.evaluate(target => {
    const b5 = window.__B5__!;
    const p = b5.getState()[target]!;
    const scene = b5.scene as unknown as {
      ship: {body: {reset(x: number, y: number): void}};
      asteroids: {destroy(): void}[];
    };
    scene.asteroids.forEach(a => a.destroy());
    scene.asteroids.length = 0;
    scene.ship.body.reset(p.x, p.y);
  }, target);
}

test('Patrol has free-flight, locked gates and one hyperspace jump per completed rescue', async ({page}) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('?touch=0');
  await page.waitForFunction(() => window.__B5__?.getState().mode === 'arcade');
  expect((await state(page)).gate).toBeNull();
  await page.locator('#ship-skin summary').click();
  await page.getByRole('link',{name:'Patrol'}).click();
  await page.waitForFunction(() => window.__B5__?.getState().mode === 'patrol');
  expect((await state(page)).gate?.open).toBe(false);
  await place(page, 'gate');
  await page.waitForTimeout(300);
  const before = await state(page);
  expect(before.x).toBeGreaterThan(1360);
  expect(before.gate?.jumping).toBe(false);
  expect(before.sector).toBe(1);
  await expect.poll(() => page.evaluate(() => window.__B5__!.scene.cameras.main.scrollX)).toBeGreaterThan(500);
  await place(page, 'rescue');
  await expect.poll(async () => (await state(page)).gate?.open, {timeout: 15_000}).toBe(true);
  expect((await state(page)).score).toBe(300);
  const lives = (await state(page)).lives;
  await place(page, 'gate');
  await expect.poll(async () => (await state(page)).gate?.jumping).toBe(true);
  await page.keyboard.down('Space');
  try {
    await expect.poll(async () => (await state(page)).sector, {timeout: 15_000}).toBe(2);
  } finally { await page.keyboard.up('Space'); }
  const after = await state(page);
  expect(after.gate?.open).toBe(false);
  expect(after.gate?.jumping).toBe(false);
  expect(after.rescue?.status).toBe('approach');
  expect(after.rescued).toBe(1);
  expect(after.score).toBe(300);
  expect(after.lives).toBe(lives);
  expect(after.x).toBeGreaterThan(500);
  expect(after.x).toBeLessThan(800);
  expect(errors).toEqual([]);
});
