import { expect, test } from '@playwright/test';
import { existsSync } from 'node:fs';
import { AURORA_SPEC, ENEMY_FIGHTERS, PLAYER_FIGHTERS, RAIDER_SPEC, THUNDERBOLT_SPEC, anchorInWorld, enemyScale, enemySpecForLevel } from '../src/utils/fighterCatalog';

test('catalog includes only shippable, locally attributed craft', () => {
  expect(new Set(ENEMY_FIGHTERS.map(s => s.id)).size).toBe(ENEMY_FIGHTERS.length);
  expect(new Set(ENEMY_FIGHTERS.map(s => s.asset.key)).size).toBe(ENEMY_FIGHTERS.length);
  expect(new Set(ENEMY_FIGHTERS.map(s => s.encounter)).size).toBe(ENEMY_FIGHTERS.length);
  for (const spec of ENEMY_FIGHTERS) {
    for (const path of [spec.asset.image, spec.asset.model, spec.asset.roll, spec.asset.notice].filter((p): p is string => !!p)) {
      expect(existsSync('public/ships/' + path), path).toBe(true);
    }
    expect(spec.guns.length).toBeGreaterThan(0);
    expect(spec.hullOutline.length).toBeGreaterThanOrEqual(3);
    for (const [x, y] of [...spec.guns, ...spec.drives, ...spec.hullOutline]) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(spec.textureSize);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(spec.textureSize);
    }
  }
  for (const spec of PLAYER_FIGHTERS) {
    for (const path of [spec.asset.image, spec.asset.model, spec.asset.rollImage].filter((p): p is string => !!p)) expect(existsSync('public/ships/' + path)).toBe(true);
  }
  expect(AURORA_SPEC.hull).toBe(6);
  expect(RAIDER_SPEC.hull).toBe(4);
  expect(enemyScale(RAIDER_SPEC) * 104).toBeCloseTo(16/9.56 * 146*.34, 4);
  expect(anchorInWorld(RAIDER_SPEC, [128,128])).toEqual([0,0]);
});

test('preview, normal progression and invalid encounter preserve introductory wave', () => {
  expect(enemySpecForLevel(1, null)).toBeNull();
  expect(enemySpecForLevel(1, 'unknown')).toBeNull();
  expect(enemySpecForLevel(2, null)?.id).toBe(RAIDER_SPEC.id);
  expect(enemySpecForLevel(3, null)?.id).toBe('minbari-nial');
  expect(enemySpecForLevel(4, null)?.id).toBe('narn-frazi');
  expect(enemySpecForLevel(5, null)?.id).toBe('centauri-sentri');
  for (const spec of ENEMY_FIGHTERS) {
    expect(enemySpecForLevel(1, spec.encounter)?.id).toBe(spec.id);
    expect(enemySpecForLevel(12, spec.encounter)?.id).toBe(spec.id);
  }
});

test('catalog entry opens in real arcade preview', async ({page}) => {
  for (const spec of ENEMY_FIGHTERS) {
    await page.goto('?touch=0&encounter='+spec.encounter);
    await page.waitForFunction(() => window.__B5__?.getState().raiders === 1);
    expect(await page.evaluate(() => window.__B5__!.getState().enemyTypes)).toEqual([spec.id]);
    expect(await page.evaluate(() => window.__B5__!.getState().raiderHulls)).toEqual([spec.hull]);
  }
});

