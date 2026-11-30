// shots.js — screenshot staging. With ?shot=<name> the game builds one
// frozen, deterministic scene instead of starting at the title: the maker
// captures the PNGs in screenshots/ from these, so every cover and card
// shows the real game, exactly as its own code renders it.

import { DAY_SECONDS, DUSK_SECONDS, TILE } from './config.js';
import { stageWeather } from './weather.js';
import { spawnWolfPack } from './creatures.js';

/** A camp spot is clear ground: no water, no tree or rock within a pace. */
function clearSpot(world, x, y) {
  if (world.isWater(x, y)) return false;
  for (const node of world.nodes) {
    if (!node.taken && Math.hypot(node.x - x, node.y - y) < 44) return false;
  }
  return true;
}

/** Place a small lived-in camp around the spawn: fire, walls, stakes. */
function buildCamp(game, withWalls = true) {
  const { world, player } = game;
  let fx = player.x + TILE * 1.6;
  let fy = player.y + TILE * 0.6;
  // Nudge the fire onto clear ground so the scene reads at a glance.
  outer: for (let r = 0; r < 5; r++) {
    for (const [ox, oy] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [2, 0], [0, 2]]) {
      const cx = player.x + TILE * (1.6 + ox * 0.8) + r * 6;
      const cy = player.y + TILE * (0.6 + oy * 0.8) + r * 4;
      if (clearSpot(world, cx, cy)) {
        fx = cx;
        fy = cy;
        break outer;
      }
    }
  }
  world.buildings.push({ kind: 'campfire', x: fx, y: fy, hp: 999 });
  if (withWalls) {
    world.buildings.push({ kind: 'wall', x: fx - TILE * 1.4, y: fy - TILE * 1.1, hp: 999 });
    world.buildings.push({ kind: 'wall', x: fx - TILE * 1.4, y: fy - TILE * 0.1, hp: 999 });
    world.buildings.push({ kind: 'spikes', x: fx + TILE * 1.5, y: fy + TILE * 0.9, hp: 999 });
  }
  return { fx, fy };
}

function stockPockets(game, goods) {
  for (const [item, n] of Object.entries(goods)) game.player.inventory[item] = n;
}

const SCENES = {
  // The cover: a working camp in late morning — fire lit, walls up, a
  // stump and felled wood where the morning's work happened.
  day(game) {
    game.cycleT = 62;
    const { fx, fy } = buildCamp(game);
    stockPockets(game, { wood: 14, stone: 6, fiber: 4, berry: 3, mushroom: 1, plank: 2, torch: 1 });
    game.player.hunger = 78;
    // Stand the wanderer in the open, fire at their shoulder, and fell the
    // nearest pine so the morning's gathering shows: stump and timber.
    game.player.x = fx - TILE * 1.15;
    game.player.y = fy + TILE * 0.55;
    game.player.facing = 1;
    let tree = null;
    let best = Infinity;
    for (const node of game.world.nodes) {
      if ((node.kind === 'pine' || node.kind === 'oak') && !node.taken) {
        const d = Math.hypot(node.x - fx, node.y - fy);
        if (d < best) { best = d; tree = node; }
      }
    }
    if (tree) {
      tree.taken = true;
      game.world.nodes.push({
        kind: 'stump', x: tree.x, y: tree.y, hp: 2, maxHp: 2, sway: tree.sway, taken: false,
      });
      game.world.drops.push({ item: 'wood', n: 3, x: tree.x + 16, y: tree.y + 14, bob: 1 });
    }
    game.toast('The camp stands. Now — food for the night.', 'info');
  },
  // Gathering, mid-swing: the axe is in the pine and the ring is filling.
  gather(game) {
    game.cycleT = 34;
    stockPockets(game, { wood: 5, stone: 2, fiber: 2, berry: 1 });
    const { world, player } = game;
    let tree = null;
    let best = Infinity;
    for (const node of world.nodes) {
      if (node.kind !== 'pine' || node.taken) continue;
      const d = Math.hypot(node.x - player.x, node.y - player.y);
      if (d < best) { best = d; tree = node; }
    }
    if (tree) {
      player.x = tree.x - 40;
      player.y = tree.y + 24;
      player.facing = 1;
      tree.hp = tree.maxHp - 2;
      player.swing = 0.13;
      player.target = tree;
      game.fxPoint = { x: tree.x - 4, y: tree.y - 24 };
    }
    game.toast('Two more swings — timber for a wall.', 'info');
  },
  // The night at its worst and best: the pack at the edge of the light,
  // the wanderer fed, armed, and inside the ring.
  night(game) {
    game.cycleT = DAY_SECONDS + DUSK_SECONDS + 34;
    const { fx, fy } = buildCamp(game);
    stockPockets(game, { wood: 9, stone: 4, fiber: 2, cookedmeat: 1, berry: 2, torch: 1, stoneaxe: 1, spear: 1 });
    game.player.selected = 'spear';
    game.player.health = 64;
    game.player.hunger = 41;
    game.player.x = fx - TILE * 0.9;
    game.player.y = fy + 6;
    game.player.facing = 1;
    // Pose the pack at the firelight's edge, watching. (Placed directly:
    // a spawned pack enters from the treeline, half of it in the lake.)
    const ring = [[1.9, 0.4], [2.3, -0.9], [1.6, 1.5]];
    game.creatures.wolves = ring.map(([rx, ry], i) => ({
      kind: 'wolf',
      x: fx + TILE * rx, y: fy + TILE * ry,
      vx: -1, vy: 0, hp: 3, dead: false,
      state: 'circle', biteCooldown: 0, phase: i * 2.1, bleed: 0,
    }));
    game.toast('Wolves. The fire holds them — barely.', 'warn');
  },
  // Building at dusk: the build bar open, a wall ghosted on the grass,
  // rain coming in over the treeline.
  build(game) {
    game.cycleT = DAY_SECONDS - 6;
    buildCamp(game, false);
    stockPockets(game, { wood: 11, stone: 5, fiber: 3, plank: 4, berry: 2, torch: 1 });
    game.ui.buildOpen = true;
    game.ui.buildChoice = 'wall';
    game.input.mouseX = game.player.x - game.camera.x + 172;
    game.input.mouseY = game.player.y - game.camera.y + 36;
    stageWeather(game.weather, 'rain');
    game.toast('One more wall before the dark.', 'info');
  },
};

export function readShotRequest() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  const seed = Number(params.get('seed'));
  return { shot, seed: Number.isFinite(seed) && seed > 0 ? seed : null };
}

/** Freeze the game into the named scene. Returns false for live play. */
export function stageScene(game, name) {
  const scene = SCENES[name];
  if (!scene) return false;
  scene(game);
  game.shotMode = true;
  return true;
}
