import Phaser from 'phaser';
import {
  STARFURY_FRAME_COUNT,
  STARFURY_TEXTURE_SIZE,
  drawStarfury,
  drawStarfuryMask,
  starfuryFrame,
  starfuryFrameRoll,
  starfuryMaskFrame
} from './starfuryModel';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export type AsteroidSize = 'large' | 'medium' | 'small';

export const ASTEROID_RADIUS: Record<AsteroidSize, number> = {
  large: 42,
  medium: 26,
  small: 14
};

export const ASTEROID_SCORE: Record<AsteroidSize, number> = {
  large: 20,
  medium: 50,
  small: 100
};

export const BULLET_KEY = 'bullet';
export const COLORED_BULLET_KEY = 'bullet-neutral';
export const EXHAUST_KEYS = ['exhaust-0', 'exhaust-1', 'exhaust-2', 'exhaust-3'] as const;
export const AMBER_EXHAUST_KEYS = EXHAUST_KEYS.map(key => key + '-amber');
export const AMBER_RETRO_KEY = 'retro-amber';
export const AMBER_STRAFE_JET_KEY = 'strafe-jet-amber';
export const AMBER_NOZZLE_KEY = 'nozzle-amber';
export const RETRO_KEY = 'retro';
export const STRAFE_JET_KEY = 'strafe-jet';
export const NOZZLE_KEY = 'nozzle';
export const NOZZLE_COLD_KEY = 'nozzle-cold';
export const STAR_LAYERS = ['stars-far', 'stars-mid', 'stars-near'] as const;

export const ASTEROID_TEXTURES: Record<AsteroidSize, string[]> = {
  large: [],
  medium: [],
  small: []
};

type Pt = [number, number];

function canvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): void {
  const tex = scene.textures.createCanvas(key, w, h) as Phaser.Textures.CanvasTexture | null;
  if (!tex) {
    throw new Error(`Failed to create canvas texture: ${key}`);
  }
  draw(tex.getContext());
  tex.refresh();
}