test('real Thunderbolt 3D, controls and menu preserve encounter on navigation', async ({page}) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto('?touch=0&encounter=nial&ship=thunderbolt');
  await page.waitForFunction(() => window.__B5__?.getState().frame === 'thunderbolt-live-3d', {}, {timeout:25_000});
  expect(await page.evaluate(() => window.__B5__!.getState())).toMatchObject({playerShip:'thunderbolt', hull:THUNDERBOLT_SPEC.hull, enemyTypes:['minbari-nial']});
  const data = await page.evaluate(() => {
    const s = window.__B5__!.scene as any;
    const c = s.textures.get('thunderbolt-live-3d').getSourceImage() as HTMLCanvasElement;
    const data=c.getContext('2d')!.getImageData(0,0,c.width,c.height).data;
    let opaque=0;
    for(let i=3;i<data.length;i+=4) if(data[i]>16)opaque++;
    return {opaque, aft:s.ship.aftBells3d, fore:s.ship.foreBells3d};
  });
  expect(data.opaque).toBeGreaterThan(3000);
  expect(data.aft.every(([x]:number[]) => x<0)).toBe(true);
  expect(data.fore.every(([x]:number[]) => x>0)).toBe(true);
  await page.keyboard.down('w');
  await expect.poll(async()=> (await page.evaluate(()=>window.__B5__!.getState())).vx).toBeGreaterThan(5);
  await page.keyboard.up('w');
  // An immediate press+release must not be lost on the slower hosted GPU.
  await page.keyboard.press('q');
  await page.waitForFunction(()=>window.__B5__!.getState().rolling);
  await expect.poll(async()=> (await page.evaluate(()=>window.__B5__!.getState())).rolling).toBe(false);
  await page.locator('#ship-skin summary').click();
  await expect(page.locator('#skin-patch-row')).toBeHidden();
  await expect(page.locator('#player-ship')).toHaveValue('thunderbolt');
  await page.locator('#enemy-encounter').selectOption('sentri');
  await page.waitForURL(/encounter=sentri/);
  await page.waitForFunction(()=>window.__B5__?.getState().enemyTypes.includes('centauri-sentri'));
  expect(await page.evaluate(()=>window.__B5__!.getState().playerShip)).toBe('thunderbolt');
  expect(errors).toEqual([]);
});

test('Thunderbolt GLB failure falls back to its own art, not Aurora', async ({page}) => {
  await page.route('**/thunderbolt-web.glb', route => route.abort());
  await page.goto('?touch=0&ship=thunderbolt&encounter=frazi');
  await page.waitForFunction(() => window.__B5__?.getState().frame === 'thunderbolt-top');
  await expect.poll(async()=>page.evaluate(()=> (window.__B5__!.scene as any).ship.appearanceReady)).toBe(true);
  expect(await page.evaluate(()=>window.__B5__!.getState())).toMatchObject({playerShip:'thunderbolt',enemyTypes:['narn-frazi']});
  await page.keyboard.down('w');
  await expect.poll(async()=>page.evaluate(()=>window.__B5__!.getState().vx)).toBeGreaterThan(5);
  await page.keyboard.up('w');
});

test('each new enemy uses its own silhouette, pulse artwork and hull capacity', async ({page}) => {
  for (const spec of ENEMY_FIGHTERS.filter(s => s.id !== RAIDER_SPEC.id && s.weapon !== 'beam')) {
    await page.goto('?touch=0&encounter='+spec.encounter);
    await page.waitForFunction(()=>window.__B5__?.getState().raiders===1);
    const result = await page.evaluate(({hull,gunCount}) => {
      const s=window.__B5__!.scene as any, r=s.raiders[0];
      r.body.reset(900,360);r.setRotation(Math.PI);r.nextGun=0;
      // Anchor offsets are computed from the actual registered texture size.
      const shots=[];
      for(let i=0;i<gunCount;i++) {
        r.nextPulse=s.time.now;
        const p=r.fly(s.time.now,0,r.x-300,r.y);
        if(!p)throw Error('Missing enemy pulse');
        shots.push({x:(r.x-p.x)/r.scaleX+r.spec.textureSize/2,
          y:(r.y-p.y)/r.scaleY+r.spec.textureSize/2,key:p.texture.key});
        p.destroy();
      }
      const center=r.overlapsHull(r.x,r.y,0);
      const empty=r.overlapsHull(r.x - 117*r.scaleX,r.y - 117*r.scaleY,0);
      let destroyed=false;
      for(let i=0;i<hull;i++){
        destroyed=r.hit();
        if(destroyed !== (i===hull-1))throw Error('Incorrect enemy hull capacity');
      }
      return {shots,center,empty,destroyed};
    }, {hull:spec.hull,gunCount:spec.guns.length});
    expect(result.center).toBe(true);
    expect(result.empty).toBe(false);
    expect(result.destroyed).toBe(true);
    result.shots.forEach((shot,i)=>{
      expect(shot.key).toBe('fighter-pulse-'+spec.id);
      expect(shot.x).toBeCloseTo(spec.guns[i][0],4);
      expect(shot.y).toBeCloseTo(spec.guns[i][1],4);
    });
  }
});


