import Phaser from 'phaser';
import { Bullet } from '../entities/Bullet';
import { Asteroid } from '../entities/Asteroid';
import { Raider, RaiderPulse, RAIDER_SCORE } from '../entities/Raider';
import { STARFURY_HULL_MAX } from '../utils/shipSpecs';
import { RescuePod, RESCUE_SCORE, RESCUE_MAX_SPEED, type RescueState } from '../entities/RescuePod';
import { PatrolTravel, type GateState } from '../entities/PatrolTravel';
import { ROLL_COOLDOWN_MS, Starfury } from '../entities/Starfury';
import {
  freshTap,
  pollDoubleTap,
  SIDE_TAP_MS,
  SWIPE_MAX_MS,
  SWIPE_MIN_PX,
  SWIPE_PAIR_MS,
  TapState
} from '../input/gestures';
import { playFx } from '../fx/pixelfx';
import { ShipEffects } from '../fx/ShipEffects';
import { mountSkinControls } from '../utils/starfuryAppearance';
import { TouchControls } from '../input/TouchControls';
import { TurnIntents } from '../input/turnIntents';
import {
  ASTEROID_RADIUS,
  AsteroidSize,
  GAME_HEIGHT,
  GAME_WIDTH,
  STAR_LAYERS
} from '../utils/textures';
import { STARFURY_NOSE_OFFSET } from '../utils/starfuryModel';

const SHIP_TURN = 280;
const SHIP_THRUST = 340;
const STRAFE_THRUST = 120;
const STRAFE_SPEED_LIMIT = 85;
const MOUSE_DOUBLE_CLICK_MS = 360;
const BULLET_SPEED = 620;
const FIRE_INTERVAL = 250;
/** Two guns under the cowling: lateral offset of each muzzle from the centreline (px, display). */
const GUN_LATERAL = 12;
const RESPAWN_INVULN = 2000;
const START_LIVES = 3;
const SHIP_WRAP_MARGIN = 64;

const NEXT_SIZE: Record<AsteroidSize, AsteroidSize | null> = {
  large: 'medium',
  medium: 'small',
  small: null
};

interface Keys {
  left: Phaser.Input.Keyboard.Key;
  right: Phaser.Input.Keyboard.Key;
  up: Phaser.Input.Keyboard.Key;
  down: Phaser.Input.Keyboard.Key;
  a: Phaser.Input.Keyboard.Key;
  w: Phaser.Input.Keyboard.Key;
  s: Phaser.Input.Keyboard.Key;
  d: Phaser.Input.Keyboard.Key;
  q: Phaser.Input.Keyboard.Key;
  e: Phaser.Input.Keyboard.Key;
  z: Phaser.Input.Keyboard.Key;
  c: Phaser.Input.Keyboard.Key;
  shift: Phaser.Input.Keyboard.Key;
  space: Phaser.Input.Keyboard.Key;
  enter: Phaser.Input.Keyboard.Key;
}

interface PilotDebugState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  rolling: boolean;
  rollProgress: number;
  frame: string;
  lives: number;
  hull: number;
  maxHull: number;
  raiderHulls: number[];
  invulnerable: boolean;
  gameOver: boolean;
  bullets: number;
  raiders: number;
  raiderPulses: number;
  bodyX: number;
  bodyY: number;
  score: number;
  rescued: number;
  rescue: RescueState | null;
  mode: 'arcade' | 'patrol';
  sector: number;
  gate: GateState | null;
}

declare global {
  interface Window {
    __B5__?: { getState: () => PilotDebugState; scene: Phaser.Scene };
  }
}

type Wrapped = { x: number; y: number };

export class MainScene extends Phaser.Scene {
  private ship!: Starfury;
  private bullets: Bullet[] = [];
  private asteroids: Asteroid[] = [];
  private raiders: Raider[] = [];
  private raiderPulses: RaiderPulse[] = [];
  private wavePending = false;
  private scoreText!: Phaser.GameObjects.Text;
  private livesText!: Phaser.GameObjects.Text;
  private levelText!: Phaser.GameObjects.Text;
  private rescueText!: Phaser.GameObjects.Text;
  private rescuePod: RescuePod | null = null;
  private rescued = 0;
  private patrol = false;
  private travel: PatrolTravel | null = null;
  private starTiles: Phaser.GameObjects.TileSprite[] = [];
  private shipEffects!: ShipEffects;
  private keys!: Keys;
  private touch!: TouchControls;
  private score = 0;
  private lives = START_LIVES;
  private hull = STARFURY_HULL_MAX;
  private level = 1;
  private lastShot = 0;
  private invulnUntil = 0;
  private rollReadyAt = 0;
  private gameOver = false;
  private restarting = false;
  private readonly swipe: TapState = freshTap();
  private readonly sideTap: TapState = freshTap();
  private readonly turnIntents = new TurnIntents();
  private bufferedRoll: -1 | 0 | 1 = 0;
  private bufferedNudge = 0;
  private readonly mouseTap: TapState = freshTap();
  private lastMouseClick: {x: number; y: number} | null = null;
  private readonly gestureStart = new Map<number, { x: number; y: number; t: number }>();

