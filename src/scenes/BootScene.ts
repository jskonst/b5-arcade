import Phaser from 'phaser';
import { makeRaiderPulseTexture } from '../entities/Raider';
import { ENEMY_FIGHTERS, playerSpecForId, enemyRollTextureKey } from '../utils/fighterCatalog';
import {
  makeAsteroidTextures,
  makeBulletTexture,
  makeStarLayers,
  makeThrustTextures
} from '../utils/textures';
import { IVANOVA_TEXTURE_KEY } from '../utils/starfurySkin';
import { IVANOVA_ROLL_KEY, IVANOVA_ROLL_MASK_KEY } from '../utils/starfuryRoll';
import { STARFURY_PNG_H, STARFURY_PNG_KEY, STARFURY_PNG_W } from '../utils/starfuryModel';
import { createFxAnims, preloadFx } from '../fx/pixelfx';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload(): void {
    preloadFx(this);
    for (const spec of ENEMY_FIGHTERS) {
      this.load.image(spec.asset.key, `${import.meta.env.BASE_URL}ships/${spec.asset.image}`);
      if (spec.asset.roll) this.load.spritesheet(enemyRollTextureKey(spec), `${import.meta.env.BASE_URL}ships/${spec.asset.roll}`, {
        frameWidth: spec.textureSize, frameHeight: spec.textureSize
      });
    }
    const player = playerSpecForId(new URLSearchParams(location.search).get('ship'));
    if (player.asset.rollImage && player.asset.rollKey) {
      this.load.spritesheet(player.asset.rollKey, `${import.meta.env.BASE_URL}ships/${player.asset.rollImage}`, {
        frameWidth: player.textureWidth, frameHeight: player.textureHeight
      });
    }
    if (!player.skin) {
      if (!ENEMY_FIGHTERS.some(spec => spec.asset.key === player.asset.key))
        this.load.image(player.asset.key, import.meta.env.BASE_URL + 'ships/' + player.asset.image);
      return;
    }
    // Linear (default) filter on purpose: smooth downscaled blueprint, not pixel art.
    this.load.image(IVANOVA_TEXTURE_KEY, `${import.meta.env.BASE_URL}ships/starfury-ivanova.png`);
    if (new URLSearchParams(window.location.search).get('ship') !== 'classic') {
      this.load.spritesheet(IVANOVA_ROLL_KEY, `${import.meta.env.BASE_URL}ships/starfury-ivanova-roll.webp`, {
        frameWidth: STARFURY_PNG_W, frameHeight: STARFURY_PNG_H
      });
      this.load.image(IVANOVA_ROLL_MASK_KEY, `${import.meta.env.BASE_URL}ships/starfury-ivanova-roll-mask.png`);
    }
    this.load.image(STARFURY_PNG_KEY, `${import.meta.env.BASE_URL}ships/starfury-top.png`);
  }

  create(): void {
    createFxAnims(this);
    makeStarLayers(this);
    makeThrustTextures(this);
    makeAsteroidTextures(this);
    makeBulletTexture(this);
    makeRaiderPulseTexture(this);
    this.scene.start('Main');
  }
}