test('new enemy craft perform a genuine longitudinal roll and return to top art', async ({page}) => {
  for (const spec of ENEMY_FIGHTERS.filter(s => s.asset.roll)) {
    await page.goto('?touch=0&encounter='+spec.encounter);
    await page.waitForFunction(()=>window.__B5__?.getState().raiders===1);
    const result = await page.evaluate(() => {
      const s=window.__B5__!.scene as any, r=s.raiders[0];
      const start=s.time.now;
      r.nextRoll=start;
      r.updateRoll(start);
      const poses=[];
      for (const fraction of [.125,.25,.5,.75,.875,1]) {
        r.updateRoll(start+r.spec.rollDurationMs*fraction);
        const frame=r.frame;
        const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
        const ctx=canvas.getContext('2d')!;
        ctx.drawImage(frame.source.image,frame.cutX,frame.cutY,frame.cutWidth,frame.cutHeight,0,0,256,256);
        const alpha=ctx.getImageData(0,0,256,256).data;
        let count=0, mismatch=0;
        const c=Math.cos(r.rotation),sin=Math.sin(r.rotation);
        for(let y=2;y<256;y+=4)for(let x=2;x<256;x+=4) {
          const solid=alpha[4*(y*256+x)+3]>16;
          if(solid)count++;
          const lx=(x+.5-128)*r.scaleX,ly=(y+.5-128)*r.scaleY;
          if(r.overlapsHull(r.x+c*lx-sin*ly,r.y+sin*lx+c*ly,0)!==solid)mismatch++;
        }
        poses.push({key:r.texture.key, frame:r.rollFrame, count, mismatch, radius:r.body.radius});
      }
      return {poses,base:r.spec.asset.key,angle:r.rotation};
    });
    expect(result.poses.slice(0,5).map(p=>p.frame)).toEqual([2,4,8,12,14]);
    expect(result.poses.slice(0,5).every(p=>p.key===result.base+'-roll')).toBe(true);
    expect(result.poses[5]).toMatchObject({key:result.base,frame:0});
    expect(new Set(result.poses.map(p=>p.count)).size).toBeGreaterThan(2);
    expect(result.poses.every(p=>p.mismatch===0 && p.radius===result.poses[0].radius)).toBe(true);
    // Normal scene update triggers another roll on schedule, without user input.
    await page.evaluate(()=>{const s=window.__B5__!.scene as any;s.raiders[0].nextRoll=s.time.now;});
    await page.waitForFunction(()=> (window.__B5__!.scene as any).raiders[0].rollFrame!==0);
  }
});

test('missing enemy roll atlas leaves normal turning intact', async ({page}) => {
  await page.route('**/sentri-original-roll.webp',r=>r.abort());
  await page.goto('?touch=0&encounter=sentri');
  await page.waitForFunction(()=>window.__B5__?.getState().raiders===1);
  const state=await page.evaluate(()=>{
    const s=window.__B5__!.scene as any,r=s.raiders[0];
    r.setRotation(0);r.nextRoll=0;r.fly(5000,100,r.x,r.y+300);
    return {key:r.texture.key,frame:r.rollFrame,angle:r.rotation};
  });
  expect(state).toMatchObject({key:'sentri-original-top',frame:0});
  expect(state.angle).toBeGreaterThan(0);
});