  constructor() {
    super('Main');
  }

  create(): void {
    this.score = 0;
    this.rescued = 0;
    this.rescuePod = null;
    this.travel = null;
    this.patrol = new URLSearchParams(location.search).get('mode') === 'patrol';
    this.starTiles = [];
    this.lives = START_LIVES;
    this.hull = STARFURY_HULL_MAX;
    this.level = 1;
    this.lastShot = 0;
    this.rollReadyAt = 0;
    this.gameOver = false;
    this.restarting = false;
    this.bullets = [];
    this.asteroids = [];
    this.raiders = [];
    this.raiderPulses = [];
    this.wavePending = false;
    this.gestureStart.clear();
    this.swipe.dir = 0;
    this.swipe.at = -1e9;
    this.sideTap.dir = 0;
    this.sideTap.at = -1e9;
    this.turnIntents.reset();
    this.bufferedRoll = 0;
    this.bufferedNudge = 0;
    this.mouseTap.dir = 0;
    this.mouseTap.at = -1e9;
    this.lastMouseClick = null;

    if (this.patrol) {
      this.starTiles = STAR_LAYERS.map((key, i) => this.add.tileSprite(GAME_WIDTH / 2, GAME_HEIGHT / 2,
        GAME_WIDTH, GAME_HEIGHT, key).setDepth(i).setScrollFactor(0));
      this.travel = new PatrolTravel(this);
    } else {
      STAR_LAYERS.forEach((key, i) => this.add.image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key).setDepth(i));
    }

