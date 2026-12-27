import Phaser from 'phaser';
import type { Starfury } from '../entities/Starfury';
import { ivanovaAftBells } from '../utils/starfuryRoll';
import {
  EXHAUST_KEYS, NOZZLE_COLD_KEY, NOZZLE_KEY, RETRO_KEY, STRAFE_JET_KEY
} from '../utils/textures';
import {
  STARFURY_DISPLAY_SCALE, STARFURY_PNG_H, STARFURY_PNG_W,
  STARFURY_RETRO_OFFSET, STARFURY_TAIL_OFFSET
} from '../utils/starfuryModel';

const STRAFE_PUFF_INTERVAL = 190;
/** Ivanova texture opens at x=31 (aft) / x=121 (fore), measured relative to sprite centre x=73. */
const IVANOVA_AFT_NOZZLE = (73 - 31) * STARFURY_DISPLAY_SCALE;
const IVANOVA_FORE_NOZZLE = (121 - 73) * STARFURY_DISPLAY_SCALE;
const YAW_PUFF_DURATION = 115;

/** Mounted engine effects are cosmetic only. Consume pilot motion from
 * UPDATE, then place the plumes on the actual sprite after Arcade Physics
 * has copied its final displacement in POST_UPDATE. */
export class ShipEffects {
  private readonly exhaust: Phaser.GameObjects.Image[];
  private readonly retro: Phaser.GameObjects.Image[];
  private readonly engineGlow: Phaser.GameObjects.Image[];
  private readonly sideGlow: Phaser.GameObjects.Image[];
  private readonly sideJet: Phaser.GameObjects.Image[];
  private readonly turnJet: Phaser.GameObjects.Image[];
  private turnJetUntil = 0;
  private turnJetPower = 0;
  private nozzleState = {thrust: 0, strafe: 0, turn: 0};
  private readonly sideJetSince: (number | null)[] = [null, null];
  private disposed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly ship: Starfury,
    private readonly suppressed: () => boolean
  ) {
    const nozzle = (key: string, depth: number) => scene.add.image(0, 0, key)
      .setOrigin(0, 0.5).setDepth(depth).setVisible(false);
    this.exhaust = [0, 1, 2, 3].map(() => nozzle(EXHAUST_KEYS[0], 4.5));
    this.retro = [0, 1].map(() => nozzle(RETRO_KEY, 4.5));
    this.engineGlow = [0, 1].map(() => nozzle(NOZZLE_COLD_KEY, 5.1).setOrigin(0.5));
    this.sideGlow = [0, 1].map(() => nozzle(NOZZLE_COLD_KEY, 5.1).setOrigin(0.5));
    this.sideJet = [0, 1].map(() => nozzle(STRAFE_JET_KEY, 4.5));
    this.turnJet = [nozzle(RETRO_KEY, 4.5), nozzle(EXHAUST_KEYS[0], 4.5)];
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.syncNozzles);
  }

  updateYaw(yaw: number, dt: number, maxTurnRate: number, time: number): void {
    // Yaw does not rotate existing velocity. A brief maneuver plume shows
    // the turn independently of forward thrust and manual strafe.
    if (Math.abs(yaw) > 0.01 && dt > 0) {
      this.turnJetPower = Math.sign(yaw) * Phaser.Math.Clamp(Math.abs(yaw) / (maxTurnRate * dt), 0.2, 1);
      this.turnJetUntil = time + YAW_PUFF_DURATION;
    }
  }

  setMotion(thrust: number, strafe: number, time: number): void {
    const turn = this.ship.isRolling || time >= this.turnJetUntil ? 0 :
      this.turnJetPower * Phaser.Math.Clamp((this.turnJetUntil - time) / YAW_PUFF_DURATION, 0, 1);
    this.nozzleState = {thrust, strafe, turn};
  }

  private allImages(): Phaser.GameObjects.Image[] {
    return [...this.exhaust, ...this.retro, ...this.engineGlow, ...this.sideGlow, ...this.sideJet, ...this.turnJet];
  }

  hide(): void {
    this.allImages().forEach(image => image.setVisible(false));
  }

  /** Match the jump transition, without changing side-puff phase history. */
  resetForJump(): void {
    this.hide();
    this.turnJetUntil = this.turnJetPower = 0;
    this.nozzleState = {thrust: 0, strafe: 0, turn: 0};
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.syncNozzles);
    this.allImages().forEach(image => image.destroy());
  }

  private readonly syncNozzles = (time: number): void => {
    if (this.disposed || this.suppressed() || !this.ship.visible) return;
    const rad = Phaser.Math.DegToRad(this.ship.angle);
    const {thrust, strafe, turn} = this.nozzleState;
    this.drawNozzles(Math.cos(rad), Math.sin(rad), thrust, strafe, turn, time);
  };

  private drawNozzles(cos: number, sin: number, thrust: number, strafe: number, turning: number, time: number): void {
    const span = this.ship.enginePodSpan;
    const ivanova = this.ship.usesIvanovaSprite;
    const aft = ivanova ? IVANOVA_AFT_NOZZLE : STARFURY_TAIL_OFFSET;
    const fore = ivanova ? IVANOVA_FORE_NOZZLE : STARFURY_RETRO_OFFSET;
    const flutter = 0.92 + 0.08 * Math.sin(time / 34);
    const angle = this.ship.angle;
    const thrusting = thrust > 0.08;
    const bells = this.ship.aftBells3d ?? (ivanova ? ivanovaAftBells(this.ship.ivanovaRollPose).map(([x, y]) => [
      (x - STARFURY_PNG_W / 2) * STARFURY_DISPLAY_SCALE,
      (y - STARFURY_PNG_H / 2) * STARFURY_DISPLAY_SCALE
    ]) : [[-aft, -span], [-aft, span]]);
    this.exhaust.forEach((jet, i) => {
      const bell = bells[i];
      jet.setVisible(thrusting && bell !== undefined);
      if (!bell || !thrusting) return;
      const [x, y] = bell;
      const frame = EXHAUST_KEYS[(Math.floor(time / 60) + i) % EXHAUST_KEYS.length];
      if (jet.texture.key !== frame) jet.setTexture(frame);
      jet.setPosition(this.ship.x + cos * x - sin * y, this.ship.y + sin * x + cos * y)
        .setAngle(angle + 180).setScale(1.3 + thrust * 0.84, 1.8);
    });
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const x = this.ship.x - sin * span * side;
      const y = this.ship.y + cos * span * side;
      const active = thrust > 0.08;
      const reversing = thrust < -0.08;
      const sideFire = Math.max(0, -side * strafe);
      // Start with a visible puff on input instead of waiting for a global sine wave.
      if (sideFire <= 0.06) this.sideJetSince[i] = null;
      else this.sideJetSince[i] ??= time;
      const elapsed = this.sideJetSince[i] === null ? -1 : time - this.sideJetSince[i]!;
      const phase = elapsed < 0 ? 190 : elapsed % STRAFE_PUFF_INTERVAL;
      const fade = phase < 45 ? 1 : phase < 95 ? 0.65 : phase < 125 ? 0.32 : 0;
      const pulse = fade * sideFire * (elapsed < STRAFE_PUFF_INTERVAL ? 1 : 0.8);
      this.retro[i].setPosition(x + cos * fore, y + sin * fore).setAngle(angle)
        .setVisible(reversing).setScale((0.44 + Math.max(0, -thrust) * 0.30) * flutter, 0.56);
      const aftKey = reversing ? NOZZLE_KEY : NOZZLE_COLD_KEY;
      const sideKey = pulse > 0.1 ? NOZZLE_KEY : NOZZLE_COLD_KEY;
      if (this.engineGlow[i].texture.key !== aftKey) this.engineGlow[i].setTexture(aftKey);
      if (this.sideGlow[i].texture.key !== sideKey) this.sideGlow[i].setTexture(sideKey);
      // The forward bell lights on reverse; the main bell lights on forward thrust.
      const bell = reversing ? fore : -aft;
      this.engineGlow[i].setPosition(x + cos * bell, y + sin * bell).setAngle(angle)
        .setScale(0.24, 0.40).setAlpha(reversing ? 1 : 0.73).setVisible(!active);
      this.sideGlow[i].setPosition(x, y).setAngle(angle + side * 90)
        .setScale(0.20, 0.30).setAlpha(0.65 + pulse * 0.35).setVisible(true);
      this.sideJet[i].setPosition(x, y).setAngle(angle + side * 90)
        .setVisible(pulse > 0.1).setAlpha(pulse)
        .setScale(phase < 45 ? 1.60 : 1.28, 1.70);
    }
    // Visual yaw cue: opposing longitudinal plumes from opposite pods.
    // Keep Z/C, main thrust and gameplay motion unchanged.
    if (Math.abs(turning) <= 0.06) {
      this.turnJet.forEach(jet => jet.setVisible(false));
      return;
    }
    const forwardBells = this.ship.foreBells3d ?? (ivanova
      ? ivanovaAftBells(this.ship.ivanovaRollPose).map(([, y]) => [fore, (y - STARFURY_PNG_H / 2) * STARFURY_DISPLAY_SCALE])
      : [[fore, -span], [fore, span]]);
    for (let i = 0; i < this.turnJet.length; i++) {
      const forward = i === 0;
      const side = Math.sign(turning) * (forward ? 1 : -1);
      const bank = forward ? forwardBells : bells;
      const bell = bank.find(([, y]) => y * side > 0) ?? [forward ? fore : -aft, side * span];
      const [localX, localY] = bell;
      const texture = forward ? RETRO_KEY : EXHAUST_KEYS[Math.floor(time / 60) % EXHAUST_KEYS.length];
      if (this.turnJet[i].texture.key !== texture) this.turnJet[i].setTexture(texture);
      this.turnJet[i].setPosition(this.ship.x + cos * localX - sin * localY,
        this.ship.y + sin * localX + cos * localY)
        .setAngle(angle + (forward ? 0 : 180)).setAlpha(Math.abs(turning))
        .setScale((0.65 + 0.45 * Math.abs(turning)) * flutter, forward ? 0.65 : 1.3)
        .setVisible(true);
    }
  }
}