test('all six playable fighters have a distinct menu entry and own handling', async ({page}) => {
  test.setTimeout(90_000);
  const errors: string[]=[];page.on('pageerror', e=>errors.push(e.message));
  await page.goto('?touch=0&encounter=frazi');
  await page.waitForFunction(()=>window.__B5__?.getState().playerShip==='aurora');
  await page.locator('#ship-skin summary').click();
  await expect(page.locator('#player-ship option')).toHaveCount(6);
  await page.locator('#player-ship').selectOption('nial');
  await page.waitForURL(/ship=nial/);
  for(const spec of PLAYER_FIGHTERS.filter(s=>s.propulsion)) {
    await page.goto(`?touch=0&ship=${spec.id}&encounter=frazi`);
    await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady,{}, {timeout:25_000});
    const info=await page.evaluate(()=>{
      const s=window.__B5__!.scene as any,p=s.ship;
      return {id:p.spec.id,frame:p.texture.key,hull:s.hull,scale:p.scaleX,
        guns:p.gunPositions,spots:p.aftBells3d,bodyRadius:p.body.radius,rollDuration:p.rollDurationMs,
        empty:p.overlapsAppearance(p.x,p.y+120*p.scaleY,0)};
    });
    expect(info.id).toBe(spec.id);
    expect(info.hull).toBe(spec.hull);
    expect(info.scale).toBeCloseTo(spec.displayScale,4);
    expect(info.frame).toBe(spec.asset.model?spec.asset.liveKey:spec.asset.key);
    expect(info.guns.length).toBe(spec.guns!.length);
    expect(info.spots.length).toBe(spec.aft.length);
    expect(info.rollDuration).toBe(spec.rollDurationMs);
    expect(info.empty).toBe(false);
    // Real keyboard movement and roll. Nial/Frazi must animate their shared atlas.
    await page.keyboard.down('w');
    await expect.poll(async()=> (await page.evaluate(()=>window.__B5__!.getState())).vx).toBeGreaterThan(5);
    await page.keyboard.up('w');
    await page.keyboard.press('q');
    await page.waitForFunction(()=>window.__B5__!.getState().rolling);
    if (!spec.asset.model) await page.waitForFunction(key=>window.__B5__!.getState().frame===key,spec.asset.rollKey);
    await expect.poll(async()=> (await page.evaluate(()=>window.__B5__!.getState())).rolling).toBe(false);
    const fired=await page.evaluate(()=>{
      const s=window.__B5__!.scene as any,p=s.ship;p.setRotation(0);
      const radius=p.body.radius;const guns=p.gunPositions;
      const count=s.bullets.length;s.shoot(s.time.now);
      return {radius,guns,bolts:s.bullets.slice(count).map((b:any)=>[b.x-p.x,b.y-p.y]),
        beams:s.children.getAll().filter((o:any)=>o.name==='nial-beam').map((b:any)=>[b.startX-p.x,b.startY-p.y])};
    });
    expect(fired.radius).toBe(info.bodyRadius);
    if(spec.weapon==='beam'){
      expect(fired.bolts).toHaveLength(0);
      expect(fired.beams).toHaveLength(1);
      expect(fired.beams[0][0]).toBeCloseTo(fired.guns[0][0],3);
      expect(fired.beams[0][1]).toBeCloseTo(fired.guns[0][1],3);
    }else expect(fired.bolts.length).toBe(spec.guns!.length);
    fired.bolts.forEach((point,i)=> {expect(point[0]).toBeCloseTo(fired.guns[i][0],3);expect(point[1]).toBeCloseTo(fired.guns[i][1],3);});
    await page.locator('#ship-skin summary').click();
    await expect(page.locator('#skin-patch-row')).toBeHidden();
    await expect(page.locator('#player-ship')).toHaveValue(spec.id);
    await expect(page.locator('#enemy-encounter')).toHaveValue('frazi');
  }
  expect(errors).toEqual([]);
});

