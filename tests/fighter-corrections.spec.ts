import { expect,test } from '@playwright/test';

test('Sentri uses jetless gravity-style visuals both as player and opponent, with motion preserved',async({page})=>{
  for(const fallback of [false,true]){
    if(fallback)await page.route('**/*.glb',r=>r.abort());
    await page.goto('?touch=0&ship=sentri&encounter=sentri');
    await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
    await page.evaluate(()=>{
      const s=window.__B5__!.scene as any;
      s.asteroids.forEach((a:any)=>a.destroy());s.asteroids.length=0;
      s.invulnUntil=Infinity;
    });
    await page.keyboard.down('w');
    await expect.poll(()=>page.evaluate(()=>window.__B5__!.getState().vx)).toBeGreaterThan(20);
    const result=await page.evaluate(()=>{
      const s=window.__B5__!.scene as any,p=s.ship,r=s.raiders[0];
      r.fly(s.time.now,100,p.x,p.y);r.syncDrives(s.time.now);
      const modelNames:string[]=[];p.meshRenderer?.root.traverse((o:any)=>modelNames.push(o.name));
      return {prop:p.spec.propulsion,player:s.exhaust.filter((e:any)=>e.visible).length,
        turn:s.turnJet.filter((e:any)=>e.visible).length,enemy:r.drives.length,
        banks:p.aftBells3d.length,modelNames,moving:r.body.velocity.length()};
    });
    await page.keyboard.up('w');
    expect(result.prop).toBe('gravity');
    expect(result.player).toBe(0);expect(result.turn).toBe(0);
    expect(result.enemy).toBe(0);expect(result.banks).toBe(0);
    expect(result.moving).toBeGreaterThan(0);
    expect(result.modelNames.some(n=>/Rear.?drive|Drive.?glow/i.test(n))).toBe(false);
  }
});

test('Thunderbolt pulse and muzzle are orange like its drive while length remains scaled',async({page})=>{
  await page.goto('?touch=0&ship=thunderbolt');
  await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
  const result=await page.evaluate(()=>{
    const s=window.__B5__!.scene as any,p=s.ship;
    s.shoot(s.time.now);
    return {tints:s.bullets.map((b:any)=>b.tintTopLeft),keys:s.bullets.map((b:any)=>b.texture.key),color:p.spec.pulseColor,
      length:p.spec.visibleLengthPx*p.scaleX,drive:p.spec.drivePalette};
  });
  expect(result.drive).toBe('amber');expect(result.color).toBe(0xffb349);
  expect(result.tints).toEqual([0xffb349,0xffb349]);
  expect(result.keys).toEqual(['bullet-neutral','bullet-neutral']);
  expect(result.length).toBeCloseTo(49.64*15.54/9.56,3);
});

test('Zephyr lights different rear banks on A/D and AI turns, anchored in live and baked artwork',async({page})=>{
  test.setTimeout(60_000);
  for(const fallback of [false,true]){
    if(fallback)await page.route('**/*.glb',r=>r.abort());
    await page.goto('?touch=0&ship=zephyr&encounter=raiders');
    await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
    await page.evaluate(()=>{
      const s=window.__B5__!.scene as any;
      s.asteroids.forEach((a:any)=>a.destroy());s.asteroids.length=0;s.invulnUntil=Infinity;
    });
    const read=()=>page.evaluate(()=>{
      const s=window.__B5__!.scene as any,p=s.ship,c=Math.cos(p.rotation),sin=Math.sin(p.rotation);
      const anchors=p.aftBells3d;
      return s.exhaust.filter((e:any)=>e.visible).map((e:any)=>{
        const dx=e.x-p.x,dy=e.y-p.y,x=c*dx+sin*dy,y=-sin*dx+c*dy;
        return {x,y,error:Math.min(...anchors.map(([ax,ay]:number[])=>Math.hypot(ax-x,ay-y)))};
      });
    });
    await page.keyboard.down('w');
    await expect.poll(async()=> (await read()).length).toBe(2);
    await page.keyboard.up('w');await expect.poll(async()=> (await read()).length).toBe(0);
    const sides=[];
    for(const key of ['a','d']){
      await page.keyboard.down(key);
      await expect.poll(async()=> (await read()).length).toBe(1);
      const shot=(await read())[0];sides.push(Math.sign(shot.y));expect(shot.error).toBeLessThan(.05);expect(shot.x).toBeLessThan(0);
      await page.keyboard.up(key);await expect.poll(async()=> (await read()).length).toBe(0);
    }
    expect(sides).toEqual([1,-1]);
    const enemy=await page.evaluate(()=>{
      const s=window.__B5__!.scene as any,r=s.raiders[0],states=[];
      for(const sign of [-1,1,0]){
        r.body.reset(700,300);r.setRotation(0);
        r.fly(s.time.now,100,900,300+sign*200);r.syncDrives(s.time.now);
        const c=Math.cos(r.rotation),sin=Math.sin(r.rotation);
        states.push(r.drives.filter((d:any)=>d.visible).map((d:any)=>{
          const dx=d.x-r.x,dy=d.y-r.y;return Math.sign(-sin*dx+c*dy);
        }));
      }
      return states;
    });
    expect(enemy).toEqual([[1],[-1],[-1,1]]);
  }
});