    this.ship = new Starfury(this, GAME_WIDTH / 2, GAME_HEIGHT / 2);
    if (this.patrol) this.cameras.main.startFollow(this.ship, true, 0.15, 0.15);
    const skinControls = mountSkinControls(skin => this.ship.setHullSkin(skin));
    this.ship.on('appearance-renderer',skinControls.setRenderer);
    this.physics.world.pause();
    const loading = this.add.text(GAME_WIDTH / 2, GAME_HEIGHT / 2, 'LOADING STARFURY…', {
      fontFamily: '"Courier New", monospace', fontSize: '28px', color: '#95eaef',
      backgroundColor: '#0a1422', padding: {x: 18, y: 12}
    }).setName('ship-loading').setOrigin(0.5).setScrollFactor(0).setDepth(12);
    this.ship.once('appearance-renderer', () => {
      loading.destroy();
      this.invulnUntil = this.time.now + RESPAWN_INVULN;
      this.touch.consumeRoll();
      this.turnIntents.reset();
      this.physics.world.resume();
    });
    this.invulnUntil = this.time.now + RESPAWN_INVULN;
    this.shipEffects = new ShipEffects(this, this.ship,
      () => this.gameOver || !!this.travel?.getState().jumping);

    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: '"Courier New", monospace',
      fontSize: '24px',
      fontStyle: 'bold'
    };
    this.scoreText = this.add.text(16, 12, '', { ...style, color: '#ffd23c' }).setScrollFactor(0).setDepth(10);
    this.livesText = this.add.text(16, 42, '', { ...style, color: '#9fd8ff' }).setScrollFactor(0).setDepth(10);
    this.levelText = this.add.text(GAME_WIDTH - 16, 12, '', { ...style, color: '#9be29b' }).setOrigin(1, 0).setScrollFactor(0).setDepth(10);
    this.rescueText = this.add.text(GAME_WIDTH / 2, 12, '', { ...style, fontSize: '20px', color: '#95eaef' }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(10);
    this.updateHud();

    this.touch = new TouchControls();
    this.touch.setRestartHandler(() => {
      if (this.gameOver) {
        this.restart();
      }
    });
    const hint = this.touch.visible
      ? 'STICK POINTS TO FLIGHT DIRECTION  ·  ↞↠ STRAFE  ·  ⟲⟳ ROLLS'
      : 'WASD / ARROWS MOVE  ·  Z/C STRAFE  ·  Q/E OR DOUBLE-CLICK ROLLS  ·  SPACE FIRES';
    const hintText = this.add
      .text(16, 74, hint, {
        fontFamily: '"Courier New", monospace',
        fontSize: '15px',
        color: '#8ea0b5',
        wordWrap: { width: GAME_WIDTH - 32 }
      })
      .setScrollFactor(0).setDepth(10);
    this.tweens.add({ targets: hintText, alpha: 0, delay: 5400, duration: 700 });

    const kb = this.input.keyboard!;
    kb.addCapture([
      Phaser.Input.Keyboard.KeyCodes.UP,
      Phaser.Input.Keyboard.KeyCodes.DOWN,
      Phaser.Input.Keyboard.KeyCodes.LEFT,
      Phaser.Input.Keyboard.KeyCodes.RIGHT,
      Phaser.Input.Keyboard.KeyCodes.SPACE,
      Phaser.Input.Keyboard.KeyCodes.W,
      Phaser.Input.Keyboard.KeyCodes.A,
      Phaser.Input.Keyboard.KeyCodes.S,
      Phaser.Input.Keyboard.KeyCodes.D,
      Phaser.Input.Keyboard.KeyCodes.Q,
      Phaser.Input.Keyboard.KeyCodes.E,
      Phaser.Input.Keyboard.KeyCodes.Z,
      Phaser.Input.Keyboard.KeyCodes.C
    ]);
    this.keys = {
      left: kb.addKey(Phaser.Input.Keyboard.KeyCodes.LEFT),
      right: kb.addKey(Phaser.Input.Keyboard.KeyCodes.RIGHT),
      up: kb.addKey(Phaser.Input.Keyboard.KeyCodes.UP),
      down: kb.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN),
      a: kb.addKey(Phaser.Input.Keyboard.KeyCodes.A),
      w: kb.addKey(Phaser.Input.Keyboard.KeyCodes.W),
      s: kb.addKey(Phaser.Input.Keyboard.KeyCodes.S),
      d: kb.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      q: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Q),
      e: kb.addKey(Phaser.Input.Keyboard.KeyCodes.E),
      z: kb.addKey(Phaser.Input.Keyboard.KeyCodes.Z),
      c: kb.addKey(Phaser.Input.Keyboard.KeyCodes.C),
      shift: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT),
      space: kb.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE),
      enter: kb.addKey(Phaser.Input.Keyboard.KeyCodes.ENTER)
    };

    const steeringKeys = [this.keys.a, this.keys.d, this.keys.left, this.keys.right];
    // Capture taps even if a press and a release both land between rendered frames.
    const queueTurn = () => {
      if (!this.ship.appearanceReady || this.gameOver || this.travel?.getState().jumping || this.ship.isRolling || this.keys.shift.isDown) return;
      const action = this.turnIntents.step(this.keyboardTurn(), performance.now());
      if (action.roll !== 0) this.bufferedRoll = action.roll;
      this.bufferedNudge += action.nudge;
    };
    for (const key of steeringKeys) key.on('down', queueTurn).on('up', queueTurn);

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.mouse?.disableContextMenu();

    this.physics.add.overlap(this.ship, this.asteroids, this.onShipHit, undefined, this);
    this.physics.add.overlap(this.bullets, this.asteroids, this.onBulletHit, undefined, this);
    this.physics.add.overlap(this.bullets, this.raiders, this.onRaiderHit, undefined, this);
    this.physics.add.overlap(this.ship, this.raiders, this.onShipHit, (ship, r) =>
      r instanceof Raider && ship instanceof Starfury && r.overlapsHull(ship.x, ship.y, 20), this);
    this.physics.add.overlap(this.ship, this.raiderPulses, this.onRaiderPulseHit, undefined, this);

    this.spawnLevel(1);

    const readState = (): PilotDebugState => {
      const body = this.ship.body as Phaser.Physics.Arcade.Body;
      return {
        x: this.ship.x,
        y: this.ship.y,
        vx: body.velocity.x,
        vy: body.velocity.y,
        angle: this.ship.angle,
        rolling: this.ship.isRolling,
        rollProgress: this.ship.rollProgress,
        frame: this.ship.texture.key,
        lives: this.lives,
        hull: this.hull,
        maxHull: STARFURY_HULL_MAX,
        raiderHulls: this.raiders.map(r => r.hull),
        invulnerable: this.ship.isRolling || this.time.now < this.invulnUntil,
        gameOver: this.gameOver,
        bullets: this.bullets.length,
        raiders: this.raiders.length,
        raiderPulses: this.raiderPulses.length,
        bodyX: body.center.x,
        bodyY: body.center.y,
        score: this.score,
        rescued: this.rescued,
        rescue: this.rescuePod?.getState() ?? null,
        mode: this.patrol ? 'patrol' : 'arcade',
        sector: this.level,
        gate: this.travel?.getState() ?? null
      };
    };
    window.__B5__ = { getState: readState, scene: this as unknown as Phaser.Scene };

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.shipEffects.dispose();
      for (const key of steeringKeys) key.off('down', queueTurn).off('up', queueTurn);
      this.input.off('pointerdown', this.onPointerDown, this);
      this.input.off('pointerup', this.onPointerUp, this);
      this.rescuePod?.destroy();
      this.rescuePod = null;
      if (this.travel?.getState().jumping) this.physics.world?.resume();
      this.travel = null;
      this.touch.destroy();
      skinControls.dispose();
      this.ship.off('appearance-renderer',skinControls.setRenderer);
      delete window.__B5__;
    });
  }

  update(time: number, delta: number): void {
    if (!this.ship.appearanceReady) return;
    if (this.travel?.getState().jumping) {
      this.touch.consumeRoll();
      if (this.travel.animateJump(time)) this.finishJump(time);
      return;
    }
    const dt = delta / 1000;

    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      if (!this.patrol) this.wrapAround(b, 8);
      b.lifetime -= delta;
      if (b.lifetime <= 0) {
        b.destroy();
        this.bullets.splice(i, 1);
      }
    }

    this.asteroids.forEach((a) => {
      if (!this.patrol) this.wrapAround(a, ASTEROID_RADIUS[a.size]);
      else if (Math.hypot(a.x - this.ship.x, a.y - this.ship.y) > 2500) {
        const angle = Math.random() * Math.PI * 2;
        const body = a.body as Phaser.Physics.Arcade.Body;
        const vx = body.velocity.x, vy = body.velocity.y;
        body.reset(this.ship.x + Math.cos(angle) * 1100, this.ship.y + Math.sin(angle) * 1100);
        body.setVelocity(vx, vy);
      }
    });

    if (this.gameOver) {
      this.shipEffects.hide();
      if (Phaser.Input.Keyboard.JustDown(this.keys.enter)) {
        this.restart();
      }
      return;
    }

    this.updateRaiders(time, delta);
    this.pollKeyboardRoll(time);
    const touchRoll = this.touch.consumeRoll();
    if (touchRoll !== 0) {
      this.requestRoll(time, touchRoll);
    }

    const touch = this.touch.getState();
    const keyThrust =
      (this.keys.up.isDown || this.keys.w.isDown ? 1 : 0) +
      (this.keys.down.isDown || this.keys.s.isDown ? -1 : 0);
    const aimStrength = Math.min(1, Math.hypot(touch.aimX, touch.aimY));
    const vectorActive = aimStrength > 0.08 && keyThrust === 0 && this.keyboardTurn() === 0;
    const aimAngle = Phaser.Math.RadToDeg(Math.atan2(touch.aimY, touch.aimX));
    let thrust = keyThrust;
    const strafe = Phaser.Math.Clamp(Number(this.keys.c.isDown) - Number(this.keys.z.isDown) + touch.strafe, -1, 1);

    // Keep heading and momentum under pilot control. The roll only changes the render.
    if (this.ship.isRolling) this.turnIntents.suppress();
    const action = this.turnIntents.step(this.keyboardTurn(), performance.now());
    const roll = this.bufferedRoll || action.roll;
    const nudge = this.bufferedNudge + action.nudge;
    this.bufferedRoll = 0;
    this.bufferedNudge = 0;
    if (roll !== 0) this.requestRoll(time, roll);
    this.ship.updateRoll(time);
    const previousHeading = this.ship.angle;
    if (!this.ship.isRolling && roll === 0) {
      if (vectorActive) {
        const headingError = Phaser.Math.Angle.WrapDegrees(aimAngle - this.ship.angle);
        const turn = Phaser.Math.Clamp(headingError, -SHIP_TURN * dt, SHIP_TURN * dt);
        this.ship.angle += turn;
        const remaining = Math.abs(Phaser.Math.Angle.WrapDegrees(aimAngle - this.ship.angle));
        // A new stick direction turns the nose before accelerating. No sideways teleport or auto-brake.
        thrust = remaining < 12 ? aimStrength * Math.cos(Phaser.Math.DegToRad(remaining)) : 0;
      } else {
        this.ship.angle += nudge + action.turn * SHIP_TURN * dt;
      }
    }
    this.shipEffects.updateYaw(Phaser.Math.Angle.WrapDegrees(this.ship.angle - previousHeading), dt, SHIP_TURN, time);
    const rad = Phaser.Math.DegToRad(this.ship.angle);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const body = this.ship.body as Phaser.Physics.Arcade.Body;
    const lateralSpeed = -sin * body.velocity.x + cos * body.velocity.y;
    const sideCapacity = Phaser.Math.Clamp((STRAFE_SPEED_LIMIT - lateralSpeed * strafe) / (STRAFE_SPEED_LIMIT * 0.35), 0, 1);
    const sideAcceleration = STRAFE_THRUST * strafe * sideCapacity;
    this.ship.setAcceleration(cos * SHIP_THRUST * thrust - sin * sideAcceleration,
      sin * SHIP_THRUST * thrust + cos * sideAcceleration);
    this.shipEffects.setMotion(thrust, sideAcceleration / STRAFE_THRUST, time);

    if ((this.keys.space.isDown || touch.fire) && time - this.lastShot >= FIRE_INTERVAL) {
      this.shoot(time);
    }

    if (!this.patrol) this.wrapAround(this.ship, SHIP_WRAP_MARGIN);
    else this.starTiles.forEach((tile, i) => {
      tile.tilePositionX = this.cameras.main.scrollX * (i + 1) * 0.22;
      tile.tilePositionY = this.cameras.main.scrollY * (i + 1) * 0.22;
    });

    if (this.rescuePod?.update(time, delta, this.ship.x, this.ship.y, body.velocity.length(), this.ship.isRolling)) {
      this.rescued += 1;
      this.travel?.open();
      this.score += RESCUE_SCORE;
      this.updateHud();
      const message = this.add.text(this.rescuePod.x, this.rescuePod.y, '+' + RESCUE_SCORE + ' RESCUED', {
        fontFamily: '"Courier New", monospace', fontSize: '24px', fontStyle: 'bold', color: '#8af5c2'
      }).setDepth(11).setOrigin(0.5);
      this.tweens.add({ targets: message, y: message.y - 36, alpha: 0, duration: 1600, onComplete: () => message.destroy() });
    }
    this.updateRescueStatus(body.velocity.length());
    if (this.travel?.canEnter(this.ship.x, this.ship.y, this.ship.isRolling)) {
      this.beginJump(time);
      return;
    }

    if (!this.ship.isRolling && time < this.invulnUntil) {
      this.ship.setAlpha(Math.floor(time / 100) % 2 === 0 ? 0.25 : 1);
    } else {
      this.ship.setAlpha(1);
    }
  }

  private keyboardTurn(): -1 | 0 | 1 {
    const left = this.keys.left.isDown || this.keys.a.isDown;
    const right = this.keys.right.isDown || this.keys.d.isDown;
    return left === right ? 0 : left ? -1 : 1;
  }

  private pollKeyboardRoll(time: number): void {
    const q = Phaser.Input.Keyboard.JustDown(this.keys.q);
    const e = Phaser.Input.Keyboard.JustDown(this.keys.e);
    const a = Phaser.Input.Keyboard.JustDown(this.keys.a);
    const d = Phaser.Input.Keyboard.JustDown(this.keys.d);
    const left = Phaser.Input.Keyboard.JustDown(this.keys.left) || a;
    const right = Phaser.Input.Keyboard.JustDown(this.keys.right) || d;
    const shifted = this.keys.shift.isDown;

    if (q || shifted && left && !right) this.requestRoll(time, -1);
    else if (e || shifted && right && !left) this.requestRoll(time, 1);
  }

  private requestRoll(time: number, dir: -1 | 1): void {
    if (!this.ship.appearanceReady || this.gameOver || this.travel?.getState().jumping || !this.ship.active || this.ship.isRolling || time < this.rollReadyAt) {
      return;
    }
    this.turnIntents.suppress();
    this.bufferedRoll = 0;
    this.bufferedNudge = 0;
    this.ship.startRoll(time, dir);
    this.rollReadyAt = time + ROLL_COOLDOWN_MS;
  }

  private onPointerDown(p: Phaser.Input.Pointer): void {
    if (!this.ship.appearanceReady || this.travel?.getState().jumping) return;
    this.gestureStart.set(p.id, { x: p.x, y: p.y, t: this.time.now });
  }

  private onPointerUp(p: Phaser.Input.Pointer): void {
    if (!this.ship.appearanceReady || this.travel?.getState().jumping) return;
    if (this.gameOver) {
      this.restart();
      return;
    }
    const start = this.gestureStart.get(p.id);
    this.gestureStart.delete(p.id);
    if (!start) {
      return;
    }
    const dx = p.x - start.x;
    const dy = p.y - start.y;
    const dt = this.time.now - start.t;
    if (!p.wasTouch) {
      if (p.button !== 0 || p.event?.target !== this.game.canvas || dt > 240 || Math.hypot(dx, dy) > 10) {
        this.mouseTap.dir = 0;
        this.lastMouseClick = null;
        return;
      }
      const mouse = this.lastMouseClick;
      if (mouse && Math.hypot(p.x - mouse.x, p.y - mouse.y) > 24) this.mouseTap.dir = 0;
      this.lastMouseClick = {x: p.x, y: p.y};
      const direction = (this.patrol ? p.worldX : p.x) < this.ship.x ? -1 : 1;
      const rolled = pollDoubleTap(this.mouseTap, direction, this.time.now, MOUSE_DOUBLE_CLICK_MS);
      if (rolled !== 0) this.requestRoll(this.time.now, rolled);
      return;
    }
    if (dt <= SWIPE_MAX_MS && Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.35) {
      const dir: -1 | 1 = dx > 0 ? 1 : -1;
      const rolled = pollDoubleTap(this.swipe, dir, this.time.now, SWIPE_PAIR_MS);
      if (rolled !== 0) {
        this.requestRoll(this.time.now, rolled);
      }
      return;
    }
    if (dt <= 280 && Math.abs(dx) < 22 && Math.abs(dy) < 22) {
      let dir: -1 | 0 | 1 = 0;
      if (p.x < GAME_WIDTH * 0.2) {
        dir = -1;
      } else if (p.x > GAME_WIDTH * 0.8) {
        dir = 1;
      }
      const rolled = pollDoubleTap(this.sideTap, dir, this.time.now, SIDE_TAP_MS);
      if (rolled !== 0) {
        this.requestRoll(this.time.now, rolled);
      }
    }
  }

  private restart(): void {
    if (this.restarting) {
      return;
    }
    this.restarting = true;
    this.scene.restart();
  }

  private wrapAround(obj: Wrapped, margin: number): void {
    if (obj.x < -margin) {
      obj.x = GAME_WIDTH + margin;
    } else if (obj.x > GAME_WIDTH + margin) {
      obj.x = -margin;
    }
    if (obj.y < -margin) {
      obj.y = GAME_HEIGHT + margin;
    } else if (obj.y > GAME_HEIGHT + margin) {
      obj.y = -margin;
    }
  }

  private shoot(time: number): void {
    const rad = Phaser.Math.DegToRad(this.ship.angle);
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const shipBody = this.ship.body as Phaser.Physics.Arcade.Body;
    // Lateral spread shrinks with the roll, like the engine pods.
    const lateral = GUN_LATERAL * Math.max(0.15, Math.abs(Math.cos(this.ship.rollAngle)));
    [-1, 1].forEach((side) => {
      const x = this.ship.x + cos * STARFURY_NOSE_OFFSET - sin * lateral * side;
      const y = this.ship.y + sin * STARFURY_NOSE_OFFSET + cos * lateral * side;
      const bullet = new Bullet(this, x, y, shipBody.velocity.x + cos * BULLET_SPEED, shipBody.velocity.y + sin * BULLET_SPEED);
      this.bullets.push(bullet);
      playFx(this, 'muzzle', x, y, 0.4, this.ship.angle, 5).setTint(0x8ecbff).setBlendMode(Phaser.BlendModes.ADD);
    });
    this.lastShot = time;
  }

  private spawnLevel(level: number): void {
    this.level = level;
    this.levelText.setText((this.patrol ? 'SECTOR ' : 'LEVEL ') + level);
    this.travel?.resetSector(this.ship.x, this.ship.y, level);
    const count = this.patrol ? Math.min(3 + level, 12) : 3 + level;
    for (let i = 0; i < count; i++) {
      this.spawnAsteroid('large');
    }
    this.spawnRescuePod();
    this.spawnRaiders(level);
  }

  private spawnRescuePod(): void {
    this.rescuePod?.destroy();
    // Choose the most open of several candidate points, away from the ship/HUD.
    let x = 140;
    let y = 160;
    let best = -Infinity;
    for (let i = 0; i < 32; i++) {
      const px = this.patrol ? this.ship.x + Phaser.Math.Between(-800, 800) : Phaser.Math.Between(140, GAME_WIDTH - 140);
      const py = this.patrol ? this.ship.y + Phaser.Math.Between(-550, 550) : Phaser.Math.Between(160, GAME_HEIGHT - 150);
      const shipDist = Math.hypot(px - this.ship.x, py - this.ship.y);
      const asteroidDist = Math.min(...this.asteroids.map(a => Math.hypot(px - a.x, py - a.y) - ASTEROID_RADIUS[a.size]));
      const clearance = Math.min(shipDist - 160, asteroidDist);
      if (clearance > best) { best = clearance; x = px; y = py; }
    }
    this.rescuePod = new RescuePod(this, x, y);
    this.updateHud();
    this.updateRescueStatus(0);
  }

  private spawnAsteroid(size: AsteroidSize, x?: number, y?: number): void {
    let px = x;
    let py = y;
    if (px === undefined || py === undefined) {
      for (let tries = 0; tries < 24; tries++) {
        px = this.patrol ? this.ship.x + Phaser.Math.Between(-850, 850) : Phaser.Math.Between(40, GAME_WIDTH - 40);
        py = this.patrol ? this.ship.y + Phaser.Math.Between(-600, 600) : Phaser.Math.Between(40, GAME_HEIGHT - 40);
        if (Phaser.Math.Distance.Between(px, py, this.ship.x, this.ship.y) > 260) {
          break;
        }
      }
    }
    const asteroid = new Asteroid(this, px ?? 0, py ?? 0, size);
    const baseSpeed = size === 'large' ? 45 : size === 'medium' ? 65 : 90;
    const speed = (baseSpeed + this.level * 6) * (0.8 + Math.random() * 0.5);
    const ang = Math.random() * Math.PI * 2;
    const body = asteroid.body as Phaser.Physics.Arcade.Body;
    body.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
    asteroid.setAngularVelocity(Phaser.Math.FloatBetween(-2, 2));
    this.asteroids.push(asteroid);
  }

  private splitAsteroid(asteroid: Asteroid): void {
    const index = this.asteroids.indexOf(asteroid);
    if (index >= 0) {
      this.asteroids.splice(index, 1);
    }
    const nextSize = NEXT_SIZE[asteroid.size];
    if (nextSize) {
      const parentBody = asteroid.body as Phaser.Physics.Arcade.Body;
      const speed = Math.max(parentBody.velocity.length(), 40) * 1.15;
      const baseAng = Math.atan2(parentBody.velocity.y, parentBody.velocity.x);
      for (let i = 0; i < 2; i++) {
        const ang = baseAng + Math.PI * (0.25 + Math.random() * 0.5) * (i === 0 ? 1 : -1);
        this.spawnAsteroid(nextSize, asteroid.x, asteroid.y);
        const child = this.asteroids[this.asteroids.length - 1];
        const childBody = child.body as Phaser.Physics.Arcade.Body;
        childBody.setVelocity(Math.cos(ang) * speed, Math.sin(ang) * speed);
      }
    }
    asteroid.destroy();
    this.checkWaveCleared();
  }

  private spawnRaiders(level: number): void {
    // The introductory asteroid wave stays intact. The optional encounter starts at once.
    const demo = new URLSearchParams(location.search).get('encounter') === 'raiders';
    const count = level < 2 && !demo ? 0 : Math.min(1 + Math.floor(Math.max(level - 2, 0) / 3), 3);
    for (let i = 0; i < count; i++) {
      const direction = (i % 2 ? -1 : 1) * (this.patrol || this.ship.x < GAME_WIDTH / 2 ? 1 : -1);
      const x = this.patrol ? this.ship.x + direction * 400 : Phaser.Math.Clamp(this.ship.x + direction * 400, 90, GAME_WIDTH - 90);
      const y = this.patrol ? this.ship.y + (i - 1) * 155 : Phaser.Math.Clamp(this.ship.y + (i - 1) * 155, 110, GAME_HEIGHT - 100);
      const raider = new Raider(this, x, y, i);
      raider.setRotation(Math.atan2(this.ship.y - y, this.ship.x - x));
      this.raiders.push(raider);
    }
  }

  private updateRaiders(time: number, delta: number): void {
    for (const raider of this.raiders) {
      if (!this.patrol) this.wrapAround(raider, 100);
      const pulse = raider.fly(time, delta, this.ship.x, this.ship.y);
      if (pulse) this.raiderPulses.push(pulse);
    }
    for (let i = this.raiderPulses.length - 1; i >= 0; i--) {
      const pulse = this.raiderPulses[i];
      pulse.lifetime -= delta;
      if (pulse.lifetime <= 0) {
        this.raiderPulses.splice(i, 1);
        pulse.destroy();
      }
    }
  }

  private onRaiderHit(obj1: unknown, obj2: unknown): void {
    if (this.gameOver || this.travel?.getState().jumping) return;
    const raider = obj1 instanceof Raider ? obj1 : obj2 instanceof Raider ? obj2 : null;
    const bullet = obj1 instanceof Bullet ? obj1 : obj2 instanceof Bullet ? obj2 : null;
    if (!raider || !bullet || !raider.active || !bullet.active || !raider.overlapsHull(bullet.x, bullet.y, 4)) return;
    const bi = this.bullets.indexOf(bullet), ri = this.raiders.indexOf(raider);
    if (bi < 0 || ri < 0) return;
    this.bullets.splice(bi, 1);
    playFx(this, 'hitSpark', bullet.x, bullet.y, 0.7);
    bullet.destroy();
    if (!raider.hit()) return;
    playFx(this, 'plasmaExplosion', raider.x, raider.y, 0.9);
    this.raiders.splice(ri, 1);
    raider.destroy();
    this.score += RAIDER_SCORE;
    this.updateHud();
    this.checkWaveCleared();
  }

  private onRaiderPulseHit(obj1: unknown, obj2: unknown): void {
    if (this.gameOver || this.travel?.getState().jumping) return;
    const pulse = obj1 instanceof RaiderPulse ? obj1 : obj2 instanceof RaiderPulse ? obj2 : null;
    const i = pulse ? this.raiderPulses.indexOf(pulse) : -1;
    if (!pulse || i < 0) return;
    this.raiderPulses.splice(i, 1);
    const x = pulse.x, y = pulse.y;
    pulse.destroy();
    if (this.ship.isRolling || this.time.now < this.invulnUntil) return;
    this.hull -= 1;
    this.rescuePod?.resetDwell();
    if (this.hull <= 0) {
      this.onShipHit();
    } else {
      playFx(this, 'hitSpark', x, y, 0.8);
      this.updateHud();
    }
  }

  private checkWaveCleared(): void {
    if (this.patrol || this.wavePending || this.asteroids.length || this.raiders.length) return;
    this.wavePending = true;
    this.time.delayedCall(900, () => {
      this.wavePending = false;
      if (!this.gameOver && this.scene.isActive('Main')) {
        this.raiderPulses.forEach(p => p.destroy());
        this.raiderPulses.length = 0;
        this.spawnLevel(this.level + 1);
      }
    });
  }

  private onBulletHit(obj1: unknown, obj2: unknown): void {
    if (this.gameOver || this.travel?.getState().jumping) {
      return;
    }
    const asteroid = obj1 instanceof Asteroid ? obj1 : obj2 instanceof Asteroid ? obj2 : null;
    const bullet = obj1 instanceof Bullet ? obj1 : obj2 instanceof Bullet ? obj2 : null;
    if (!asteroid || !bullet || !asteroid.active || !bullet.active || !this.bullets.includes(bullet)) {
      return;
    }
    const bulletIndex = this.bullets.indexOf(bullet);
    if (bulletIndex >= 0) {
      this.bullets.splice(bulletIndex, 1);
    }
    playFx(this, 'hitSpark', bullet.x, bullet.y, 0.7, Phaser.Math.RadToDeg(Math.atan2(bullet.y - asteroid.y, bullet.x - asteroid.x)));
    bullet.destroy();
    if (asteroid.size === 'small') {
      playFx(this, 'smallExplosion', asteroid.x, asteroid.y, 0.55);
    } else {
      playFx(this, 'plasmaExplosion', asteroid.x, asteroid.y, asteroid.size === 'large' ? 0.9 : 0.6);
    }
    this.score += asteroid.score;
    this.updateHud();
    this.splitAsteroid(asteroid);
  }

  private onShipHit(): void {
    if (this.gameOver || this.travel?.getState().jumping || this.ship.isRolling || this.time.now < this.invulnUntil) {
      return;
    }
    this.rescuePod?.resetDwell();
    this.lives -= 1;
    this.hull = this.lives > 0 ? STARFURY_HULL_MAX : 0;
    this.updateHud();
    playFx(this, 'implosion', this.ship.x, this.ship.y, 1, 0, 7);
    if (this.lives <= 0) {
      this.gameOver = true;
      this.raiders.forEach(r => r.setVelocity(0, 0));
      this.raiderPulses.forEach(p => p.destroy());
      this.raiderPulses.length = 0;
      this.rescuePod?.hide();
      this.travel?.hideNavigation();
      this.updateRescueStatus(0);
      this.ship.disableBody(true, true);
      this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 - 30, 'GAME OVER', {
          fontFamily: '"Courier New", monospace',
          fontSize: '64px',
          fontStyle: 'bold',
          color: '#ff5a4e'
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(11);
      this.add
        .text(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40, 'TAP OR PRESS ENTER', {
          fontFamily: '"Courier New", monospace',
          fontSize: '24px',
          color: '#c9d4e3'
        })
        .setOrigin(0.5)
        .setScrollFactor(0)
        .setDepth(11);
    } else {
      const body = this.ship.body as Phaser.Physics.Arcade.Body;
      if (this.patrol) body.reset(this.ship.x, this.ship.y);
      else body.reset(GAME_WIDTH / 2, GAME_HEIGHT / 2);
      this.ship.setAcceleration(0, 0);
      this.invulnUntil = this.time.now + RESPAWN_INVULN;
    }
  }

  private beginJump(time: number): void {
    if (!this.travel || this.travel.getState().jumping) return;
    this.travel.startJump(time, this.level + 1, this.ship.texture.key);
    this.physics.world.pause();
    this.ship.setAcceleration(0, 0);
    this.ship.setVelocity(0, 0);
    this.ship.setVisible(false);
    this.shipEffects.resetForJump();
    this.gestureStart.clear();
    this.turnIntents.reset();
    this.bufferedRoll = 0;
    this.bufferedNudge = 0;
    this.updateRescueStatus(0);
  }

  private finishJump(time: number): void {
    if (!this.travel) return;
    this.asteroids.forEach(a => a.destroy());
    this.asteroids.length = 0;
    this.raiders.forEach(r => r.destroy());
    this.raiders.length = 0;
    this.raiderPulses.forEach(p => p.destroy());
    this.raiderPulses.length = 0;
    this.bullets.forEach(b => b.destroy());
    this.bullets.length = 0;
    const body = this.ship.body as Phaser.Physics.Arcade.Body;
    body.reset(GAME_WIDTH / 2, GAME_HEIGHT / 2);
    this.ship.setAcceleration(0, 0).setVisible(true);
    this.invulnUntil = time + RESPAWN_INVULN;
    this.turnIntents.reset();
    this.gestureStart.clear();
    this.mouseTap.dir = 0;
    this.lastMouseClick = null;
    this.sideTap.dir = 0;
    this.swipe.dir = 0;
    this.touch.consumeRoll();
    this.cameras.main.centerOn(this.ship.x, this.ship.y);
    this.physics.world.resume();
    this.spawnLevel(this.travel.destination);
  }

  private updateRescueStatus(speed: number): void {
    const pod = this.rescuePod?.getState();
    const status = document.getElementById('rescue-status');
    const progress = document.getElementById('rescue-progress') as HTMLProgressElement | null;
    const gate = this.travel?.getState();
    const nav = this.travel && !this.gameOver && !gate?.jumping ? this.travel.update(this.time.now, this.ship.x, this.ship.y, this.cameras.main, pod ?? null) : '';
    const hint = this.gameOver ? 'Game over' : gate?.jumping ? 'Hyperspace transit' : gate?.open ? 'Gate open · ' + nav : pod?.status === 'rescued' ? 'Capsule safe' :
      pod?.status === 'slow' ? 'Slow down / stop roll' : pod?.status === 'rescuing' ? 'Hold position' : 'Approach cyan beacon';
    const label = (this.patrol ? 'SECTOR ' + this.level + ' · ' : 'RESCUE ' + this.rescued + ' · ') + hint + (this.patrol && nav && !gate?.open ? ' · ' + nav : '');
    if (status && status.textContent !== label) status.textContent = label;
    if (progress) progress.value = pod?.progress ?? 0;
    this.rescueText.setText('RESCUED ' + this.rescued + ' · ' +
      (gate?.open ? 'JUMPGATE OPEN' : pod?.status === 'rescued' ? 'CAPSULE SAFE' : 'SLOW NEAR BEACON · ' + Math.round(speed) + ' / ' + RESCUE_MAX_SPEED));
  }

  private updateHud(): void {
    this.scoreText.setText(`SCORE ${this.score}`);
    this.livesText.setText(`HULL ${this.hull}/${STARFURY_HULL_MAX}   LIVES ${this.lives}`)
      .setColor(this.hull <= 2 ? '#ff856f' : '#9fd8ff');
    this.levelText.setText((this.patrol ? 'SECTOR ' : 'LEVEL ') + this.level);
    this.rescueText.setText('RESCUED ' + this.rescued + ' · ' + (this.rescuePod?.getState().status === 'rescued' ? 'CAPSULE SAFE' : 'SLOW NEAR BEACON'));
  }
}