test('render-only craft need no model requests and Zephyr/Sentri GLB failure keeps their own art',async ({page})=>{
  test.setTimeout(90_000);
  const models:string[]=[];
  await page.route('**/*.glb', r=>{models.push(r.request().url());return r.abort();});
  for(const id of ['nial','frazi','zephyr','sentri']){
    const spec=PLAYER_FIGHTERS.find(s=>s.id===id)!;
    await page.goto('?ship='+id);
    await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
    expect(await page.evaluate(()=>window.__B5__!.getState().frame)).toBe(spec.asset.key);
    if (spec.asset.rollKey) {
      await page.keyboard.press('e');
      await page.waitForFunction(key=>window.__B5__!.getState().frame===key,spec.asset.rollKey);
      await expect.poll(async()=> (await page.evaluate(()=>window.__B5__!.getState())).rolling).toBe(false);
    }
  }
  expect(models.map(u=>u.split('/').pop())).toEqual(['raider-zephyr.glb','sentri-original.glb']);
});


test('mobile fighter selection fits the viewport and keeps the separate encounter', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  await page.goto('?ship=nial&encounter=sentri&mode=patrol');
  await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
  await page.locator('#ship-skin summary').click();
  const box=await page.locator('#ship-skin').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x+box!.width).toBeLessThanOrEqual(390);
  expect(box!.y+box!.height).toBeLessThanOrEqual(844);
  await page.locator('#player-ship').selectOption('frazi');
  await page.waitForURL(/ship=frazi/);
  await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
  expect(await page.evaluate(()=>window.__B5__!.getState())).toMatchObject({playerShip:'frazi',mode:'patrol',enemyTypes:['centauri-sentri']});
});

test('Thunderbolt has a larger level silhouette, warmer drives and faster arcade cadence', async ({page}) => {
  // Stabilize browser frame timing by deliberately exercising the real fallback path.
  await page.route('**/*.glb', r=>r.abort());
  const stats:{width:number;height:number;times:number[];amber:number[];body:number;hitRadius:number}[]=[];
  for(const id of ['aurora','thunderbolt']){
    await page.goto('?touch=0&ship='+id);
    await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
    const silhouette=await page.evaluate(()=>{
      const s=window.__B5__!.scene as any, p=s.ship, f=p.frame;
      const canvas=document.createElement('canvas');canvas.width=f.cutWidth;canvas.height=f.cutHeight;
      const ctx=canvas.getContext('2d')!;
      ctx.drawImage(f.source.image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,0,0,canvas.width,canvas.height);
      const rgba=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let minX=canvas.width,minY=canvas.height,maxX=-1,maxY=-1;
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)if(rgba[4*(y*canvas.width+x)+3]>16){
        minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
      }
      const original=s.shoot.bind(s);const times:number[]=[];
      s.shotTimes=times;s.shoot=(time:number)=>{times.push(time);original(time)};
      return {width:(maxX-minX+1)*p.scaleX,height:(maxY-minY+1)*p.scaleY, body:p.body.halfWidth,hitRadius:p.spec.hitRadius};
    });
    await page.keyboard.down('w');
    await page.waitForFunction(()=> (window.__B5__!.scene as any).exhaust.some((x:any)=>x.visible));
    const amber=await page.evaluate(()=>{
      const s=window.__B5__!.scene as any,jet=s.exhaust.find((e:any)=>e.visible);
      const c=document.createElement('canvas');c.width=14;c.height=4;const ctx=c.getContext('2d')!;
      ctx.drawImage(jet.texture.getSourceImage(),0,0);return [...ctx.getImageData(6,1,1,1).data];
    });
    await page.keyboard.up('w');
    await page.keyboard.down('Space');
    await page.waitForFunction(()=> (window.__B5__!.scene as any).shotTimes.length>=5);
    await page.keyboard.up('Space');
    const times=await page.evaluate(()=> (window.__B5__!.scene as any).shotTimes as number[]);
    stats.push({...silhouette,times,amber});
  }
  expect(stats[1].width).toBeGreaterThan(stats[0].width);
  expect(Math.hypot(stats[1].width,stats[1].height)).toBeGreaterThan(Math.hypot(stats[0].width,stats[0].height));
  expect(stats[0].amber[2]).toBeGreaterThan(stats[0].amber[0]);
  expect(stats[1].amber[0]).toBeGreaterThan(stats[1].amber[2]);
  const interval=(times:number[])=> (times[4]-times[0])/4;
  expect(interval(stats[0].times)).toBeGreaterThanOrEqual(250);
  expect(interval(stats[1].times)).toBeGreaterThanOrEqual(160);
  expect(interval(stats[1].times)).toBeLessThan(interval(stats[0].times));
  expect(Math.abs(stats[1].body-stats[1].hitRadius*THUNDERBOLT_SPEC.displayScale)).toBeLessThan(1.01);
});


