import {expect, test} from '@playwright/test';

test('ship effects register once, hide at game over and dispose across restart',async({page})=>{
  test.setTimeout(60_000);
  const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('?touch=0');
  await page.waitForFunction(()=>window.__B5__?.getState().frame==='starfury-live-3d',{}, {timeout:25_000});
  const snapshot=()=>page.evaluate(()=>{
    const scene=window.__B5__!.scene as unknown as {
      events:{listeners(name:string):unknown[]};
      shipEffects:{
        syncNozzles:()=>void;
        allImages:()=>{visible:boolean;scene:unknown}[];
        exhaust:{visible:boolean}[];
      };
    };
    const effect=scene.shipEffects;
    return {
      listeners:scene.events.listeners('postupdate').filter(cb=>cb===effect.syncNozzles).length,
      images:effect.allImages().length,
      visible:effect.allImages().filter(i=>i.visible).length,
      exhaust:effect.exhaust.filter(i=>i.visible).length
    };
  });
  const cleanAsteroids=()=>page.evaluate(()=>{
    const scene=window.__B5__!.scene as unknown as {asteroids:{destroy():void}[]};
    scene.asteroids.forEach(a=>a.destroy());scene.asteroids.length=0;
  });
  await cleanAsteroids();
  expect(await snapshot()).toMatchObject({listeners:1,images:14});
  await page.keyboard.down('w');
  try{await expect.poll(async()=> (await snapshot()).exhaust).toBeGreaterThan(0);}
  finally{await page.keyboard.up('w');}
  await page.evaluate(()=>{
    const b5=window.__B5__!;
    const scene=b5.scene as unknown as {
      onShipHit():void;invulnUntil:number;lives:number;
      shipEffects:unknown;
    };
    // Exercise the real game-over path, not a direct flag mutation.
    scene.lives=1;
    scene.invulnUntil=0;
    (window as unknown as {oldEffects:unknown}).oldEffects=scene.shipEffects;
    scene.onShipHit();
  });
  await expect.poll(()=>page.evaluate(()=>window.__B5__!.getState().gameOver)).toBe(true);
  await expect.poll(async()=> (await snapshot()).visible).toBe(0);
  // Hold Enter until UPDATE sees it: a zero-duration synthetic tap can
  // be processed entirely between two frames on a slow software renderer.
  await page.keyboard.down('Enter');
  try{
    await page.waitForFunction(()=>window.__B5__ && !window.__B5__.getState().gameOver,{}, {timeout:10_000});
  }finally{await page.keyboard.up('Enter');}
  // The effects do not require a second WebGL context to succeed: the
  // restarted scene may use the supported sprite fallback.
  await page.waitForFunction(()=>!!window.__B5__?.getState().frame);
  await cleanAsteroids();
  expect(await snapshot()).toMatchObject({listeners:1,images:14,exhaust:0});
  expect(await page.evaluate(()=>{
    const old=(window as unknown as {oldEffects:{disposed:boolean;allImages:()=>{scene:unknown}[];syncNozzles:()=>void}}).oldEffects;
    const scene=window.__B5__!.scene;
    return {
      disposed:old.disposed,
      detached:!scene.events.listeners('postupdate').includes(old.syncNozzles),
      destroyed:old.allImages().every(i=>!i.scene)
    };
  })).toEqual({disposed:true,detached:true,destroyed:true});
  await page.keyboard.down('w');
  try{await expect.poll(async()=> (await snapshot()).exhaust).toBeGreaterThan(0);}
  finally{await page.keyboard.up('w');}
  expect(errors).toEqual([]);
});

test('fallback renderer still mounts reverse and yaw cues',async({page})=>{
  test.setTimeout(60_000);
  await page.route('**/starfury-ivanova-web.glb',route=>route.abort());
  await page.goto('?touch=0');
  await page.waitForFunction(()=>window.__B5__?.getState().frame==='starfury-painted');
  await page.evaluate(()=>{
    const scene=window.__B5__!.scene as unknown as {asteroids:{destroy():void}[]};
    scene.asteroids.forEach(a=>a.destroy());scene.asteroids.length=0;
  });
  const snapshot=()=>page.evaluate(()=>{
    const scene=window.__B5__!.scene as unknown as {
      ship:{x:number;y:number;angle:number};
      shipEffects:{retro:{visible:boolean;x:number;y:number}[];turnJet:{visible:boolean;x:number;y:number;angle:number}[]}
    };
    const {x,y,angle}=scene.ship,a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const local=(jet:{x:number;y:number;angle?:number})=>({
      x:c*(jet.x-x)+s*(jet.y-y),
      y:-s*(jet.x-x)+c*(jet.y-y),
      angle:((jet.angle??angle)-angle+540)%360-180
    });
    return {retro:scene.shipEffects.retro.filter(j=>j.visible).map(local),turn:scene.shipEffects.turnJet.filter(j=>j.visible).map(local)};
  });
  await page.keyboard.down('s');
  try{
    await expect.poll(async()=> (await snapshot()).retro.length).toBe(2);
    expect((await snapshot()).retro.every(j=>j.x>0)).toBe(true);
  }finally{await page.keyboard.up('s');}
  await page.keyboard.press('d',{delay:30});
  let frame=await snapshot();
  await expect.poll(async()=>{frame=await snapshot();return frame.turn.length;},{intervals:[15,20,25]}).toBe(2);
  expect(frame.turn[0].x).toBeGreaterThan(0);
  expect(frame.turn[1].x).toBeLessThan(0);
  expect(frame.turn[0].angle).toBeCloseTo(0);
  expect(Math.abs(frame.turn[1].angle)).toBeCloseTo(180);
  await expect.poll(async()=> (await snapshot()).turn.length).toBe(0);
});
