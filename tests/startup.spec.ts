import {expect, test, type Page} from '@playwright/test';

const glb = '**/starfury-ivanova-web.glb';
const view = (page: Page) => page.evaluate(() => {
  const scene = window.__B5__!.scene as any;
  return {
    ready: scene.ship.appearanceReady,
    visible: scene.ship.visible,
    frame: scene.ship.texture.key,
    loading: !!scene.children.getByName('ship-loading'),
    paused: scene.physics.world.isPaused,
    x: scene.ship.x,
    y: scene.ship.y,
    hull: window.__B5__!.getState().hull,
    bullets: window.__B5__!.getState().bullets
  };
});

test('slow 3D loading never exposes the 2D ship or starts gameplay early', async ({page}) => {
  test.setTimeout(60_000);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(glb, async route => { await gate; await route.continue(); });
  await page.goto('?touch=0&encounter=raiders');
  await page.waitForFunction(() => !!window.__B5__);
  try {
    const first = await view(page);
    expect(first).toMatchObject({ready:false,visible:false,loading:true,paused:true,hull:6,bullets:0});
    await page.keyboard.down('w');
    await page.keyboard.down('Space');
    await page.waitForTimeout(600);
    expect(await view(page)).toEqual(first);
    await page.keyboard.up('w');
    await page.keyboard.up('Space');
  } finally { release(); }
  await expect.poll(() => view(page), {timeout:20_000}).toMatchObject({ready:true,visible:true,frame:'starfury-live-3d',loading:false,paused:false,hull:6});
  await page.keyboard.down('w');
  try { await expect.poll(async () => (await view(page)).x).toBeGreaterThan(645); }
  finally {await page.keyboard.up('w');}
});

test('failed GLB reveals 2D only after failure and allows play', async ({page}) => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route(glb, async route => { await gate; await route.abort(); });
  await page.goto('?touch=0');
  await page.waitForFunction(() => !!window.__B5__);
  try { expect(await view(page)).toMatchObject({ready:false,visible:false,loading:true,paused:true}); }
  finally { release(); }
  await expect.poll(() => view(page)).toMatchObject({ready:true,visible:true,loading:false,paused:false});
  expect((await view(page)).frame).not.toBe('starfury-live-3d');
  await page.keyboard.down('w');
  try { await expect.poll(async () => (await view(page)).x).toBeGreaterThan(645); }
  finally {await page.keyboard.up('w');}
});

test('restart during a suspended GLB load never reuses or removes new scene texture', async ({page}) => {
  test.setTimeout(60_000);
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  let requests = 0;
  await page.route(glb, async route => {
    if (++requests === 1) { await gate; await route.continue().catch(() => undefined); }
    else await route.continue();
  });
  await page.goto('?touch=0');
  await expect.poll(() => requests).toBe(1);
  await page.waitForFunction(() => !!window.__B5__);
  try {
    expect(await view(page)).toMatchObject({ready:false,visible:false,loading:true,paused:true});
    await page.evaluate(() => window.__B5__!.scene.scene.restart());
    await expect.poll(() => requests).toBe(2);
    await expect.poll(() => view(page), {timeout:20_000}).toMatchObject({ready:true,visible:true,frame:'starfury-live-3d',loading:false,paused:false});
  } finally { release(); }
  await page.waitForTimeout(500);
  expect(await view(page)).toMatchObject({ready:true,visible:true,frame:'starfury-live-3d',loading:false,paused:false});
  expect(await page.evaluate(() => window.__B5__!.scene.textures.exists('starfury-live-3d'))).toBe(true);
});