test('neutral live and fallback silhouettes share one physical length scale',async ({page})=>{
  test.setTimeout(90_000);
  const target=146*.34/9.56;
  for(const fallback of [false,true]){
    if(fallback) await page.route('**/*.glb',r=>r.abort());
    for(const spec of PLAYER_FIGHTERS){
      await page.goto('?touch=0&ship='+spec.id+'&encounter='+((spec.id==='aurora'||spec.id==='thunderbolt')?'nial':({'zephyr':'raiders','frazi':'frazi','nial':'nial','sentri':'sentri'} as any)[spec.id]));
      await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
      const measured=await page.evaluate(()=>{
        const s=window.__B5__!.scene as any,p=s.ship,r=s.raiders[0];
        function dimensions(o:any){
          const f=o.frame,c=document.createElement('canvas');c.width=f.cutWidth;c.height=f.cutHeight;
          const ctx=c.getContext('2d')!;ctx.drawImage(f.source.image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,0,0,c.width,c.height);
          const data=ctx.getImageData(0,0,c.width,c.height).data;
          let x0=c.width,x1=-1,y0=c.height,y1=-1;
          for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(data[4*(y*c.width+x)+3]>16){x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
          return {length:(x1-x0+1)*o.scaleX,span:(y1-y0+1)*o.scaleY,scale:o.scaleX,body:o.body.halfWidth,radius:o.body.radius};
        }
        p.body.updateFromGameObject();r.body.updateFromGameObject();
        return {p:dimensions(p),r:dimensions(r),enemyLength:r.spec.lengthM,enemyId:r.spec.id};
      });
      const expected=target*spec.lengthM;
      expect(Math.abs(measured.p.length/expected-1),spec.id+' player').toBeLessThan(.02);
      expect(Math.abs(measured.r.length/(target*measured.enemyLength)-1),measured.enemyId+' enemy').toBeLessThan(.02);
      expect(Math.abs(measured.p.body-measured.p.radius*measured.p.scale)).toBeLessThan(1.01);
      if(spec.propulsion)expect(measured.p.length).toBeCloseTo(measured.r.length,0);
      if(!fallback && spec.id==='aurora'){
        // Simulate renderer failure after it was already live; the fallback
        // must restore its own calibrated sprite/body rather than reuse .376.
        const swapped=await page.evaluate(()=>{
          const s=window.__B5__!.scene as any,p=s.ship;
          p.meshRenderer.broken=true;p.applyRoll(0);p.body.updateFromGameObject();
          return {scale:p.scaleX,key:p.texture.key,radius:p.body.radius,body:p.body.halfWidth};
        });
        expect(swapped.scale).toBeCloseTo(AURORA_SPEC.displayScale,5);
        expect(swapped.key).not.toBe(AURORA_SPEC.asset.liveKey);
        expect(Math.abs(swapped.body-swapped.radius*swapped.scale)).toBeLessThan(1.01);
      }
    }
  }
});
