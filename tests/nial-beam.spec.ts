import { expect, test } from '@playwright/test';

test('Nial player fires one instantaneous alternating beam, clips at a hull, and never creates pulses', async ({page}) => {
  await page.goto('?touch=0&ship=nial&encounter=nial');
  await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
  const result = await page.evaluate(() => {
    const s=window.__B5__!.scene as any, p=s.ship, r=s.raiders[0];
    s.asteroids.forEach((a:any)=>a.destroy());s.asteroids.length=0;
    p.body.reset(250,300);p.setRotation(0);r.setRotation(0);
    const guns=p.gunPositions, initial=r.hull;
    const shots=[];
    for(let i=0;i<5;i++){
      const g=guns[i%3];
      r.body.reset(550,300+g[1]);s.shoot(s.time.now);
      const b=s.children.getAll().filter((o:any)=>o.name==='nial-beam').at(-1);
      shots.push({x:b.startX-p.x,y:b.startY-p.y,hull:r.hull,body:b.body??null,alpha:b.alpha,commands:b.commandBuffer.length});
    }
    const before=r.hull;
    // Rotation and half-roll use rendered, not stale, muzzle coordinates.
    p.applyRoll(Math.PI);p.setRotation(Math.PI/2);const rolled=p.gunPositions[2];
    r.body.reset(900,600);s.shoot(s.time.now);
    const beam=s.children.getAll().filter((o:any)=>o.name==='nial-beam').at(-1);
    return {guns,initial,shots,rolled,rotated:[beam.startX-p.x,beam.startY-p.y],before,after:r.hull,bullets:s.bullets.length};
  });
  expect(result.bullets).toBe(0);
  expect(result.guns).toHaveLength(3);
  expect(result.shots.map(s=>s.hull)).toEqual([result.initial-1,result.initial-2,result.initial-3,result.initial-4,result.initial-5]);
  result.shots.forEach((s,i)=>{
    expect(s.x).toBeCloseTo(result.guns[i%3][0],4);
    expect(s.y).toBeCloseTo(result.guns[i%3][1],4);
    expect(s.body).toBeNull();expect(s.alpha).toBe(1);expect(s.commands).toBeGreaterThan(0);
  });
  expect(result.rotated[0]).toBeCloseTo(-result.rolled[1],4);
  expect(result.rotated[1]).toBeCloseTo(result.rolled[0],4);
  expect(result.after).toBe(result.before);
  await expect.poll(()=>page.evaluate(()=> (window.__B5__!.scene as any).children.getAll().filter((o:any)=>o.name==='nial-beam').length)).toBe(0);
});

test('enemy Nial cycles left/center/right beams, misses empty space, preserves invulnerability and expires',async ({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.goto('?ship=aurora&encounter=nial');
  await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
  const result=await page.evaluate(()=>{
    const s=window.__B5__!.scene as any,p=s.ship,r=s.raiders[0];
    s.asteroids.forEach((a:any)=>a.destroy());s.asteroids.length=0;
    p.body.reset(500,300);r.body.reset(200,300);r.setRotation(0);
    s.invulnUntil=0;r.nextRoll=Infinity;
    const initial=s.hull,shots=[];
    for(let i=0;i<3;i++){
      r.nextPulse=s.time.now;
      const b=r.fly(s.time.now,0,p.x,p.y);
      if(!b)throw Error('Missing beam');
      if(i===2)s.invulnUntil=s.time.now+5000;
      s.resolveBeam(b,false);
      shots.push({x:b.startX-r.x,y:b.startY-r.y,hull:s.hull,name:b.name,body:b.body??null});
    }
    s.invulnUntil=0;r.nextPulse=s.time.now;
    const miss=r.fly(s.time.now,0,p.x,p.y);
    p.body.reset(500,600);s.resolveBeam(miss,false);
    return {initial,shots,afterMiss:s.hull,scale:r.scaleX,pulses:s.raiderPulses.length};
  });
  expect(result.pulses).toBe(0);
  expect(result.shots.map(s=>s.hull)).toEqual([result.initial-1,result.initial-2,result.initial-2]);
  expect(result.afterMiss).toBe(result.initial-2);
  result.shots.forEach((s,i)=>{
    expect(s.name).toBe('nial-beam');expect(s.body).toBeNull();
    expect(s.x).toBeCloseTo(94*result.scale,4);
    expect(s.y).toBeCloseTo([-43,0,43][i]*result.scale,4);
  });
  await expect.poll(()=>page.evaluate(()=> (window.__B5__!.scene as any).children.getAll().filter((o:any)=>o.name==='nial-beam').length)).toBe(0);
});


test('all three Nial emitters remain on the actual 16-frame roll silhouette for player and foe',async({page})=>{
  await page.goto('?touch=0&ship=nial&encounter=nial');
  await page.waitForFunction(()=> (window.__B5__?.scene as any)?.ship?.appearanceReady);
  const frames=await page.evaluate(()=>{
    const s=window.__B5__!.scene as any,p=s.ship,r=s.raiders[0],result=[];
    for(let i=0;i<16;i++){
      p.applyRoll(i*2*Math.PI/16);r.setRollFrame(i);
      const f=p.frame,c=document.createElement('canvas');c.width=f.cutWidth;c.height=f.cutHeight;
      const ctx=c.getContext('2d')!;ctx.drawImage(f.source.image,f.cutX,f.cutY,f.cutWidth,f.cutHeight,0,0,c.width,c.height);
      const pixels=ctx.getImageData(0,0,c.width,c.height).data;
      const anchors=p.gunPositions;
      result.push(anchors.map(([x,y]:number[],j:number)=>{
        const [rx,ry]=r.projectAnchor(r.spec.guns[j],r.spec.gunHeights[j]);
        const px=Math.floor(x/p.scaleX+128),py=Math.floor(y/p.scaleY+128);
        return {match:Math.hypot(rx-x,ry-y)<.00001,opaque:pixels[(py*c.width+px)*4+3]>16};
      }));
    }
    return result;
  });
  expect(frames).toHaveLength(16);
  for(const frame of frames){expect(frame).toHaveLength(3);expect(frame.every(a=>a.match&&a.opaque)).toBe(true);}
});
