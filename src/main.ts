import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MainScene } from './scenes/MainScene';
import { GAME_WIDTH, GAME_HEIGHT } from './utils/textures';

const config: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: 'game',
  backgroundColor: '#05060a',
  physics: {
    default: 'arcade',
    arcade: {
      debug: false
    }
  },
  input: {
    activePointers: 3
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH
  },
  scene: [BootScene, MainScene]
};

// Mode links preserve the chosen skin comparison and touch parameters.
for (const mode of ['arcade', 'patrol'] as const) {
  const link = document.getElementById('mode-' + mode) as HTMLAnchorElement | null;
  if (!link) continue;
  const url = new URL(location.href);
  url.searchParams.set('mode', mode);
  link.href = url.href;
  const active = new URLSearchParams(location.search).get('mode') === 'patrol' ? 'patrol' : 'arcade';
  if (mode === active) link.setAttribute('aria-current', 'page');
}

for (const [parameter, options, fallback] of [
  ['pilot', ['classic', 'vector'], 'classic'],
  ['ship', ['sprite', '3d'], 'sprite']
] as const) {
  const active = new URLSearchParams(location.search).get(parameter) === options[1] ? options[1] : fallback;
  for (const option of options) {
    const link = document.getElementById(parameter + '-' + option) as HTMLAnchorElement | null;
    if (!link) continue;
    const url = new URL(location.href);
    url.searchParams.set(parameter, option);
    link.href = url.href;
    if (option === active) link.setAttribute('aria-current', 'page');
  }
}

new Phaser.Game(config);