function polygon(ctx: CanvasRenderingContext2D, pts: Pt[], fill: string, stroke: string, lw = 1.5): void {
  if (pts.length === 0) {
    return;
  }
  ctx.beginPath();
  pts.forEach(([x, y], i) => {
    if (i === 0) {
      ctx.moveTo(x, y);
    } else {
      ctx.lineTo(x, y);
    }
  });
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function drawAsteroidInto(ctx: CanvasRenderingContext2D, radius: number): void {
  const c = ctx.canvas.width / 2;
  const rand = Math.random;
  const n = 9 + Math.floor(rand() * 5);
  const pts: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2;
    const r = radius * (0.74 + rand() * 0.32);
    pts.push([c + Math.cos(ang) * r, c + Math.sin(ang) * r]);
  }
  polygon(ctx, pts, '#565b63', '#23262b', 2);

  const craters = 2 + Math.floor(rand() * 3);
  for (let i = 0; i < craters; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = radius * (0.12 + rand() * 0.32);
    const cr = radius * (0.09 + rand() * 0.14);
    ctx.beginPath();
    ctx.arc(c + Math.cos(ang) * dist, c + Math.sin(ang) * dist, cr, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(30, 32, 38, 0.55)';
    ctx.fill();
  }

  const sparks = 2 + Math.floor(rand() * 3);
  ctx.fillStyle = 'rgba(172, 180, 192, 0.5)';
  for (let i = 0; i < sparks; i++) {
    const ang = rand() * Math.PI * 2;
    const dist = radius * (0.2 + rand() * 0.4);
    ctx.beginPath();
    ctx.arc(c + Math.cos(ang) * dist, c + Math.sin(ang) * dist, radius * 0.045, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function makeAsteroidTextures(scene: Phaser.Scene): void {
  (Object.keys(ASTEROID_RADIUS) as AsteroidSize[]).forEach((size) => {
    const radius = ASTEROID_RADIUS[size];
    const pad = Math.ceil(radius * 0.4);
    const dim = Math.ceil((radius + pad) * 2);
    const variants = size === 'large' ? 3 : 2;
    ASTEROID_TEXTURES[size] = [];
    for (let v = 0; v < variants; v++) {
      const key = `asteroid-${size}-${v}`;
      canvasTexture(scene, key, dim, dim, (ctx) => {
        drawAsteroidInto(ctx, radius);
      });
      ASTEROID_TEXTURES[size].push(key);
    }
  });
}

export function makeStarfuryTexture(scene: Phaser.Scene): void {
  for (let i = 0; i < STARFURY_FRAME_COUNT; i++) {
    const roll = starfuryFrameRoll(i);
    canvasTexture(scene, starfuryFrame(i), STARFURY_TEXTURE_SIZE, STARFURY_TEXTURE_SIZE, (ctx) => {
      drawStarfury(ctx, roll);
    });
    canvasTexture(scene, starfuryMaskFrame(i), STARFURY_TEXTURE_SIZE, STARFURY_TEXTURE_SIZE, (ctx) => {
      drawStarfuryMask(ctx, roll);
    });
  }
}

export function makeThrustTextures(scene: Phaser.Scene): void {
  // The root is at x=0. A small white-blue core tapers into a translucent wake.
  function plume(key: string, length: number, height: number, amber = false): void {
    canvasTexture(scene, key, length, height, (ctx) => {
      const mid = height / 2;
      const paint = ctx.createLinearGradient(0, mid, length, mid);
      paint.addColorStop(0, amber ? 'rgba(255,244,218,0.96)' : 'rgba(230, 249, 255, 0.96)');
      paint.addColorStop(0.26, amber ? 'rgba(255,179,73,0.88)' : 'rgba(162, 222, 255, 0.88)');
      paint.addColorStop(0.66, amber ? 'rgba(255,101,28,0.53)' : 'rgba(86, 164, 255, 0.53)');
      paint.addColorStop(1, amber ? 'rgba(220,63,12,0)' : 'rgba(47, 108, 255, 0)');
      ctx.fillStyle = paint;
      ctx.beginPath();
      ctx.moveTo(0, mid - height * 0.27);
      ctx.quadraticCurveTo(length * 0.45, mid - height * 0.42, length, mid);
      ctx.quadraticCurveTo(length * 0.45, mid + height * 0.42, 0, mid + height * 0.27);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = amber ? 'rgba(255,248,225,0.82)' : 'rgba(241, 252, 255, 0.82)';
      ctx.fillRect(0, mid - 1, Math.max(2, length * 0.21), 2);
    });
  }
  // One texel per game pixel at full thrust. All frames retain a white root.
  const wakeFrames = [
    ['..bb..........', 'wwiibbbccccc..', 'wiibbbcccc....', '..bb..........'],
    ['.ibbb.........', 'wwiiibbbbcccc.', 'wiibbbbccccc..', '...bbb........'],
    ['...bb.........', 'wwiibbbbbccccc', 'wiibbbbccc....', '..bb..........'],
    ['.ibb..........', 'wwiibbbbcccc..', 'wiiibbbcccccc.', '...bb.........']
  ];
  const palette: Record<string, string> = {
    w: '#f5fcff', i: '#aedfff', b: 'rgba(107,177,255,0.66)', c: 'rgba(71,125,240,0.34)'
  };
  const amberPalette: Record<string, string> = {
    w: '#fff5db', i: '#ffc16a', b: 'rgba(255,117,43,0.75)', c: 'rgba(231,65,21,0.41)'
  };
  for (const [keys, colors] of [[EXHAUST_KEYS, palette], [AMBER_EXHAUST_KEYS, amberPalette]] as const) keys.forEach((key, index) => {
    canvasTexture(scene, key, 14, 4, (ctx) => {
      wakeFrames[index].forEach((row, y) => [...row].forEach((pixel, x) => {
        if (pixel === '.') return;
        ctx.fillStyle = colors[pixel];
        ctx.fillRect(x, y, 1, 1);
      }));
    });
    scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  });
  plume(RETRO_KEY, 14, 8);
  plume(AMBER_RETRO_KEY, 14, 8, true);
  // Maneuvering gas, not a copy of the main/retro plume. Two white pixels at the bell.
  for (const [key, amber] of [[STRAFE_JET_KEY, false], [AMBER_STRAFE_JET_KEY, true]] as const) {
  canvasTexture(scene, key, 7, 4, (ctx) => {
    ctx.fillStyle = amber ? 'rgba(255,103,34,0.43)' : 'rgba(95,177,236,0.43)';
    ctx.fillRect(1, 0, 3, 1);
    ctx.fillRect(2, 3, 2, 1);
    ctx.fillRect(5, 1, 2, 1);
    ctx.fillStyle = amber ? 'rgba(255,170,75,0.78)' : 'rgba(145,218,250,0.78)';
    ctx.fillRect(1, 1, 4, 1);
    ctx.fillRect(1, 2, 3, 1);
    ctx.fillStyle = amber ? '#fff1cb' : '#eefcff';
    ctx.fillRect(0, 1, 2, 2);
  });
  scene.textures.get(key).setFilter(Phaser.Textures.FilterMode.NEAREST);
  }
  // Recessed circular bell with a ribbed rim; the top-view sprite foreshortens it.
  for (const [key, firing] of [[NOZZLE_COLD_KEY, false], [NOZZLE_KEY, true], [AMBER_NOZZLE_KEY, true]] as const) {
    canvasTexture(scene, key, 16, 16, (ctx) => {
      const disc = (radius: number, fill: string | CanvasGradient) => {
        ctx.beginPath(); ctx.arc(8, 8, radius, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill();
      };
      disc(7, '#242f3d');
      ctx.strokeStyle = '#5c6872';
      ctx.lineWidth = 0.9;
      for (let rib = 0; rib < 12; rib++) {
        const angle = rib * Math.PI / 6;
        ctx.beginPath();
        ctx.moveTo(8 + 5.2 * Math.cos(angle), 8 + 5.2 * Math.sin(angle));
        ctx.lineTo(8 + 6.9 * Math.cos(angle), 8 + 6.9 * Math.sin(angle));
        ctx.stroke();
      }
      disc(5.1, '#101925');
      if (firing) {
        const core = ctx.createRadialGradient(8, 8, 0, 8, 8, 4.5);
        core.addColorStop(0, key === AMBER_NOZZLE_KEY ? '#fff5de' : '#f2fcff');
        core.addColorStop(0.5, key === AMBER_NOZZLE_KEY ? '#ffb556' : '#bde7ff');
        core.addColorStop(1, key === AMBER_NOZZLE_KEY ? '#984017' : '#315a7e');
        disc(4.5, core);
      }
    });
  }
}

/** Blue plasma bolt, drawn pointing +X (rotate with the ship). 16×8, body circle stays 3 px centred. */
export function makeBulletTexture(scene: Phaser.Scene): void {
  for (const [key, neutral] of [[BULLET_KEY, false],[COLORED_BULLET_KEY,true]] as const) canvasTexture(scene, key, 16, 8, (ctx) => {
    const g = ctx.createRadialGradient(9, 4, 0, 9, 4, 8);
    g.addColorStop(0, neutral ? 'rgba(255,255,255,1)' : 'rgba(235, 248, 255, 1)');
    g.addColorStop(0.35, neutral ? 'rgba(255,255,255,.95)' : 'rgba(110, 190, 255, 0.95)');
    g.addColorStop(1, neutral ? 'rgba(255,255,255,0)' : 'rgba(40, 90, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(8, 4, 8, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(10, 4, 3.6, 1.6, 0, 0, Math.PI * 2);
    ctx.fillStyle = neutral ? '#ffffff' : '#eaf6ff';
    ctx.fill();
  });
}

export function makeStarLayers(scene: Phaser.Scene): void {
  const layers = [
    { key: STAR_LAYERS[0], count: 140, rMin: 0.4, rMax: 0.9, aMin: 0.2, aMax: 0.5, tint: '#cdd6e4' },
    { key: STAR_LAYERS[1], count: 80, rMin: 0.7, rMax: 1.4, aMin: 0.4, aMax: 0.75, tint: '#e8eef8' },
    { key: STAR_LAYERS[2], count: 40, rMin: 1.1, rMax: 2.2, aMin: 0.55, aMax: 1.0, tint: '#ffffff' }
  ];
  layers.forEach((layer) => {
    canvasTexture(scene, layer.key, GAME_WIDTH, GAME_HEIGHT, (ctx) => {
      for (let i = 0; i < layer.count; i++) {
        const x = Math.floor(Math.random() * GAME_WIDTH);
        const y = Math.floor(Math.random() * GAME_HEIGHT);
        const r = layer.rMin + Math.random() * (layer.rMax - layer.rMin);
        ctx.globalAlpha = layer.aMin + Math.random() * (layer.aMax - layer.aMin);
        ctx.fillStyle = layer.tint;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    });
  });
}
