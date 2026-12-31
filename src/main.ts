import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { MainScene } from './scenes/MainScene';
import { GAME_WIDTH, GAME_HEIGHT } from './utils/textures';
import { ENEMY_FIGHTERS, PLAYER_FIGHTERS, playerSpecForId } from './utils/fighterCatalog';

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

// Mode links preserve unrelated URL parameters; renderer and stick are fixed.
for (const mode of ['arcade', 'patrol'] as const) {
  const link = document.getElementById('mode-' + mode) as HTMLAnchorElement | null;
  if (!link) continue;
  const url = new URL(location.href);
  url.searchParams.set('mode', mode);
  link.href = url.href;
  const active = new URLSearchParams(location.search).get('mode') === 'patrol' ? 'patrol' : 'arcade';
  if (mode === active) link.setAttribute('aria-current', 'page');
}

const fighterSelect = document.querySelector<HTMLSelectElement>('#player-ship');
if (fighterSelect) {
  fighterSelect.replaceChildren();
  for (const spec of PLAYER_FIGHTERS) {
    const option = document.createElement('option');
    option.value = spec.id;
    option.textContent = spec.id === 'aurora' ? 'Aurora · Earth' : spec.id === 'thunderbolt' ? 'Thunderbolt · Earth' : spec.label + ' · ' + spec.faction;
    fighterSelect.append(option);
  }
  fighterSelect.value = playerSpecForId(new URLSearchParams(location.search).get('ship')).id;
  fighterSelect.addEventListener('change', () => {
    const url = new URL(location.href);
    url.searchParams.set('ship', playerSpecForId(fighterSelect.value).id);
    location.href = url.href;
  });
}
const encounterSelect = document.querySelector<HTMLSelectElement>('#enemy-encounter');
if (encounterSelect) {
  for (const spec of ENEMY_FIGHTERS) {
    const option = document.createElement('option');
    option.value = spec.encounter;
    option.textContent = spec.label;
    encounterSelect.append(option);
  }
  const current = new URLSearchParams(location.search).get('encounter');
  encounterSelect.value = ENEMY_FIGHTERS.some(s => s.encounter === current) ? current! : '';
  encounterSelect.addEventListener('change', () => {
    const url = new URL(location.href);
    if (encounterSelect.value) url.searchParams.set('encounter', encounterSelect.value);
    else url.searchParams.delete('encounter');
    location.href = url.href;
  });
}
new Phaser.Game(config);
